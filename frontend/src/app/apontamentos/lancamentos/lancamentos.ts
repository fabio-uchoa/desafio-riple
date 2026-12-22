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
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { EMPTY, Subject, catchError, map, of, switchMap } from 'rxjs';
import { mensagemDeErro } from '../../erro-api';
import { formatarData, formatarMinutos } from '../../formatacao';
import { Icone } from '../../icone';
import { RELOGIO, ROTULOS_SITUACAO as ROTULOS_SITUACAO_OS } from '../../ordens-servico/situacao-os';
import { Sessao } from '../../acesso/sessao';
import {
  ApontamentosApi,
  EntradaLancamento,
  ItemDisponivel,
  Lancamento,
  LancamentosDoMes,
  SituacaoLancamento,
} from '../apontamentos.api';
import { calcularJornada, contaDaJornada, formatarHorario } from '../jornada';

/** Um lançamento vai até 1200 minutos (20:00 h), já sem o almoço. */
const MINUTOS_MAX = 1200;
const ATIVIDADE_MAX = 1000;

const MSG_SAIDA_ORDEM = 'A saída precisa ser depois da entrada, no mesmo dia.';
const MSG_HORAS_FAIXA = 'O lançamento vai até 20:00 h.';
const MSG_ATIVIDADE_LONGA = 'A atividade vai até 1.000 caracteres.';
const MSGS_OBRIGATORIO: Record<string, string> = {
  data: 'Informe a data.',
  itemOsId: 'Selecione o item.',
  entrada: 'Informe a entrada.',
  saida: 'Informe a saída.',
  atividade: 'Descreva a atividade.',
};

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

/** Saída vazia, até a entrada, ou que passa de 20:00 h de trabalho. */
function saidaValida(c: AbstractControl<string>): ValidationErrors | null {
  if (!c.value) return { required: true };
  const entrada: unknown = c.parent?.get('entrada')?.value;
  if (typeof entrada !== 'string' || !entrada) return null;
  const jornada = calcularJornada(entrada, c.value);
  if (!jornada) return { ordem: true };
  return jornada.minutos > MINUTOS_MAX ? { faixa: true } : null;
}

/** Atividade de 1 a 1000 caracteres depois do trim, como o servidor confere. */
function atividadeValida(c: AbstractControl): ValidationErrors | null {
  const texto = typeof c.value === 'string' ? c.value.trim() : '';
  if (!texto) return { required: true };
  return texto.length > ATIVIDADE_MAX ? { longa: true } : null;
}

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
  item: string;
  horario: string;
  horas: string;
  rotuloSituacao: string;
  /** Complemento do nome dos botões: "o lançamento de 7:30 h em 22/12, 2/2026". */
  descricao: string;
  podeEditar: boolean;
  podeExcluir: boolean;
  /** Pendente de OS suspensa, concluída ou cancelada: só o gestor pode decidir. */
  avisoOs: string | null;
}

type Formulario = FormGroup<{
  data: FormControl<string>;
  itemOsId: FormControl<string>;
  entrada: FormControl<string>;
  saida: FormControl<string>;
  atividade: FormControl<string>;
}>;
type NomeCampo = keyof Formulario['controls'];

