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
import { EMPTY, Observable, Subject, switchMap } from 'rxjs';
import { Sessao } from '../acesso/sessao';
import { BaixarPdf } from '../documentos/baixar-pdf';
import { SituacaoDoTermo, arquivosDaOs } from '../documentos/documentos.api';
import { mensagemDeErro } from '../erro-api';
import { formatarData, formatarMinutos, formatarReais } from '../formatacao';
import { Icone } from '../icone';
import { Resposta, comErro, opcaoDePeriodo, periodoNoEndereco } from './consulta';
import { FornecedorApi, PainelDoFornecedor } from './fornecedor.api';
import { ItemDoPeriodo, ItensDoPeriodo } from './itens-do-periodo';

const exibirTermo = ({ versao, emitidoEm, recebidoPor, recebidoEm }: SituacaoDoTermo) => ({
  versao,
  emitido: `versão ${versao}, emitida em ${formatarData(emitidoEm)}`,
  recebido: recebidoEm && `${recebidoPor} confirmou o recebimento em ${formatarData(recebidoEm)}.`,
  situacao: recebidoEm ? `termo recebido em ${formatarData(recebidoEm)}` : 'termo para confirmar',
});

/**
 * Tela "Períodos" do gestor do fornecedor: as OS dos contratos do fornecedor dele no período, com
 * o que falta o gestor decidir, as horas aprovadas e, depois de fechada, o valor e os documentos.
 * A única coisa que ele faz aqui é confirmar que recebeu o termo de aceite, ou desfazer.
 */
@Component({
  selector: 'app-periodos-do-fornecedor',
  imports: [Icone, ItensDoPeriodo, BaixarPdf],
  templateUrl: './fornecedor.html',
  styleUrls: ['./fechamento.scss', './fornecedor.scss'],
})
export class PeriodosDoFornecedor {
  private readonly api = inject(FornecedorApi);
  private readonly sessao = inject(Sessao);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly endereco = periodoNoEndereco();

  /** A última resposta: o seletor fica na tela enquanto o outro período carrega. */
  protected readonly painel = signal<PainelDoFornecedor | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  protected readonly detalhando = signal<string | null>(null);
  protected readonly detalhe = signal<Resposta<{ itens: ItemDoPeriodo[] }> | null>(null);

  /** A OS com os documentos abertos. */
  protected readonly documentando = signal<string | null>(null);
  protected readonly podeReceber = computed(() => this.sessao.pode('termo:receber'));
  /** Uma confirmação no ar, até a lista chegar de novo. */
  protected readonly enviando = signal(false);
  protected readonly erroAcao = signal<string | null>(null);
  /** O que recebe o foco quando a lista chegar de novo. */
  private focoNaRecarga: string | null = null;

  private readonly cargas = new Subject<string | null>();
  /** Pede o detalhe de uma OS; null só cancela o pedido no ar. */
  private readonly detalhes = new Subject<{ periodo: string; os: string } | null>();

  protected readonly opcoes = computed(() => (this.painel()?.periodos ?? []).map(opcaoDePeriodo));

  protected readonly linhas = computed(() => {
    const { ordens = [], periodo = null } = this.painel() ?? {};
    return ordens.map((o) => ({
      id: o.os.id,
      numero: o.os.numero,
      projeto: o.projeto,
      pendentes: o.pendentes,
      horas: formatarMinutos(o.minutos),
      valor: o.valor === null ? null : formatarReais(o.valor),
      fechada: o.fechadaEm !== null,
      quando: o.fechadaEm
        ? `em ${formatarData(o.fechadaEm)}`
        : o.reabertaEm && `reaberta em ${formatarData(o.reabertaEm)}`,
      termo: o.termo && exibirTermo(o.termo),
      arquivos: arquivosDaOs(this.api.rota(periodo?.id ?? '', o.os.id)),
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
    return periodo ? `Nenhuma OS sua em ${periodo.nome}.` : 'Nenhum período cadastrado.';
  });

  constructor() {
    this.cargas
      .pipe(
        switchMap((periodo) => comErro(this.api.painel(periodo))),
        takeUntilDestroyed(),
      )
      .subscribe(({ dados, erro }) => {
        this.carregando.set(false);
        this.enviando.set(false);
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

    // A tela segue a conta e o período do endereço: mudou um deles, tudo é pedido de novo.
    let contaAnterior: string | undefined;
    effect(() => {
      const conta = this.sessao.usuario()?.id;
      this.endereco.pedido();
      untracked(() => {
        if (conta !== contaAnterior) this.painel.set(null);
        contaAnterior = conta;
        if (conta) this.carregar();
      });
    });
  }

  protected carregar(): void {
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

  protected confirmarRecebimento(clique: MouseEvent, os: string, versao: number): void {
    const periodo = this.painel()?.periodo;
    if (periodo) this.enviar(clique, this.api.confirmarRecebimento(periodo.id, os, versao));
  }

  protected desfazerRecebimento(clique: MouseEvent, os: string): void {
    const periodo = this.painel()?.periodo;
    if (periodo) this.enviar(clique, this.api.desfazerRecebimento(periodo.id, os));
  }

  protected mostrarErro(mensagem: string | null): void {
    this.erroAcao.set(mensagem);
    if (mensagem) this.focarDepois('.fechamento__erro');
  }

  private enviar({ detail }: MouseEvent, pedido: Observable<void>): void {
    // Confirmar e desfazer aparecem no mesmo lugar: o segundo clique de um duplo clique já cairia
    // no outro botão.
    if (this.enviando() || detail > 1) return;
    this.enviando.set(true);
    this.erroAcao.set(null);
    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.recarregar('#recebimento'),
      error: (e: unknown) => {
        this.erroAcao.set(mensagemDeErro(e));
        this.recarregar('.fechamento__erro');
      },
    });
  }

  /** Aceita ou recusada, a lista na tela está velha: pede de novo, com a OS ainda aberta. */
  private recarregar(foco: string): void {
    this.focoNaRecarga = foco;
    this.cargas.next(this.endereco.pedido() ?? this.painel()?.periodo?.id ?? null);
  }

  private focarDepois(seletor: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus(), {
      injector: this.injector,
    });
  }
}
