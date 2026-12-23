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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, Subject, catchError, map, of, switchMap } from 'rxjs';
import { mensagemDeErro } from '../../erro-api';
import { formatarData, formatarMinutos } from '../../formatacao';
import { formatarHorario, fraseDoAlmoco } from '../jornada';
import { Icone } from '../../icone';
import { Sessao } from '../../acesso/sessao';
import { ROTULOS_SITUACAO } from '../../ordens-servico/situacao-os';
import { AprovacaoApi, Fila, FiltrosFila, LancamentoDaFila } from '../apontamentos.api';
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

/** A primeira data que os filtros aceitam: segura o ano digitado pela metade ("0202"). */
const DATA_MIN = '2000-01-01';

/** Data `YYYY-MM-DD` que existe no calendário; qualquer outra coisa vira "". */
function lerData(texto: string | null): string {
  if (!texto || !/^\d{4}-\d{2}-\d{2}$/.test(texto) || texto < DATA_MIN) return '';
  const data = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(texto) ? texto : '';
}

const mesmosFiltros = (a: FiltrosFila, b: FiltrosFila): boolean =>
  a.situacao === b.situacao && a.os === b.os && a.inicio === b.inicio && a.fim === b.fim;

interface LinhaFila {
  p: LancamentoDaFila;
  dia: string;
  item: string;
  horario: string;
  horas: string;
  almoco: string | null;
  /** Complemento do nome dos botões: "o lançamento de Carla Dias, 7:30 h em 22/12, 2/2026". */
  descricao: string;
  /** Por que não dá para editar; null se dá. */
  aviso: string | null;
}

/** O período fechado vem antes, como no servidor: reativar a OS não o reabre. */
function avisoDe({ periodoFechado, os }: LancamentoDaFila): string | null {
  if (periodoFechado) return 'Período fechado: não dá para editar.';
  if (os.situacao === 'ativa') return null;
  return `OS ${ROTULOS_SITUACAO[os.situacao].toLowerCase()}: não dá para editar.`;
}

