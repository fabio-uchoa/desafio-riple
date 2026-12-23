import {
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
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EMPTY, Observable, Subject, Subscription, switchMap } from 'rxjs';
import { Sessao } from '../acesso/sessao';
import { salvar } from '../arquivo';
import { SituacaoDosDocumentos } from '../documentos/documentos.api';
import { paraOGestor } from '../documentos/etapas';
import { mensagemDeErro } from '../erro-api';
import { formatarData, formatarMinutos, formatarReais } from '../formatacao';
import { Icone } from '../icone';
import {
  JUSTIFICATIVA_MIN,
  caracteresDaJustificativa,
  justificativaValida,
  mensagemDaJustificativa,
} from '../justificativa';
import {
  Resposta,
  comErro,
  filtrosNoEndereco,
  opcaoDePeriodo,
  periodoNoEndereco,
} from './consulta';
import {
  Consolidado,
  DetalheDaOs,
  FechamentoApi,
  FiltrosDoPainel,
  OsNoPeriodo,
  Painel,
  Periodo,
  SomaDoPeriodo,
} from './fechamento.api';
import { ItensDoPeriodo } from './itens-do-periodo';

/** Até onde os documentos de um fechamento reaberto tinham chegado; nulo se nem começaram. */
function deixouDeValer({ relatorio, rst, termo }: SituacaoDosDocumentos): string | null {
  const frase = (oque: string, em: string) => `${oque} em ${formatarData(em)} deixou de valer.`;
  if (termo?.assinadoEm) return frase('O termo assinado', termo.assinadoEm);
  if (termo) return frase('O termo emitido', termo.emitidoEm);
  if (rst) return frase('O RST enviado', rst.em);
  return relatorio && frase('O relatório de horas disponibilizado', relatorio.em);
}

function linhaDoConsolidado(id: string, nome: string, s: SomaDoPeriodo) {
  const { minutos, valor, pendentes } = s.emAberto;
  return {
    id,
    nome,
    fechadas: `${s.fechadas} de ${s.ordens}`,
    horas: formatarMinutos(s.minutos),
    valor: formatarReais(s.valor),
    emAberto:
      s.fechadas === s.ordens ? null : `${formatarMinutos(minutos)} h, ${formatarReais(valor)}`,
    pendentes: pendentes === 0 ? null : pendentes === 1 ? '1 pendente' : `${pendentes} pendentes`,
  };
}

/**
 * Tela "Faturamento" do gestor e do administrador: escolhe o período e vê, em cada OS ao alcance
 * dele, o que falta decidir, as horas aprovadas e o valor; embaixo, o que já fechou por fornecedor.
 * Fecha uma OS por vez, depois de confirmar; da fechada saem os documentos. Só o administrador
 * reabre, com justificativa. O período e os filtros moram no endereço; quem decide se dá para fechar ou reabrir é o servidor, e depois de cada
 * tentativa a lista é pedida de novo.
 */
@Component({
  selector: 'app-fechamento',
  imports: [ReactiveFormsModule, RouterLink, Icone, ItensDoPeriodo],
  templateUrl: './fechamento.html',
  styleUrl: './fechamento.scss',
})
export class Fechamento {
  private readonly api = inject(FechamentoApi);
  private readonly sessao = inject(Sessao);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly endereco = periodoNoEndereco();
  private readonly pedido = this.endereco.pedido;
  protected readonly filtros = filtrosNoEndereco();

  /** A conta para quem a lista foi pedida. */
  private contaId: string | null = null;
  /** Muda a cada troca de conta ou de período: a resposta de um fechamento anterior é ignorada. */
  private geracao = 0;

  /** Os períodos ficam na tela enquanto a lista de outro carrega. */
  private readonly periodos = signal<readonly Periodo[]>([]);
  protected readonly periodo = signal<Periodo | null>(null);
  protected readonly ordens = signal<readonly OsNoPeriodo[] | null>(null);
  private readonly opcoesDosFiltros = signal<Painel['opcoes']>({ os: [], projetos: [] });
  private readonly consolidado = signal<Consolidado | null>(null);
  protected readonly erroCarga = signal<string | null>(null);
  private readonly recarregando = signal(false);

