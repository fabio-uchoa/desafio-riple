import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { EMPTY, Subject, catchError, map, of, switchMap } from 'rxjs';
import { mensagemDeErro } from '../../erro-api';
import { formatarData, formatarMinutos } from '../../formatacao';
import { formatarHorario } from '../jornada';
import { Icone } from '../../icone';
import { Sessao } from '../../acesso/sessao';
import { ROTULOS_SITUACAO } from '../../ordens-servico/situacao-os';
import { AprovacaoApi, LancamentoDaFila } from '../apontamentos.api';
import { EdicaoLancamento } from './edicao-lancamento';

/** O servidor aprova até 200 lançamentos por pedido. */
const LOTE_MAX = 200;
/** O motivo da recusa vai de 1 a 500 caracteres depois do trim, como o servidor confere. */
const MOTIVO_MAX = 500;
const MSG_MOTIVO_OBRIGATORIO = 'Informe o motivo da recusa.';
const MSG_MOTIVO_LONGO = 'O motivo tem até 500 caracteres.';

function motivoValido(c: AbstractControl): ValidationErrors | null {
  const texto = typeof c.value === 'string' ? c.value.trim() : '';
  if (!texto) return { required: true };
  return texto.length > MOTIVO_MAX ? { longo: true } : null;
}

interface LinhaPendente {
  p: LancamentoDaFila;
  dia: string;
  item: string;
  horario: string;
  horas: string;
  /** Complemento do nome dos botões: "o lançamento de Carla Dias, 7:30 h em 22/12, 2/2026". */
  descricao: string;
  /** Por que não dá para editar; null se dá. */
  avisoOs: string | null;
}

/**
 * Tela "Aprovação" do gestor: a fila de lançamentos pendentes das OS da unidade dele e das
 * unidades abaixo, para aprovar um, vários de uma vez, recusar com motivo ou
 * corrigir com justificativa. Quem pode e o que
 * ainda está pendente quem decide é o servidor; depois de cada ação a fila é pedida de novo.
 */
@Component({
  selector: 'app-aprovacao',
  imports: [ReactiveFormsModule, Icone, EdicaoLancamento],
  templateUrl: './aprovacao.html',
  styleUrl: './aprovacao.scss',
})
export class Aprovacao {
  private readonly api = inject(AprovacaoApi);
  private readonly sessao = inject(Sessao);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly motivo = new FormControl('', {
    nonNullable: true,
    validators: [motivoValido],
  });

  // ---- estado ----

  /** Conta do gestor para quem a fila na tela foi pedida. */
  private contaId: string | null = null;
  /** Muda a cada troca de conta: respostas de aprovar e recusar da anterior são ignoradas. */
  private geracao = 0;

  protected readonly pendentes = signal<readonly LancamentoDaFila[] | null>(null);
  protected readonly erroCarga = signal<string | null>(null);
  /** Uma recarga da fila está no ar: as linhas na tela podem já ter mudado no servidor. */
  protected readonly recarregando = signal(false);
  protected readonly selecionados = signal<ReadonlySet<string>>(new Set());
  /** A linha com o campo de motivo aberto; uma por vez. */
  protected readonly recusando = signal<string | null>(null);
  /** A linha com o formulário de edição aberto; nunca junto com a recusa. */
  protected readonly editando = signal<string | null>(null);
  /** A edição está sendo gravada: as outras ações esperam. */
  protected readonly gravandoEdicao = signal(false);
  private readonly tentouRecusar = signal(false);
  /** Aprovar ou recusar no ar: as outras ações esperam. */
  protected readonly enviando = signal(false);
  /** A ação no ar é a aprovação em lote: só ela deixa "Aprovar selecionados" ocupado. */
  protected readonly aprovandoLote = signal(false);
  /** Depois de um erro de ação, o foco vai para o alerta assim que a fila recarregar. */
  private focarErroNaRecarga = false;
  /** Mensagem do servidor na última ação; fica até a próxima ação ou a troca de conta. */
  protected readonly erroAcao = signal<string | null>(null);
  /** Resultado curto da última ação, lido pela região de status. */
  protected readonly status = signal('');
  /** A conta não está ligada a uma pessoa com unidade: a tela não tem o que pedir. */
  protected readonly semPessoa = signal(false);
  /** Há conta com pessoa, mas sem a permissão desta tela: nada é pedido, a tela avisa. */
  protected readonly semPermissao = signal(false);

  /** Pede a fila da conta dada; null só cancela o pedido no ar. */
  private readonly pedidos = new Subject<string | null>();

  // ---- derivados ----

  protected readonly unidade = computed(() => this.sessao.usuario()?.unidade?.nome ?? null);

  /** Uma ação ou uma recarga no ar: os botões esperam para não agir sobre uma fila velha. */
  protected readonly ocupado = computed(
    () => this.enviando() || this.recarregando() || this.gravandoEdicao(),
  );