/**
 * Tela "Apontamentos" da pessoa alocada: lança as horas do dia num item de OS, edita ou exclui
 * o que ainda pode e vê o mês com o resumo por situação. Saldo, limite do dia, vigência e
 * situação quem decide é o servidor; a tela só confere o formato antes de enviar.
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
    atividade: new FormControl('', { nonNullable: true, validators: [atividadeValida] }),
  });

  // ---- estado ----

  /** Conta para a qual os dados na tela foram pedidos. */
  private contaId: string | null = null;
  /** Muda a cada troca de conta: respostas de lançar, editar e excluir da anterior são ignoradas. */
  private geracao = 0;

  protected readonly itens = signal<readonly ItemDisponivel[] | null>(null);
  protected readonly erroItens = signal<string | null>(null);

  protected readonly hoje = computed(() => this.relogio.hoje());
  private readonly mesDeHoje = computed(() => this.hoje().slice(0, 7));

  protected readonly mes = signal(this.mesDeHoje());
  protected readonly dadosMes = signal<LancamentosDoMes | null>(null);
  protected readonly erroMes = signal<string | null>(null);

  protected readonly editando = signal<Lancamento | null>(null);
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

  private readonly itemEscolhido = toSignal(this.form.controls.itemOsId.valueChanges, {
    initialValue: '',
  });

  private readonly entrada = toSignal(this.form.controls.entrada.valueChanges, {
    initialValue: '',
  });
  private readonly saida = toSignal(this.form.controls.saida.valueChanges, { initialValue: '' });

  // ---- derivados ----

  /** A conta das horas à vista enquanto a pessoa preenche; vazia sem um horário válido. */
  protected readonly conta = computed(() => {
    const jornada = calcularJornada(this.entrada(), this.saida());
    return jornada ? contaDaJornada(jornada) : '';
  });

  protected readonly semItens = computed(() => this.itens()?.length === 0);

  /** Itens do seletor; o do pendente em edição entra mesmo se a OS não está mais ativa. */
  protected readonly opcoesItem = computed(() => {
    const opcoes = (this.itens() ?? []).map((i) => ({
      id: i.itemOsId,
      rotulo: `${i.os.numero} · ${i.perfil}`,
    }));
    const l = this.editando();
    if (l && !opcoes.some((o) => o.id === l.itemOsId)) {
      opcoes.push({ id: l.itemOsId, rotulo: `${l.os.numero} · ${l.perfil}` });
    }
    return opcoes;
  });

  /**
   * "Cabem H:MM h neste item", do saldo em minutos. Ao editar um pendente do mesmo item, os
   * minutos dele voltam ao saldo, porque o servidor confere sem contar o próprio lançamento.
   */
  protected readonly cabem = computed(() => {
    const item = this.itens()?.find((i) => i.itemOsId === this.itemEscolhido());
    if (!item) return null;
    const l = this.editando();
    const devolvidos = l && l.itemOsId === item.itemOsId ? l.minutos : 0;
    return formatarMinutos(Math.max(item.saldoMinutos + devolvidos, 0));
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

  protected readonly linhas = computed<LinhaLancamento[]>(() => {
    const comItens = !this.semItens();
    return (this.dadosMes()?.lancamentos ?? []).map((l) => {
      const osAtiva = l.os.situacao === 'ativa';
      return {
        l,
        dia: formatarData(l.data).slice(0, 5),
        item: `${l.os.numero} · ${l.perfil}`,
        horario: formatarHorario(l),
        horas: formatarMinutos(l.minutos),
        rotuloSituacao: ROTULOS_SITUACAO[l.situacao],
        descricao: `o lançamento de ${formatarMinutos(l.minutos)} h em ${formatarData(l.data).slice(0, 5)}, ${l.os.numero}`,
        podeEditar: comItens && l.situacao === 'pendente' && osAtiva,
        podeExcluir: l.situacao === 'recusado' || (l.situacao === 'pendente' && osAtiva),
        avisoOs:
          l.situacao === 'pendente' && !osAtiva
            ? `OS ${ROTULOS_SITUACAO_OS[l.os.situacao].toLowerCase()}: aguarde a decisão do gestor.`
            : null,
      };
    });
  });

  constructor() {
    // Uma carga por vez: o pedido novo cancela o anterior (troca de conta, de mês, recarga),
    // então a resposta atrasada da conta anterior nunca chega à tela.
    this.pedidosItens
      .pipe(
        switchMap((pedir) =>
          !pedir
            ? EMPTY
            : this.api.itensDisponiveis().pipe(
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
            : this.api.doMes(mes).pipe(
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

    // O erro da saída depende da entrada: mudou uma, a outra é conferida de novo.
    this.form.controls.entrada.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.saida.updateValueAndValidity());
    this.form.disable({ emitEvent: false });
    // A tela segue a conta: outra conta recarrega tudo, e sem conta (sessão encerrada) o estado
    // some. Sem a permissão, nada é pedido (seria 403): a guarda já leva a pessoa para outra tela.
    effect(() => {
      const conta = this.sessao.usuario();
      const ligada = conta !== null && conta.unidade !== null;
      const id = ligada && conta.permissoes.includes('apontamento:lancar') ? conta.id : null;
      untracked(() => {
        this.trocarConta(id);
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
    this.editando.set(null);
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
    const editando = this.editando();
    if (itens.length === 0 && !editando) {
      this.form.disable({ emitEvent: false });
      return;
    }
    this.form.enable({ emitEvent: false });
    // Um item só já vem escolhido; um item que sumiu da lista sai do seletor.
    const item = this.form.controls.itemOsId;
    if (!editando && !itens.some((i) => i.itemOsId === item.value)) {
      item.setValue(itens.length === 1 ? itens[0].itemOsId : '');
    }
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
    this.form.reset({ data: this.hoje(), itemOsId: item, entrada: '', saida: '', atividade: '' });
    this.tentou.set(false);
  }

  private visivel(c: AbstractControl): boolean {
    return c.enabled && c.invalid && (c.touched || this.tentou());
  }

  protected invalido(nome: NomeCampo): boolean {
    return this.visivel(this.form.controls[nome]);
  }

  protected erroDe(nome: NomeCampo): string | null {
    const c = this.form.controls[nome];
    if (!this.visivel(c)) return null;
    if (c.hasError('required')) return MSGS_OBRIGATORIO[nome];
    if (c.hasError('ordem')) return MSG_SAIDA_ORDEM;
    if (c.hasError('faixa')) return MSG_HORAS_FAIXA;
    if (c.hasError('longa')) return MSG_ATIVIDADE_LONGA;
    return null;
  }

  protected descricao(nome: NomeCampo, ajuda: string | null = null): string | null {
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
      atividade: v.atividade.trim(),
    };
    const editando = this.editando();
    const geracao = this.geracao;
    this.salvando.set(true);
    const chamada = editando ? this.api.editar(editando.id, entrada) : this.api.lancar(entrada);
    chamada.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (geracao !== this.geracao) return;
        this.salvando.set(false);
        this.editando.set(null);
        this.limparFormulario(entrada.itemOsId);
        // O mês na tela passa a ser o do lançamento, para a pessoa ver o que acabou de gravar.
        const mes = entrada.data.slice(0, 7);
        if (mes !== this.mes()) {
          this.mes.set(mes);
          this.dadosMes.set(null);
        }
        this.recarregarTudo();
        this.focarDepois(
          editando ? [`#editar-${editando.id}`, '#campo-entrada'] : ['#campo-entrada'],
        );
      },
      error: (e: unknown) => {
        if (geracao !== this.geracao) return;
        this.salvando.set(false);
        this.erroServidor.set(mensagemDeErro(e));
      },
    });
  }

  protected editar(l: Lancamento): void {
    // Com um POST/PUT no ar, a edição nova se perderia quando ele voltasse e limpasse o formulário.
    if (this.salvando()) return;
    this.confirmando.set(null);
    this.erroExclusao.set(null);
    this.erroServidor.set(null);
    this.tentou.set(false);
    this.editando.set(l);
    this.form.enable({ emitEvent: false });
    this.form.reset({
      data: l.data,
      itemOsId: l.itemOsId,
      entrada: l.entrada ?? '',
      saida: l.saida ?? '',
      atividade: l.atividade,
    });
    this.focarDepois(['#campo-entrada']);
  }

  protected cancelarEdicao(): void {
    const l = this.editando();
    this.editando.set(null);
    this.erroServidor.set(null);
    const itens = this.itens() ?? [];
    this.limparFormulario(itens.length === 1 ? itens[0].itemOsId : '');
    if (itens.length === 0) this.form.disable({ emitEvent: false });
    this.focarDepois(l ? [`#editar-${l.id}`, '#campo-data'] : ['#campo-data']);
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
      .excluir(l.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (geracao !== this.geracao) return;
          this.excluindo.set(false);
          this.confirmando.set(null);
          if (this.editando()?.id === l.id) this.cancelarEdicao();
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