  /** A OS com a confirmação aberta e a OS com o detalhe aberto; uma de cada por vez. */
  protected readonly confirmando = signal<string | null>(null);
  protected readonly detalhando = signal<string | null>(null);
  protected readonly detalhe = signal<Resposta<DetalheDaOs> | null>(null);

  /** A OS com o formulário de reabrir. Fica aberto depois de um erro, com o que foi escrito. */
  protected readonly reabrindo = signal<string | null>(null);
  protected readonly justificativa = new FormControl('', {
    nonNullable: true,
    validators: [justificativaValida],
  });
  private readonly textoDigitado = toSignal(this.justificativa.valueChanges, { initialValue: '' });
  protected readonly digitados = computed(() => caracteresDaJustificativa(this.textoDigitado()));
  protected readonly minimo = JUSTIFICATIVA_MIN;

  /** Um fechamento ou uma reabertura no ar. */
  protected readonly enviando = signal(false);
  protected readonly exportando = signal(false);
  private exportacao: Subscription | null = null;
  /** Depois de um erro ao fechar ou reabrir, o foco vai para o alerta assim que a lista recarregar. */
  private focarErroNaRecarga = false;
  protected readonly erroAcao = signal<string | null>(null);
  /** Resultado curto da última ação, lido pela região de status. */
  protected readonly status = signal('');

  private readonly cargas = new Subject<{
    periodo: string | null;
    filtros: FiltrosDoPainel;
  } | null>();
  /** Pede o detalhe de uma OS; null só cancela o pedido no ar. */
  private readonly detalhes = new Subject<{ periodo: string; os: string } | null>();

  protected readonly alcance = computed(() => {
    const unidade = this.sessao.usuario()?.unidade;
    if (!unidade) return null;
    return this.sessao.emTodasAsUnidades()
      ? 'Horas aprovadas das OS de todas as unidades'
      : `Horas aprovadas das OS da unidade ${unidade.nome} e das abaixo dela`;
  });
  protected readonly administra = computed(() => this.sessao.pode('periodo:administrar'));
  protected readonly semPessoa = computed(() => {
    const conta = this.sessao.usuario();
    return conta !== null && conta.unidade === null;
  });
  protected readonly ocupado = computed(() => this.enviando() || this.recarregando());

  /** Um período futuro só aparece se o endereço pediu por ele. */
  protected readonly opcoes = computed(() => {
    const atual = this.periodo()?.id;
    return this.periodos()
      .filter((p) => !p.futuro || p.id === atual)
      .map(opcaoDePeriodo);
  });

  protected readonly temFiltro = computed(() => {
    const { os, projeto } = this.filtros.atuais();
    return Boolean(os || projeto);
  });
  /** A OS do endereço entra no seletor mesmo sem estar no período. */
  protected readonly opcoesOs = computed(() => {
    const numeros = this.opcoesDosFiltros().os;
    const { os } = this.filtros.atuais();
    return !os || numeros.includes(os) ? numeros : [os, ...numeros];
  });
  protected readonly opcoesProjeto = computed(() => {
    const { projetos } = this.opcoesDosFiltros();
    const { projeto } = this.filtros.atuais();
    return !projeto || projetos.some((p) => p.id === projeto)
      ? projetos
      : [{ id: projeto, nome: 'Projeto fora deste período' }, ...projetos];
  });

  protected readonly linhas = computed(() =>
    (this.ordens() ?? []).map((o) => ({
      o,
      horas: formatarMinutos(o.minutos),
      valor: formatarReais(o.valor),
      fechada: o.fechamento ? `por ${o.fechamento.por} em ${formatarData(o.fechamento.em)}` : null,
      andamento: o.fechamento && paraOGestor(o.fechamento.documentos),
      temDocumento: !!o.fechamento?.documentos.relatorio,
      reaberta: o.reabertura
        ? `reaberta por ${o.reabertura.por} em ${formatarData(o.reabertura.em)}`
        : null,
    })),
  );

  /** Uma linha por fornecedor e, com mais de um, a do total. */
  protected readonly fornecedores = computed(() => {
    const c = this.consolidado();
    if (!c) return [];
    const linhas = c.fornecedores.map((f) =>
      linhaDoConsolidado(f.fornecedor.id, f.fornecedor.razaoSocial, f),
    );
    return linhas.length > 1 ? [...linhas, linhaDoConsolidado('total', 'Total', c.total)] : linhas;
  });