  protected readonly linhas = computed<LinhaPendente[]>(() =>
    (this.pendentes() ?? []).map((p) => {
      const dia = formatarData(p.data).slice(0, 5);
      const horas = formatarMinutos(p.minutos);
      return {
        p,
        dia,
        item: `${p.os.numero} · ${p.perfil}`,
        horario: formatarHorario(p),
        horas,
        descricao: `o lançamento de ${p.pessoa.nome}, ${horas} h em ${dia}, ${p.os.numero}`,
        avisoOs:
          p.os.situacao === 'ativa'
            ? null
            : `OS ${ROTULOS_SITUACAO[p.os.situacao].toLowerCase()}: não dá para editar.`,
      };
    }),
  );

  /** "N lançamentos · H:MM h". Minutos inteiros: a soma não tem erro de arredondamento. */
  protected readonly resumo = computed(() => {
    const lista = this.pendentes();
    if (!lista?.length) return null;
    return {
      quantidade: lista.length,
      rotulo: lista.length === 1 ? 'lançamento' : 'lançamentos',
      horas: formatarMinutos(lista.reduce((soma, p) => soma + p.minutos, 0)),
    };
  });

  protected readonly quantosSelecionados = computed(() => this.selecionados().size);
  protected readonly passaDoLote = computed(() => (this.pendentes()?.length ?? 0) > LOTE_MAX);
  protected readonly loteCheio = computed(() => this.selecionados().size >= LOTE_MAX);
  protected readonly todosMarcados = computed(() => {
    const n = Math.min(this.pendentes()?.length ?? 0, LOTE_MAX);
    return n > 0 && this.selecionados().size === n;
  });
  protected readonly algunsMarcados = computed(
    () => this.selecionados().size > 0 && !this.todosMarcados(),
  );

  constructor() {
    // Uma carga por vez: o pedido novo cancela o anterior (troca de conta, recarga), então a
    // resposta atrasada da conta anterior nunca chega à tela.
    this.pedidos
      .pipe(
        switchMap((id) =>
          id === null
            ? EMPTY
            : this.api.pendentes().pipe(
                map((lista) => ({ lista, erro: null })),
                catchError((e: unknown) => of({ lista: null, erro: mensagemDeErro(e) })),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ lista, erro }) => {
        this.recarregando.set(false);
        this.erroCarga.set(erro);
        if (lista) this.receber(lista);
        if (this.focarErroNaRecarga) {
          this.focarErroNaRecarga = false;
          this.focarDepois(['.aprovacao__erro', '#titulo-aprovacao']);
        }
      });

    // A tela segue a conta: outra conta recarrega a fila, e sem conta (sessão encerrada) o estado
    // some. Sem a permissão, nada é pedido (seria 403): a guarda já leva a pessoa para outra tela.
    effect(() => {
      const conta = this.sessao.usuario();
      const ligada = conta !== null && conta.unidade !== null;
      const id = ligada && conta.permissoes.includes('apontamento:aprovar') ? conta.id : null;
      untracked(() => {
        this.trocarConta(id);
        this.semPessoa.set(conta !== null && !ligada);
        this.semPermissao.set(ligada && id === null);
      });
    });
  }

  // ---- carga ----

  private trocarConta(id: string | null): void {
    if (id === this.contaId) return;
    this.contaId = id;
    this.geracao++;
    this.pendentes.set(null);
    this.erroCarga.set(null);
    this.selecionados.set(new Set());
    this.fecharRecusa();
    this.fecharEdicao();
    this.enviando.set(false);
    this.aprovandoLote.set(false);
    this.focarErroNaRecarga = false;
    this.erroAcao.set(null);
    this.status.set('');
    this.recarregando.set(id !== null);
    this.pedidos.next(id);
  }

  /** A fila nova: a seleção recomeça, e a recusa ou a edição fecha se a linha dela saiu. */
  private receber(lista: readonly LancamentoDaFila[]): void {
    this.pendentes.set(lista);
    this.selecionados.set(new Set());
    const aberto = this.recusando();
    if (aberto && !lista.some((p) => p.id === aberto)) this.fecharRecusa();
    const editando = this.editando();
    if (editando && !lista.some((p) => p.id === editando)) this.fecharEdicao();
  }

  private recarregar(): void {
    this.recarregando.set(true);
    this.pedidos.next(this.contaId);
  }

  protected tentarDeNovo(): void {
    this.erroCarga.set(null);
    this.recarregar();
  }

  // ---- seleção ----

  protected alternar(id: string): void {
    const novo = new Set(this.selecionados());
    if (novo.has(id)) novo.delete(id);
    else novo.add(id);
    this.selecionados.set(novo);
  }

  protected alternarTodos(): void {
    this.selecionados.set(
      this.todosMarcados()
        ? new Set()
        : new Set((this.pendentes() ?? []).slice(0, LOTE_MAX).map((p) => p.id)),
    );
  }

  // ---- aprovar ----

  protected aprovarLinha(p: LancamentoDaFila): void {
    this.aprovar([p.id], false);
  }

