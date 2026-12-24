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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, Subject, Subscription, finalize, switchMap } from 'rxjs';
import { Sessao } from '../acesso/sessao';
import {
  DocumentosApi,
  EnvioDoRst,
  Validacao,
  arquivosDaOs,
  telaVelha,
} from '../documentos/documentos.api';
import { DocumentosDoFornecedor } from '../documentos/documentos-do-fornecedor';
import { paraOFornecedor } from '../documentos/etapas';
import { escolhaNoEndereco } from '../endereco';
import { mensagemDeErro } from '../erro-api';
import { formatarData, formatarMinutos, formatarReais } from '../formatacao';
import { Icone } from '../icone';
import { Resposta, comErro, opcaoDePeriodo, periodoNoEndereco } from './consulta';
import { FornecedorApi, PainelDoFornecedor } from './fornecedor.api';
import { ItemDoPeriodo, ItensDoPeriodo } from './itens-do-periodo';

/**
 * Tela "Períodos" do gestor do fornecedor: as OS dos contratos do fornecedor dele no período, com
 * o que falta o gestor decidir, as horas aprovadas e, depois de fechada, o valor e os documentos.
 * O que ele faz aqui é a parte dele nos documentos: valida o relatório de horas e envia o RST.
 * O administrador abre a mesma tela, como "Visão do fornecedor", com as OS de todos ou de um que ele
 * escolhe, e faz a mesma parte no lugar do fornecedor (DN-47).
 */
@Component({
  selector: 'app-periodos-do-fornecedor',
  imports: [Icone, ItensDoPeriodo, DocumentosDoFornecedor],
  templateUrl: './fornecedor.html',
  styleUrls: ['./fechamento.scss', './fornecedor.scss'],
})
export class PeriodosDoFornecedor {
  private readonly api = inject(FornecedorApi);
  private readonly documentosApi = inject(DocumentosApi);
  private readonly sessao = inject(Sessao);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly endereco = periodoNoEndereco();
  protected readonly doFornecedor = escolhaNoEndereco('fornecedor');
  /** O administrador, que vê os fornecedores todos. */
  protected readonly deTodos = this.sessao.emTodasAsUnidades;

  /** A última resposta: o seletor fica na tela enquanto o outro período carrega. */
  protected readonly painel = signal<PainelDoFornecedor | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  protected readonly detalhando = signal<string | null>(null);
  protected readonly detalhe = signal<Resposta<{ itens: ItemDoPeriodo[] }> | null>(null);

  /** A OS com os documentos abertos. */
  protected readonly documentando = signal<string | null>(null);
  protected readonly podeResponder = computed(() => this.sessao.pode('documento:responder'));
  /** A resposta ou o arquivo a caminho do servidor. */
  private acao: Subscription | null = null;
  private readonly noCaminho = signal(false);
  /** A lista pedida de novo, com a OS ainda aberta. */
  private readonly recarregando = signal(false);
  /** Enquanto isso, nada mais sai desta tela e os documentos abertos são os da mesma OS. */
  protected readonly enviando = computed(() => this.noCaminho() || this.recarregando());
  protected readonly erroAcao = signal<string | null>(null);
  /** O que recebe o foco quando a lista chegar de novo. */
  private focoNaRecarga: string | null = null;

  private readonly cargas = new Subject<string | null>();
  /** Pede o detalhe de uma OS; null só cancela o pedido no ar. */
  private readonly detalhes = new Subject<{ periodo: string; os: string } | null>();

  protected readonly opcoes = computed(() => (this.painel()?.periodos ?? []).map(opcaoDePeriodo));

  protected readonly fornecedores = computed(() => this.painel()?.fornecedores ?? []);

  protected readonly linhas = computed(() => {
    const { ordens = [], periodo = null } = this.painel() ?? {};
    return ordens.map((o) => ({
      id: o.os.id,
      numero: o.os.numero,
      projeto: o.projeto,
      fornecedor: this.deTodos() ? o.fornecedor : null,
      pendentes: o.pendentes,
      horas: formatarMinutos(o.minutos),
      valor: o.valor === null ? null : formatarReais(o.valor),
      fechada: o.fechadaEm !== null,
      quando: o.fechadaEm
        ? `em ${formatarData(o.fechadaEm)}`
        : o.reabertaEm && `reaberta em ${formatarData(o.reabertaEm)}`,
      documentos: o.documentos,
      andamento: o.documentos && paraOFornecedor(o.documentos),
      rota: this.api.rota(periodo?.id ?? '', o.os.id),
    }));
  });

  protected readonly resumo = computed(() => {
    const total = this.painel()?.total;
    if (!total) return null;
    const { minutos, pendentes } = total.emAberto;
    const aguardando =
      pendentes === 0
        ? ''
        : ` e ${pendentes === 1 ? '1 lançamento' : `${pendentes} lançamentos`} aguardando a decisão do gestor`;
    return {
      fechado:
        `${total.fechadas} de ${total.ordens} OS, ` +
        `com ${formatarMinutos(total.minutos)} h e ${formatarReais(total.valor)}.`,
      aberto:
        total.fechadas === total.ordens
          ? null
          : `${formatarMinutos(minutos)} h aprovadas${aguardando}.`,
    };
  });