  /** Só o que fechou vai para o arquivo. */
  protected readonly temFechada = computed(() =>
    (this.ordens() ?? []).some((o) => o.fechamento !== null),
  );

  protected readonly fraseVazia = computed(() => {
    const periodo = this.periodo();
    if (!periodo) return 'Nenhum período cadastrado.';
    if (this.temFiltro()) return `Nenhuma OS em ${periodo.nome} com esses filtros.`;
    return this.sessao.emTodasAsUnidades()
      ? `Nenhuma OS em ${periodo.nome}.`
      : `Nenhuma OS das suas unidades em ${periodo.nome}.`;
  });

  protected readonly historico = computed(() =>
    (this.detalhe()?.dados?.historico ?? []).map((h) => ({
      id: h.id,
      fechada:
        `Fechada por ${h.fechadoPor} em ${formatarData(h.fechadoEm)}, ` +
        `com ${formatarMinutos(h.minutos)} h e ${formatarReais(h.valor)}.`,
      reaberta: `Reaberta por ${h.reabertoPor} em ${formatarData(h.reabertoEm)}: “${h.justificativa}”`,
      documentos: deixouDeValer(h.documentos),
    })),
  );

  constructor() {
    // Uma carga por vez: a nova cancela a anterior (troca de conta, de período, recarga).
    this.cargas
      .pipe(
        switchMap((c) => (c ? comErro(this.api.painel(c.periodo, c.filtros)) : EMPTY)),
        takeUntilDestroyed(),
      )
      .subscribe(({ dados, erro }) => {
        this.recarregando.set(false);
        this.erroCarga.set(erro);
        if (dados) this.receber(dados);
        if (this.focarErroNaRecarga) {
          this.focarErroNaRecarga = false;
          this.focarDepois(['.fechamento__erro', '#titulo-fechamento']);
        }
      });

    this.detalhes
      .pipe(
        switchMap((d) => (d ? comErro(this.api.detalhe(d.periodo, d.os)) : EMPTY)),
        takeUntilDestroyed(),
      )
      .subscribe((resposta) => this.detalhe.set(resposta));

    // A tela segue a conta, o período e os filtros do endereço: mudou um, tudo é pedido de novo.
    effect(() => {
      const conta = this.sessao.usuario();
      const id = conta?.unidade ? conta.id : null;
      const periodo = this.pedido();
      const filtros = this.filtros.atuais();
      untracked(() => this.recomecar(id, periodo, filtros));
    });
  }

  // ---- carga ----

  private recomecar(
    contaId: string | null,
    periodo: string | null,
    filtros: FiltrosDoPainel,
  ): void {
    if (contaId !== this.contaId) {
      this.contaId = contaId;
      this.periodos.set([]);
      this.periodo.set(null);
      this.opcoesDosFiltros.set({ os: [], projetos: [] });
    }
    this.geracao++;
    this.ordens.set(null);
    this.erroCarga.set(null);
    this.erroAcao.set(null);
    this.status.set('');
    this.enviando.set(false);
    this.exportacao?.unsubscribe();
    this.exportando.set(false);
    this.focarErroNaRecarga = false;
    this.confirmando.set(null);
    this.fecharReabertura();
    this.fecharDetalhe();
    this.recarregando.set(contaId !== null);
    this.cargas.next(contaId === null ? null : { periodo, filtros });
  }

  private receber({ periodos, periodo, ordens, consolidado, opcoes }: Painel): void {
    this.periodos.set(periodos);
    this.periodo.set(periodo);
    this.ordens.set(ordens);
    this.consolidado.set(consolidado);
    this.opcoesDosFiltros.set(opcoes);
    // Outro gestor pode ter reaberto enquanto o formulário estava na tela.
    if (!ordens.some((o) => o.os.id === this.reabrindo() && o.fechamento)) this.fecharReabertura();
  }

  /** Pede de novo o período que está na tela, mesmo que o endereço não o diga. */
  private recarregar(): void {
    this.recarregando.set(true);
    this.cargas.next({
      periodo: this.pedido() ?? this.periodo()?.id ?? null,
      filtros: this.filtros.atuais(),
    });
  }

  protected tentarDeNovo(): void {
    this.erroCarga.set(null);
    this.recarregar();
  }

  // ---- detalhe ----

