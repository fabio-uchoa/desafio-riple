import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, switchMap } from 'rxjs';
import { Sessao } from '../acesso/sessao';
import { formatarData, formatarMinutos, formatarReais } from '../formatacao';
import { Icone } from '../icone';
import { Resposta, comErro, opcaoDePeriodo, periodoNoEndereco } from './consulta';
import { FornecedorApi, PainelDoFornecedor } from './fornecedor.api';
import { ItemDoPeriodo, ItensDoPeriodo } from './itens-do-periodo';

/**
 * Tela "Períodos" do gestor do fornecedor: as OS dos contratos do fornecedor dele no período, com
 * o que falta o gestor decidir, as horas aprovadas e, depois de fechada, o valor. Só consulta.
 */
@Component({
  selector: 'app-periodos-do-fornecedor',
  imports: [Icone, ItensDoPeriodo],
  templateUrl: './fornecedor.html',
  styleUrls: ['./fechamento.scss', './fornecedor.scss'],
})
export class PeriodosDoFornecedor {
  private readonly api = inject(FornecedorApi);
  private readonly sessao = inject(Sessao);
  protected readonly endereco = periodoNoEndereco();

  /** A última resposta: o seletor fica na tela enquanto o outro período carrega. */
  protected readonly painel = signal<PainelDoFornecedor | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  protected readonly detalhando = signal<string | null>(null);
  protected readonly detalhe = signal<Resposta<{ itens: ItemDoPeriodo[] }> | null>(null);

  private readonly cargas = new Subject<string | null>();
  /** Pede o detalhe de uma OS; null só cancela o pedido no ar. */
  private readonly detalhes = new Subject<{ periodo: string; os: string } | null>();

  protected readonly opcoes = computed(() => (this.painel()?.periodos ?? []).map(opcaoDePeriodo));

  protected readonly linhas = computed(() =>
    (this.painel()?.ordens ?? []).map((o) => ({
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
    })),
  );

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
        this.erro.set(erro);
        if (dados) this.painel.set(dados);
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
}