  protected aprovarSelecionados(): void {
    const marcados = this.selecionados();
    // Na ordem da fila, não na ordem dos cliques.
    const ids = (this.pendentes() ?? []).filter((p) => marcados.has(p.id)).map((p) => p.id);
    this.aprovar(ids, true);
  }

  private aprovar(ids: string[], emLote: boolean): void {
    if (this.ocupado() || ids.length === 0) return;
    const geracao = this.comecarAcao();
    this.aprovandoLote.set(emLote);
    this.api
      .aprovar(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ aprovados }) => {
          if (geracao !== this.geracao) return;
          this.terminarAcao(
            aprovados === 1 ? '1 lançamento aprovado.' : `${aprovados} lançamentos aprovados.`,
          );
        },
        error: (e: unknown) => {
          if (geracao !== this.geracao) return;
          this.falharAcao(e);
        },
      });
  }

  // ---- recusar ----

  /** Alterna: Recusar na linha já aberta fecha o campo, como diz o aria-expanded. */
  protected pedirRecusa(p: LancamentoDaFila): void {
    if (this.ocupado()) return;
    if (this.recusando() === p.id) {
      this.fecharRecusa();
      return;
    }
    this.fecharEdicao();
    this.recusando.set(p.id);
    this.motivo.reset('');
    this.tentouRecusar.set(false);
    this.focarDepois(['#campo-motivo']);
  }

  protected cancelarRecusa(): void {
    const id = this.recusando();
    this.fecharRecusa();
    if (id) this.focarDepois([`#recusar-${id}`, '#titulo-aprovacao']);
  }

  private fecharRecusa(): void {
    this.recusando.set(null);
    this.motivo.reset('');
    this.tentouRecusar.set(false);
  }

  protected motivoInvalido(): boolean {
    return this.tentouRecusar() && this.motivo.invalid;
  }

  protected erroMotivo(): string | null {
    if (!this.motivoInvalido()) return null;
    return this.motivo.hasError('longo') ? MSG_MOTIVO_LONGO : MSG_MOTIVO_OBRIGATORIO;
  }

  protected confirmarRecusa(p: LancamentoDaFila): void {
    if (this.ocupado()) return;
    this.tentouRecusar.set(true);
    if (this.motivo.invalid) {
      this.cdr.detectChanges();
      this.host.nativeElement.querySelector<HTMLElement>('#campo-motivo')?.focus();
      return;
    }
    const motivo = this.motivo.value.trim();
    const geracao = this.comecarAcao();
    this.api
      .recusar(p.id, motivo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (geracao !== this.geracao) return;
          this.fecharRecusa();
          this.terminarAcao('Lançamento recusado.');
        },
        error: (e: unknown) => {
          if (geracao !== this.geracao) return;
          this.falharAcao(e);
        },
      });
  }

  // ---- editar ----

  /** Alterna, como a recusa. O formulário é o `EdicaoLancamento`, que foca o primeiro campo. */
  protected pedirEdicao(p: LancamentoDaFila): void {
    if (this.ocupado()) return;
    const abrir = this.editando() !== p.id;
    this.fecharRecusa();
    this.editando.set(abrir ? p.id : null);
  }

  protected edicaoSalva(): void {
    this.fecharEdicao();
    this.erroAcao.set(null);
    this.terminarAcao('Lançamento alterado.');
  }

  protected cancelarEdicao(): void {
    const id = this.editando();
    this.fecharEdicao();
    if (id) this.focarDepois([`#editar-${id}`, '#titulo-aprovacao']);
  }

  private fecharEdicao(): void {
    this.editando.set(null);
    this.gravandoEdicao.set(false);
  }

  // ---- ação: começo e fim ----

  /** Limpa o resultado da ação anterior e marca a nova no ar; devolve a geração de agora. */
  private comecarAcao(): number {
    this.erroAcao.set(null);
    this.status.set('');
    this.enviando.set(true);
    return this.geracao;
  }

  private terminarAcao(mensagem: string): void {
    this.enviando.set(false);
    this.aprovandoLote.set(false);
    this.status.set(mensagem);
    this.recarregar();
    // A linha do botão some com a recarga: o foco vai para o título da tela.
    this.focarDepois(['#titulo-aprovacao']);
  }

  /** No 422 (já decidido em outra aba, por exemplo) a fila na tela está velha: recarrega. */
  private falharAcao(e: unknown): void {
    this.enviando.set(false);
    this.aprovandoLote.set(false);
    this.erroAcao.set(mensagemDeErro(e));
    // O botão clicado pode sumir na recarga; sem isso o foco do teclado cairia no body.
    this.focarErroNaRecarga = true;
    this.recarregar();
  }

  /** Foca o primeiro seletor que existir depois da próxima renderização. */
  private focarDepois(seletores: string[]): void {
    afterNextRender(
      () => {
        for (const seletor of seletores) {
          const alvo = this.host.nativeElement.querySelector<HTMLElement>(seletor);
          if (alvo) {
            alvo.focus();
            return;
          }
        }
      },
      { injector: this.injector },
    );
  }
}
