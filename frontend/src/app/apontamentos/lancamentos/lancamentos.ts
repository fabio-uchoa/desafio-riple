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
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { EMPTY, Subject, catchError, map, merge, of, switchMap } from 'rxjs';
import { escolhaNoEndereco } from '../../endereco';
import { mensagemDeErro } from '../../erro-api';
import { formatarData, formatarMinutos } from '../../formatacao';
import { Icone } from '../../icone';
import { RELOGIO } from '../../ordens-servico/situacao-os';
import { Sessao } from '../../acesso/sessao';
import {
  ApontamentosApi,
  EntradaLancamento,
  ItemDisponivel,
  Lancamento,
  LancamentosDoMes,
  SituacaoLancamento,
} from '../apontamentos.api';
import {
  CampoLancamento,
  atividadeValida,
  mensagemDoCampo,
  saidaValida,
} from '../campos-lancamento';
import { Bloco, calcularJornada, contaDaJornada, formatarHorario, fraseDoAlmoco } from '../jornada';

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const ROTULOS_SITUACAO: Record<SituacaoLancamento, string> = {
  pendente: 'Pendente',
  aprovado: 'Aprovado',
  recusado: 'Recusado',
};

/** Mês `YYYY-MM` deslocado em meses: ("2026-01", -1) dá "2025-12". */
function somarMeses(mes: string, delta: number): string {
  const [ano, m] = mes.split('-').map(Number);
  const indice = ano * 12 + (m - 1) + delta;
  return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}`;
}

/** "2026-12" vira "dezembro de 2026". */
function nomeDoMes(mes: string): string {
  const [ano, m] = mes.split('-').map(Number);
  return `${MESES[m - 1] ?? ''} de ${ano}`;
}

interface LinhaLancamento {
  l: Lancamento;
  dia: string;
  horario: string;
  horas: string;
  almoco: string | null;
  rotuloSituacao: string;
  /** Complemento do nome dos botões: "o lançamento de 7:30 h em 22/12, 2/2026". */
  descricao: string;
  /** Só quando o administrador lançou no lugar da pessoa. */
  lancado: string | null;
  /** "Alterado por Ana Souza em 22/12"; null se o gestor nunca editou. */
  alterado: string | null;
}

type Formulario = FormGroup<{
  data: FormControl<string>;
  itemOsId: FormControl<string>;
  entrada: FormControl<string>;
  saida: FormControl<string>;
  saidaNoDiaSeguinte: FormControl<boolean>;
  atividade: FormControl<string>;
}>;

/**
 * Tela "Apontamentos" da pessoa alocada: lança as horas do dia num item de OS, exclui o que foi
 * recusado e vê o mês com o resumo por situação. Depois de enviado, quem corrige é o gestor. Saldo, limite do dia, vigência e
 * situação quem decide é o servidor; a tela só confere o formato antes de enviar. O administrador
 * escolhe de quem são as horas e faz o mesmo no lugar da pessoa (DN-47).
 */
@Component({
  selector: 'app-lancamentos',
  imports: [ReactiveFormsModule, Icone],
  templateUrl: './lancamentos.html',
  styleUrl: './lancamentos.scss',
})
export class Lancamentos {
  private readonly api = inject(ApontamentosApi);
  private readonly sessao = inject(Sessao);
  private readonly relogio = inject(RELOGIO);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly form: Formulario = new FormGroup({
    data: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    itemOsId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    entrada: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    saida: new FormControl('', { nonNullable: true, validators: [saidaValida] }),
    saidaNoDiaSeguinte: new FormControl(false, { nonNullable: true }),
    atividade: new FormControl('', { nonNullable: true, validators: [atividadeValida] }),
  });

  // ---- estado ----

  /** O administrador, que escolhe de quem são as horas; a escolha mora no endereço. */
  protected readonly escolhePessoa = this.sessao.emTodasAsUnidades;
  protected readonly daPessoa = escolhaNoEndereco('pessoa');
  protected readonly pessoas = signal<readonly { id: string; nome: string }[] | null>(null);
  protected readonly erroPessoas = signal<string | null>(null);
  /** Falta escolher: nada é pedido até lá. */
  protected readonly faltaEscolher = signal(false);
  private readonly pedidosPessoas = new Subject<boolean>();
  /** A pessoa escolhida para a qual os dados na tela foram pedidos; nula na conta do ATE. */
  private pessoaId: string | null = null;

  /** Conta, e pessoa escolhida, para a qual os dados na tela foram pedidos. */
  private contaId: string | null = null;
  /** Muda a cada troca de conta: respostas de lançar e excluir da anterior são ignoradas. */
  private geracao = 0;

  protected readonly itens = signal<readonly ItemDisponivel[] | null>(null);
  protected readonly erroItens = signal<string | null>(null);

  protected readonly hoje = computed(() => this.relogio.hoje());
  private readonly mesDeHoje = computed(() => this.hoje().slice(0, 7));

  protected readonly mes = signal(this.mesDeHoje());
  protected readonly dadosMes = signal<LancamentosDoMes | null>(null);
  protected readonly erroMes = signal<string | null>(null);

  protected readonly confirmando = signal<string | null>(null);
  protected readonly salvando = signal(false);
  protected readonly excluindo = signal(false);
  protected readonly erroServidor = signal<string | null>(null);
  protected readonly erroExclusao = signal<string | null>(null);
  private readonly tentou = signal(false);
  /** A conta não está ligada a uma pessoa com unidade: a tela não tem o que pedir. */
  protected readonly semPessoa = signal(false);
  /** Há conta com pessoa, mas sem a permissão desta tela: nada é pedido, a tela avisa. */
  protected readonly semPermissao = signal(false);

  /** `false` e `null` só cancelam o pedido no ar (a conta saiu). */
  private readonly pedidosItens = new Subject<boolean>();
  private readonly pedidosMes = new Subject<string | null>();
  /** Pede os horários do dia no formulário; texto vazio só cancela o pedido no ar. */
  private readonly pedidosDia = new Subject<string>();
  /** Sem resposta, a conta sai só com este lançamento: é prévia, e quem desconta é o servidor. */
  private readonly outrosDoDia = signal<readonly Bloco[]>([]);

  private readonly itemEscolhido = toSignal(this.form.controls.itemOsId.valueChanges, {
    initialValue: '',
  });

  private readonly entrada = toSignal(this.form.controls.entrada.valueChanges, {
    initialValue: '',
  });
  private readonly saida = toSignal(this.form.controls.saida.valueChanges, { initialValue: '' });
  private readonly noDiaSeguinte = toSignal(this.form.controls.saidaNoDiaSeguinte.valueChanges, {
    initialValue: false,
  });

  // ---- derivados ----

  /** A conta das horas à vista enquanto a pessoa preenche; vazia sem um horário válido. */
  protected readonly conta = computed(() => {
    const jornada = calcularJornada(
      this.entrada(),
      this.saida(),
      this.outrosDoDia(),
      this.noDiaSeguinte(),
    );
    return jornada ? contaDaJornada(jornada) : '';
  });

  protected readonly semItens = computed(() => this.itens()?.length === 0);

  protected readonly opcoesItem = computed(() =>
    (this.itens() ?? []).map((i) => ({
      id: i.itemOsId,
      rotulo: `${i.os.numero} · ${i.perfil}`,
    })),
  );

  /** "Cabem H:MM h neste item", do saldo em minutos. */
  protected readonly cabem = computed(() => {
    const item = this.itens()?.find((i) => i.itemOsId === this.itemEscolhido());
    return item ? formatarMinutos(Math.max(item.saldoMinutos, 0)) : null;
  });

  protected readonly nomeMes = computed(() => nomeDoMes(this.mes()));
  protected readonly tituloMes = computed(() => {
    const nome = this.nomeMes();
    return nome.charAt(0).toUpperCase() + nome.slice(1);
  });
  /** Não há lançamento no futuro (RN-24): o mês corrente é o último da navegação. */
  protected readonly ehMesAtual = computed(() => this.mes() >= this.mesDeHoje());

  protected readonly resumo = computed(() => {
    const t = this.dadosMes()?.totais;
    if (!t) return null;
    return {
      lancadas: formatarMinutos(t.minutos),
      aprovadas: formatarMinutos(t.aprovados),
      pendentes: formatarMinutos(t.pendentes),
    };
  });

  protected readonly linhas = computed<LinhaLancamento[]>(() =>
    (this.dadosMes()?.lancamentos ?? []).map((l) => {
      const dia = formatarData(l.data).slice(0, 5);
      return {
        l,
        dia,
        horario: formatarHorario(l),
        horas: formatarMinutos(l.minutos),
        almoco: fraseDoAlmoco(l.almoco),
        rotuloSituacao: ROTULOS_SITUACAO[l.situacao],
        descricao: `o lançamento de ${formatarMinutos(l.minutos)} h em ${dia}, ${l.os.numero}`,
        lancado: l.lancadoPor && `Lançado por ${l.lancadoPor}`,
        alterado: l.alteracao
          ? `Alterado por ${l.alteracao.por} em ${formatarData(l.alteracao.em).slice(0, 5)}`
          : null,
      };
    }),
  );

  constructor() {
    // Uma carga por vez: o pedido novo cancela o anterior (troca de conta, de mês, recarga),
    // então a resposta atrasada da conta anterior nunca chega à tela.
    this.pedidosPessoas
      .pipe(
        switchMap((pedir) =>
          !pedir
            ? EMPTY
            : this.api.pessoas().pipe(
                map((pessoas) => ({ pessoas, erro: null })),
                catchError((e: unknown) => of({ pessoas: null, erro: mensagemDeErro(e) })),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ pessoas, erro }) => {
        this.erroPessoas.set(erro);
        this.pessoas.set(pessoas);
      });

    this.pedidosItens
      .pipe(
        switchMap((pedir) =>
          !pedir
            ? EMPTY
            : this.api.itensDisponiveis(this.pessoaId).pipe(
                map((itens) => ({ itens, erro: null })),
                catchError((e: unknown) => of({ itens: null, erro: mensagemDeErro(e) })),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ itens, erro }) => {
        this.erroItens.set(erro);
        if (itens) this.receberItens(itens);
      });

    this.pedidosMes
      .pipe(
        switchMap((mes) =>
          mes === null
            ? EMPTY
            : this.api.doMes(mes, this.pessoaId).pipe(
                map((dados) => ({ dados, erro: null })),
                catchError((e: unknown) => of({ dados: null, erro: mensagemDeErro(e) })),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ dados, erro }) => {
        this.erroMes.set(erro);
        this.dadosMes.set(dados);
      });

    this.pedidosDia
      .pipe(
        switchMap((data) =>
          data ? this.api.dia(data, this.pessoaId).pipe(catchError(() => of([]))) : of([]),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((blocos) => this.outrosDoDia.set(blocos));
    this.form.controls.data.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.pedirDia());

    // O erro da saída depende da entrada e do dia: mudou um deles, ela é conferida de novo.
    merge(
      this.form.controls.entrada.valueChanges,
      this.form.controls.saidaNoDiaSeguinte.valueChanges,
    )
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.saida.updateValueAndValidity());
    this.form.disable({ emitEvent: false });
    // A tela segue a conta: outra conta recarrega tudo, e sem conta (sessão encerrada) o estado
    // some. Sem a permissão, nada é pedido (seria 403): a guarda já leva a pessoa para outra tela.
    let administradorAnterior: string | null = null;
    effect(() => {
      const conta = this.sessao.usuario();
      const ligada = conta !== null && conta.unidade !== null;
      const id = ligada && conta.permissoes.includes('apontamento:lancar') ? conta.id : null;
      const administrador = id && this.escolhePessoa() ? id : null;
      const pessoa = administrador && this.daPessoa.pedido();
      untracked(() => {
        if (administrador !== administradorAnterior) {
          administradorAnterior = administrador;
          this.pessoas.set(null);
          this.erroPessoas.set(null);
          this.pedidosPessoas.next(administrador !== null);
        }
        this.faltaEscolher.set(administrador !== null && !pessoa);
        this.pessoaId = pessoa;
        this.trocarConta(administrador ? pessoa && `${administrador} ${pessoa}` : id);
        this.semPessoa.set(conta !== null && !ligada);
        this.semPermissao.set(ligada && id === null);
      });
    });
    // 5: o erro do servidor era sobre o que estava no formulário; mexeu, ele some.
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.erroServidor.set(null));
  }

  // ---- carga ----

  private trocarConta(id: string | null): void {
    if (id === this.contaId) return;
    this.contaId = id;
    this.geracao++;
    this.confirmando.set(null);
    this.salvando.set(false);
    this.excluindo.set(false);
    this.erroServidor.set(null);
    this.erroExclusao.set(null);
    this.itens.set(null);
    this.erroItens.set(null);
    this.limparFormulario('');
    this.form.disable({ emitEvent: false });
    this.mes.set(this.mesDeHoje());
    this.dadosMes.set(null);
    this.erroMes.set(null);
    if (!id) {
      this.pedidosItens.next(false);
      this.pedidosMes.next(null);
      return;
    }
    this.pedidosItens.next(true);
    this.pedidosMes.next(this.mes());
  }

  private receberItens(itens: readonly ItemDisponivel[]): void {
    this.itens.set(itens);
    if (itens.length === 0) {
      this.form.disable({ emitEvent: false });
      return;
    }
    this.form.enable({ emitEvent: false });
    // Um item só já vem escolhido; um item que sumiu da lista sai do seletor.
    const item = this.form.controls.itemOsId;
    if (!itens.some((i) => i.itemOsId === item.value)) {
      item.setValue(itens.length === 1 ? itens[0].itemOsId : '');
    }
  }

  private pedirDia(): void {
    this.pedidosDia.next(this.contaId ? this.form.controls.data.value : '');
  }

  protected recarregarPessoas(): void {
    this.erroPessoas.set(null);
    this.pedidosPessoas.next(true);
  }

  protected recarregarItens(): void {
    this.erroItens.set(null);
    this.pedidosItens.next(true);
  }

  protected recarregarMes(): void {
    this.erroMes.set(null);
    this.pedidosMes.next(this.mes());
  }

  private recarregarTudo(): void {
    this.pedidosItens.next(true);
    this.pedidosMes.next(this.mes());
  }

  protected irParaMes(delta: number): void {
    this.confirmando.set(null);
    this.erroServidor.set(null);
    this.erroExclusao.set(null);
    this.mes.set(somarMeses(this.mes(), delta));
    this.dadosMes.set(null);
    this.erroMes.set(null);
    this.pedidosMes.next(this.mes());
  }

  // ---- formulário ----

  /** Formulário pronto para um lançamento novo: a data de hoje, o item dado, o resto vazio. */
  private limparFormulario(item: string): void {
    this.form.reset({
      data: this.hoje(),
      itemOsId: item,
      entrada: '',
      saida: '',
      saidaNoDiaSeguinte: false,
      atividade: '',
    });
    this.tentou.set(false);
  }

  protected invalido(nome: CampoLancamento): boolean {
    const c = this.form.controls[nome];
    return c.enabled && c.invalid && (c.touched || this.tentou());
  }

  protected erroDe(nome: CampoLancamento): string | null {
    return this.invalido(nome) ? mensagemDoCampo(nome, this.form.controls[nome]) : null;
  }

  protected descricao(nome: CampoLancamento, ajuda: string | null = null): string | null {
    const ids = [];
    if (ajuda) ids.push(ajuda);
    if (this.invalido(nome)) ids.push(`erro-${nome}`);
    return ids.length ? ids.join(' ') : null;
  }

  protected salvar(): void {
    if (this.salvando() || this.form.disabled) return;
    this.erroServidor.set(null);
    this.tentou.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.cdr.detectChanges();
      this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    const v = this.form.getRawValue();
    const entrada: EntradaLancamento = {
      itemOsId: v.itemOsId,
      data: v.data,
      entrada: v.entrada,
      saida: v.saida,
      saidaNoDiaSeguinte: v.saidaNoDiaSeguinte,
      atividade: v.atividade.trim(),
    };
    const geracao = this.geracao;
    this.salvando.set(true);
    this.api
      .lancar(entrada, this.pessoaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (geracao !== this.geracao) return;
          this.salvando.set(false);
          this.limparFormulario(entrada.itemOsId);
          // O mês na tela passa a ser o do lançamento, para a pessoa ver o que acabou de gravar.
          const mes = entrada.data.slice(0, 7);
          if (mes !== this.mes()) {
            this.mes.set(mes);
            this.dadosMes.set(null);
          }
          this.recarregarTudo();
          this.focarDepois(['#campo-entrada']);
        },
        error: (e: unknown) => {
          if (geracao !== this.geracao) return;
          this.salvando.set(false);
          this.erroServidor.set(mensagemDeErro(e));
        },
      });
  }

  // ---- excluir ----

  protected pedirExclusao(l: Lancamento): void {
    if (this.salvando()) return;
    this.erroExclusao.set(null);
    this.confirmando.set(l.id);
    this.focarDepois(['.confirmacao']);
  }

  protected voltarDaExclusao(): void {
    const id = this.confirmando();
    this.confirmando.set(null);
    this.erroExclusao.set(null);
    if (id) this.focarDepois([`#excluir-${id}`]);
  }

  protected perguntaExclusao(l: Lancamento): string {
    return `Excluir o lançamento de ${formatarMinutos(l.minutos)} h de ${formatarData(l.data)}?`;
  }

  protected confirmarExclusao(l: Lancamento): void {
    if (this.excluindo()) return;
    const geracao = this.geracao;
    this.erroExclusao.set(null);
    this.excluindo.set(true);
    this.api
      .excluir(l.id, this.pessoaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (geracao !== this.geracao) return;
          this.excluindo.set(false);
          this.confirmando.set(null);
          this.recarregarTudo();
          this.focarDepois(['#titulo-mes']);
        },
        error: (e: unknown) => {
          if (geracao !== this.geracao) return;
          this.excluindo.set(false);
          this.erroExclusao.set(mensagemDeErro(e));
        },
      });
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