/**
 * Tela "Aprovação" do gestor: os lançamentos das OS da unidade dele e das unidades abaixo, ou de
 * todas, para o administrador. Na aba
 * Pendentes ele aprova um, vários de uma vez, recusa com motivo ou corrige com justificativa; na
 * Aprovados, só corrige. A aba e os filtros moram no endereço, e quem filtra e decide o que pode é
 * o servidor: depois de cada ação, ou de cada filtro, a fila é pedida de novo.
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
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly motivo = new FormControl('', {
    nonNullable: true,
    validators: [motivoValido],
  });

  // ---- filtros: na query string (?situacao=aprovado&os=2/2026&inicio=...&fim=...) ----

  private readonly parametros = toSignal(this.rota.queryParamMap, { requireSync: true });

  /** O que não faz sentido no endereço é ignorado, como se não estivesse lá. */
  protected readonly filtros = computed<FiltrosFila>(
    () => {
      const p = this.parametros();
      const os = p.get('os') ?? '';
      return {
        situacao: p.get('situacao') === 'aprovado' ? 'aprovado' : 'pendente',
        os: /^\d{1,9}\/\d{4}$/.test(os) ? os : '',
        inicio: lerData(p.get('inicio')),
        fim: lerData(p.get('fim')),
      };
    },
    { equal: mesmosFiltros },
  );
  protected readonly dataMin = DATA_MIN;

  // ---- estado ----

  /** Conta do gestor para quem a fila na tela foi pedida, e os filtros do pedido. */
  private contaId: string | null = null;
  private filtrosPedidos: FiltrosFila | null = null;
  /** Muda a cada troca de conta: respostas de aprovar e recusar da anterior são ignoradas. */
  private geracao = 0;

  protected readonly lancamentos = signal<readonly LancamentoDaFila[] | null>(null);
  /** O seletor de OS e as contagens das abas; ficam na tela enquanto a lista nova carrega. */
  private readonly osDaFila = signal<Fila['os']>([]);
  protected readonly contagens = signal<Fila['contagens'] | null>(null);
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

  /** Pede a fila com os filtros dados; null só cancela o pedido no ar. */
  private readonly pedidos = new Subject<FiltrosFila | null>();

  // ---- derivados ----

  protected readonly alcance = computed(() => {
    const unidade = this.sessao.usuario()?.unidade;
    if (!unidade) return null;
    return this.sessao.emTodasAsUnidades()
      ? 'Lançamentos das OS de todas as unidades'
      : `Lançamentos das OS da unidade ${unidade.nome} e das abaixo dela`;
  });

  /** Uma ação ou uma recarga no ar: os botões esperam para não agir sobre uma fila velha. */
  protected readonly ocupado = computed(
    () => this.enviando() || this.recarregando() || this.gravandoEdicao(),
  );

  protected readonly emPendentes = computed(() => this.filtros().situacao === 'pendente');
  protected readonly temFiltro = computed(() => {
    const { os, inicio, fim } = this.filtros();
    return Boolean(os || inicio || fim);
  });
  /** As abas e os filtros esperam uma ação no ar, mas não uma recarga: filtrar de novo a cancela. */
  protected readonly filtrosPresos = computed(() => this.enviando() || this.gravandoEdicao());

  protected readonly abas = computed(() => [
    { valor: 'pendente' as const, rotulo: 'Pendentes', contagem: this.contagens()?.pendentes },
    { valor: 'aprovado' as const, rotulo: 'Aprovados', contagem: this.contagens()?.aprovados },
  ]);

  /** A OS do endereço entra no seletor mesmo sem lançamento para mostrar. */
  protected readonly opcoesOs = computed(() => {
    const numeros = this.osDaFila().map((o) => o.numero);
    const { os } = this.filtros();
    return !os || numeros.includes(os) ? numeros : [os, ...numeros];
  });

  protected readonly fraseVazia = computed(() => {
    const quais = `Nenhum lançamento ${this.filtros().situacao}`;
    if (this.temFiltro()) return `${quais} com esses filtros.`;
    return this.sessao.emTodasAsUnidades() ? `${quais}.` : `${quais} nas OS das suas unidades.`;
  });

  protected readonly linhas = computed<LinhaFila[]>(() =>
    (this.lancamentos() ?? []).map((p) => {
      const dia = formatarData(p.data).slice(0, 5);
      const horas = formatarMinutos(p.minutos);
      return {
        p,
        dia,
        item: `${p.os.numero} · ${p.perfil}`,
        horario: formatarHorario(p),
        horas,
        almoco: fraseDoAlmoco(p.almoco),
        descricao: `o lançamento de ${p.pessoa.nome}, ${horas} h em ${dia}, ${p.os.numero}`,
        aviso: avisoDe(p),
      };
    }),
  );

  /** "N lançamentos · H:MM h". Minutos inteiros: a soma não tem erro de arredondamento. */
  protected readonly resumo = computed(() => {
    const lista = this.lancamentos();
    if (!lista?.length) return null;
    return {
      quantidade: lista.length,
      rotulo: lista.length === 1 ? 'lançamento' : 'lançamentos',
      horas: formatarMinutos(lista.reduce((soma, p) => soma + p.minutos, 0)),
    };
  });

  protected readonly quantosSelecionados = computed(() => this.selecionados().size);
  protected readonly passaDoLote = computed(() => (this.lancamentos()?.length ?? 0) > LOTE_MAX);
  protected readonly loteCheio = computed(() => this.selecionados().size >= LOTE_MAX);
  protected readonly todosMarcados = computed(() => {
    const n = Math.min(this.lancamentos()?.length ?? 0, LOTE_MAX);
    return n > 0 && this.selecionados().size === n;
  });
  protected readonly algunsMarcados = computed(
    () => this.selecionados().size > 0 && !this.todosMarcados(),
  );

  constructor() {
    // Uma carga por vez: o pedido novo cancela o anterior (troca de conta, de filtro, recarga), então a
    // resposta atrasada da conta anterior nunca chega à tela.
    this.pedidos
      .pipe(
        switchMap((filtros) =>
          filtros === null
            ? EMPTY
            : this.api.fila(filtros).pipe(
                map((fila) => ({ fila, erro: null })),
                catchError((e: unknown) => of({ fila: null, erro: mensagemDeErro(e) })),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ fila, erro }) => {
        this.recarregando.set(false);
        this.erroCarga.set(erro);
        if (fila) this.receber(fila);
        if (this.focarErroNaRecarga) {
          this.focarErroNaRecarga = false;
          this.focarDepois(['.aprovacao__erro', '#titulo-aprovacao']);
        }
      });

    // A tela segue a conta e os filtros do endereço: mudou um deles, a fila é pedida de novo. Sem
    // conta (sessão encerrada) o estado some. Sem a permissão, nada é pedido (seria 403): a guarda já leva a pessoa para outra tela.
    effect(() => {
      const conta = this.sessao.usuario();
      const ligada = conta !== null && conta.unidade !== null;
      const id = ligada && conta.permissoes.includes('apontamento:aprovar') ? conta.id : null;
      const filtros = this.filtros();
      untracked(() => {
        this.trocarConta(id, filtros);
        this.semPessoa.set(conta !== null && !ligada);
        this.semPermissao.set(ligada && id === null);
      });
    });
  }

  // ---- carga ----

  /** Só pede a fila se a conta ou os filtros mudaram; a mesma conta lida de novo não recarrega. */
  private trocarConta(id: string | null, filtros: FiltrosFila): void {
    if (id !== this.contaId) {
      this.contaId = id;
      this.geracao++;
      this.osDaFila.set([]);
      this.contagens.set(null);
      this.enviando.set(false);
      this.aprovandoLote.set(false);
    } else if (filtros === this.filtrosPedidos) return;
    this.filtrosPedidos = filtros;
    this.lancamentos.set(null);
    this.erroCarga.set(null);
    this.selecionados.set(new Set());
    this.fecharRecusa();
    this.fecharEdicao();
    this.focarErroNaRecarga = false;
    this.erroAcao.set(null);
    this.status.set('');
    this.recarregando.set(id !== null);
    this.pedidos.next(id === null ? null : filtros);
  }

  /** A fila nova: a seleção recomeça, e a recusa ou a edição fecha se a linha dela saiu. */
  private receber({ lancamentos, os, contagens }: Fila): void {
    this.lancamentos.set(lancamentos);
    this.osDaFila.set(os);
    this.contagens.set(contagens);
    this.selecionados.set(new Set());
    const saiu = (id: string | null) => id !== null && !lancamentos.some((p) => p.id === id);
    if (saiu(this.recusando())) this.fecharRecusa();
    if (saiu(this.editando())) this.fecharEdicao();
  }

  private recarregar(): void {
    if (this.contaId === null) return;
    this.recarregando.set(true);
    this.pedidos.next(this.filtros());
  }

  protected tentarDeNovo(): void {
    this.erroCarga.set(null);
    this.recarregar();
  }

  // ---- abas e filtros ----

  protected filtrarSituacao(situacao: FiltrosFila['situacao']): void {
    this.navegar({ situacao: situacao === 'pendente' ? null : situacao });
  }

  protected filtrarOs(evento: Event): void {
    this.navegar({ os: (evento.target as HTMLSelectElement).value || null });
  }

  /** Enquanto a data está pela metade, o campo avisa mudança a cada tecla: espera ela ficar inteira. */
  protected filtrarData(nome: 'inicio' | 'fim', evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    if (campo.validity.badInput) return;
    if (campo.value && !lerData(campo.value)) return;
    this.navegar({ [nome]: campo.value || null });
  }

  /** Saiu do campo com a data incompleta: ele volta a mostrar o filtro que está valendo. */
  protected voltarData(nome: 'inicio' | 'fim', evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const incompleta = campo.validity.badInput || (campo.value !== '' && !lerData(campo.value));
    if (incompleta) campo.value = this.filtros()[nome];
  }

  protected limparFiltros(): void {
    this.navegar({ os: null, inicio: null, fim: null });
    // O botão some com os filtros; o foco vai para a aba em que a pessoa está.
    this.focarDepois(['.abas__aba[aria-current]']);
  }

  private navegar(parametros: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.rota,
      queryParams: parametros,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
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
        : new Set((this.lancamentos() ?? []).slice(0, LOTE_MAX).map((p) => p.id)),
    );
  }

  // ---- aprovar ----

  protected aprovarLinha(p: LancamentoDaFila): void {
    this.aprovar([p], false);
  }

  protected aprovarSelecionados(): void {
    const marcados = this.selecionados();
    // Na ordem da fila, não na ordem dos cliques.
    this.aprovar(
      (this.lancamentos() ?? []).filter((p) => marcados.has(p.id)),
      true,
    );
  }

  private aprovar(vistos: LancamentoDaFila[], emLote: boolean): void {
    if (this.ocupado() || vistos.length === 0) return;
    const geracao = this.comecarAcao();
    this.aprovandoLote.set(emLote);
    this.api
      .aprovar(vistos)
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
      .recusar(p, motivo)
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

  /** O formulário mostrava valores velhos: fecha, e a tela avisa e traz os novos. */
  protected edicaoDesatualizada(e: unknown): void {
    this.fecharEdicao();
    this.falharAcao(e);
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

  /** No 422 (já decidido ou alterado por outro gestor, por exemplo) a fila na tela está velha: recarrega. */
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