  protected readonly fraseVazia = computed(() => {
    const periodo = this.painel()?.periodo;
    if (!periodo) return 'Nenhum período cadastrado.';
    return `Nenhuma OS ${this.deTodos() ? '' : 'sua '}em ${periodo.nome}.`;
  });

  constructor() {
    this.cargas
      .pipe(
        switchMap((periodo) => comErro(this.api.painel(periodo, this.doFornecedor.pedido()))),
        takeUntilDestroyed(),
      )
      .subscribe(({ dados, erro }) => {
        this.carregando.set(false);
        this.recarregando.set(false);
        this.erro.set(erro);
        if (dados) this.painel.set(dados);
        // Os números da lista podem ter mudado: o detalhe aberto acompanha.
        const os = this.detalhando();
        if (dados?.periodo && os) this.detalhes.next({ periodo: dados.periodo.id, os });
        if (this.focoNaRecarga) this.focarDepois(this.focoNaRecarga);
        this.focoNaRecarga = null;
      });

    this.detalhes
      .pipe(
        switchMap((d) => (d ? comErro(this.api.detalhe(d.periodo, d.os)) : EMPTY)),
        takeUntilDestroyed(),
      )
      .subscribe((resposta) => this.detalhe.set(resposta));

    // A tela segue a conta, o período e o fornecedor do endereço: mudou um, tudo é pedido de novo.
    let contaAnterior: string | undefined;
    effect(() => {
      const conta = this.sessao.usuario()?.id;
      this.endereco.pedido();
      this.doFornecedor.pedido();
      untracked(() => {
        if (conta !== contaAnterior) this.painel.set(null);
        contaAnterior = conta;
        if (conta) this.carregar();
      });
    });
  }

  protected carregar(): void {
    // Chegando depois, o que saiu da tela anterior passaria por cima do que for feito nesta.
    this.acao?.unsubscribe();
    this.fecharDetalhe();
    this.documentando.set(null);
    this.erroAcao.set(null);
    this.focoNaRecarga = null;
    this.erro.set(null);
    this.carregando.set(true);
    this.cargas.next(this.endereco.pedido());
  }

  protected alternarDetalhe(os: string): void {
    if (this.detalhando() === os) {
      this.fecharDetalhe();
      return;
    }
    this.detalhando.set(os);
    this.pedirDetalhe(os);
  }

  protected pedirDetalhe(os: string): void {
    const periodo = this.painel()?.periodo;
    if (!periodo) return;
    this.detalhe.set(null);
    this.detalhes.next({ periodo: periodo.id, os });
  }

  private fecharDetalhe(): void {
    this.detalhando.set(null);
    this.detalhe.set(null);
    this.detalhes.next(null);
  }

  protected alternarDocumentos(os: string): void {
    this.documentando.update((aberta) => (aberta === os ? null : os));
  }

  /** `rota` é a da OS que está aberta. */
  protected responder(rota: string, validacao: Validacao): void {
    const { relatorio } = arquivosDaOs(rota);
    this.enviar(this.documentosApi.responder(relatorio, validacao), '#doc-relatorio');
  }

  protected enviarRst(rota: string, envio: EnvioDoRst): void {
    this.enviar(this.documentosApi.enviarRst(arquivosDaOs(rota).rst, envio), '#doc-rst');
  }

  /**
   * De um envio ou de um download; nulo quando o anterior deixa de valer. Se o que está na tela
   * mudou no servidor, a lista é pedida de novo.
   */
  protected mostrarErro(erro: unknown): void {
    this.erroAcao.set(erro ? mensagemDeErro(erro) : null);
    if (telaVelha(erro)) this.recarregar('.fechamento__erro');
    else if (erro) this.focarDepois('.fechamento__erro');
  }

  /** Se só a rede falhou, o motivo ou o arquivo escolhido fica na tela, para tentar de novo. */
  private enviar(pedido: Observable<void>, foco: string): void {
    if (this.enviando()) return;
    this.noCaminho.set(true);
    this.erroAcao.set(null);
    this.acao = pedido
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.noCaminho.set(false)),
      )
      .subscribe({
        next: () => this.recarregar(foco),
        error: (e: unknown) => this.mostrarErro(e),
      });
  }

  /** Pede a lista de novo, com a OS ainda aberta. */
  private recarregar(foco: string): void {
    this.recarregando.set(true);
    this.focoNaRecarga = foco;
    this.cargas.next(this.endereco.pedido() ?? this.painel()?.periodo?.id ?? null);
  }

  private focarDepois(seletor: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus(), {
      injector: this.injector,
    });
  }
}