  protected alternarDetalhe(o: OsNoPeriodo): void {
    if (this.detalhando() === o.os.id) {
      this.fecharDetalhe();
      return;
    }
    this.detalhando.set(o.os.id);
    this.pedirDetalhe(o);
  }

  protected pedirDetalhe(o: OsNoPeriodo): void {
    const periodo = this.periodo();
    if (!periodo) return;
    this.detalhe.set(null);
    this.detalhes.next({ periodo: periodo.id, os: o.os.id });
  }

  private fecharDetalhe(): void {
    this.detalhando.set(null);
    this.detalhe.set(null);
    this.detalhes.next(null);
  }

  // ---- fechar ----

  protected pedirConfirmacao(o: OsNoPeriodo): void {
    if (this.ocupado()) return;
    this.fecharReabertura();
    this.confirmando.set(o.os.id);
    this.focarDepois(['.confirmacao']);
  }

  protected voltar(): void {
    const id = this.confirmando();
    this.confirmando.set(null);
    if (id) this.focarDepois([`#fechar-${id}`]);
  }

  protected confirmar(o: OsNoPeriodo): void {
    const periodo = this.periodo();
    if (this.ocupado() || !periodo) return;
    this.enviar(this.api.fechar(periodo.id, o), `OS ${o.os.numero} fechada em ${periodo.nome}.`);
  }

  // ---- reabrir ----

  protected pedirReabertura(o: OsNoPeriodo): void {
    if (this.ocupado()) return;
    this.confirmando.set(null);
    this.fecharReabertura();
    this.reabrindo.set(o.os.id);
    this.focarDepois(['#justificativa']);
  }

  protected desistirDeReabrir(): void {
    const id = this.reabrindo();
    this.fecharReabertura();
    if (id) this.focarDepois([`#reabrir-${id}`]);
  }

  protected reabrir(o: OsNoPeriodo): void {
    const periodo = this.periodo();
    if (this.ocupado() || !periodo || !o.fechamento) return;
    this.justificativa.markAsTouched();
    if (this.justificativa.invalid) {
      this.focarDepois(['#justificativa']);
      return;
    }
    const corpo = {
      fechamentoId: o.fechamento.id,
      justificativa: this.justificativa.value.trim(),
    };
    this.enviar(
      this.api.reabrir(periodo.id, o.os.id, corpo),
      `OS ${o.os.numero} reaberta em ${periodo.nome}.`,
    );
  }

  protected erroDaJustificativa(): string | null {
    const c = this.justificativa;
    return c.invalid && c.touched ? mensagemDaJustificativa(c) : null;
  }

  private fecharReabertura(): void {
    this.reabrindo.set(null);
    this.justificativa.reset();
  }

  // ---- exportar ----

  /** Trocar de conta ou de período cancela o pedido no ar. */
  protected exportar(): void {
    const periodo = this.periodo();
    if (this.exportando() || !periodo) return;
    this.erroAcao.set(null);
    this.status.set('');
    this.exportando.set(true);
    this.exportacao = this.api
      .exportar(periodo.id, this.filtros.atuais())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (arquivo) => {
          this.exportando.set(false);
          salvar(arquivo);
          this.status.set(`Arquivo de ${periodo.nome} exportado.`);
        },
        error: (e: unknown) => {
          this.exportando.set(false);
          this.erroAcao.set(mensagemDeErro(e));
          this.focarDepois(['.fechamento__erro']);
        },
      });
  }

  // ---- o que fechar e reabrir têm em comum ----

  private enviar(pedido: Observable<unknown>, sucesso: string): void {
    const geracao = this.geracao;
    this.erroAcao.set(null);
    this.status.set('');
    this.enviando.set(true);
    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (geracao !== this.geracao) return;
        this.fecharReabertura();
        this.terminar();
        this.status.set(sucesso);
        // O botão some com a recarga: o foco vai para o título da tela.
        this.focarDepois(['#titulo-fechamento']);
      },
      error: (e: unknown) => {
        if (geracao !== this.geracao) return;
        this.focarErroNaRecarga = true;
        this.terminar();
        this.erroAcao.set(mensagemDeErro(e));
      },
    });
  }

  /** Aceita ou recusada, a lista na tela está velha: pede de novo. */
  private terminar(): void {
    this.enviando.set(false);
    this.confirmando.set(null);
    this.fecharDetalhe();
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

  protected readonly formatarData = formatarData;
}
