import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Sessao } from '../../acesso/sessao';
import { Subscription } from 'rxjs';
import { mensagemDeErro } from '../../erro-api';
import {
  formatarData,
  formatarHoras,
  formatarHorasSemUnidade,
  formatarReais,
  paraMicro,
} from '../../formatacao';
import { Icone } from '../../icone';
import { DetalheOs, OrdensServicoApi, PessoaElegivel, SituacaoOs } from '../ordens-servico.api';
import {
  alertaDeConsumo,
  diasParaOFim,
  emAndamento,
  exibicaoDoSaldo,
  larguraDaParte,
  percentualInteiro,
  prazoDecorrido,
  RELOGIO,
  ROTULOS_SITUACAO,
} from '../situacao-os';

type Confirmavel = 'cancelar' | 'concluir';

const IDS_BOTOES: Record<Confirmavel, string> = {
  cancelar: 'acao-cancelar',
  concluir: 'acao-concluir',
};

/** Id do botão Remover de uma pessoa num item; usado para devolver o foco. */
export function idBotaoRemover(itemId: string, pessoaId: string): string {
  return `remover-${itemId}-${pessoaId}`;
}

/** Iniciais do nome (primeiro e último nome), para o círculo ao lado da pessoa alocada. */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '';
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : '';
  return (partes[0][0] + ultima).toLocaleUpperCase('pt-BR');
}

/**
 * Percentual para a descrição do gráfico, truncado como em toda a tela, mas "menos de 1%"
 * quando a parte existe e não chega a 1% (0% diria que não há nada).
 */
function pctDescrito(parte: string, total: string): string {
  const p = percentualInteiro(parte, total);
  return p === 0 && paraMicro(parte) > 0n && paraMicro(total) > 0n ? 'menos de 1%' : `${p}%`;
}

function inteiro(n: number): string {
  return n.toLocaleString('pt-BR');
}

/**
 * Uma linha de "Parte desta OS": a ESP (em reais) ou um item do contrato (em horas). O total
 * não tem coluna própria: vai escrito embaixo do nome ("Secretaria Exemplo · R$ 200.000,00" na
 * ESP, "1.000,00 h no contrato" no item).
 */
interface LinhaParte {
  chave: string;
  nome: string;
  detalhe: string;
  esta: string;
  outras: string;
  livre: string;
  larguraEsta: string | null;
  larguraOutras: string | null;
  descricao: string;
}

function linhaParte(
  chave: string,
  nome: string,
  detalhe: string,
  valores: { total: string; esta: string; outras: string; livre: string },
  formatar: (v: string) => string,
): LinhaParte {
  const { total, esta, outras, livre } = valores;
  return {
    chave,
    nome,
    detalhe,
    esta: formatar(esta),
    outras: formatar(outras),
    livre: formatar(livre),
    // Parte zerada não é desenhada (a barra mínima de 2px diria que existe).
    larguraEsta: paraMicro(esta) > 0n ? larguraDaParte(esta, total) : null,
    larguraOutras: paraMicro(outras) > 0n ? larguraDaParte(outras, total) : null,
    descricao: `Esta OS ${pctDescrito(esta, total)}, outras OS ${pctDescrito(outras, total)}, livre ${pctDescrito(livre, total)}`,
  };
}

@Component({
  selector: 'app-detalhe-os',
  imports: [RouterLink, Icone],
  styleUrl: './detalhe-os.scss',
  templateUrl: './detalhe-os.html',
})
export class DetalheDaOs {
  private readonly api = inject(OrdensServicoApi);
  private readonly rota = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  /** Data de hoje, lida a cada uso: o prazo vira junto com o dia, sem recarregar a página. */
  private readonly relogio = inject(RELOGIO);

  protected readonly formatarData = formatarData;
  protected readonly formatarHoras = formatarHoras;
  protected readonly formatarReais = formatarReais;
  protected readonly idBotaoRemover = idBotaoRemover;
  protected readonly iniciais = iniciais;

  private readonly sessao = inject(Sessao);

  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  /** O GET do detalhe respondeu 404: tentar de novo não adianta, só voltar à lista. */
  protected readonly naoEncontrada = signal(false);
  protected readonly os = signal<DetalheOs | null>(null);
  private readonly elegiveis = signal<PessoaElegivel[]>([]);
  protected readonly elegiveisCarregando = signal(false);
  protected readonly erroElegiveis = signal<string | null>(null);

  protected readonly ocupado = signal(false);
  protected readonly erroSituacao = signal<string | null>(null);
  protected readonly confirmando = signal<Confirmavel | null>(null);
  protected readonly escolhas = signal<Record<string, string>>({});
  protected readonly errosAlocacao = signal<Record<string, string>>({});

  private carga: Subscription | null = null;
  /** Requisições em andamento da OS atual; todas são canceladas ao trocar de OS. */
  private acoes = new Subscription();
  private idAtual = '';

  /** OS em andamento e conta que gerencia: só aí aparecem as ações e a alocação. */
  protected readonly editavel = computed(() => {
    const situacao = this.os()?.situacao;
    return (
      situacao !== undefined && emAndamento(situacao) && this.sessao.pode('os:gerenciar')
    );
  });

  protected readonly cancelada = computed(() => this.os()?.situacao === 'cancelada');

  protected readonly rotuloSituacao = computed(() => {
    const situacao = this.os()?.situacao;
    return situacao ? ROTULOS_SITUACAO[situacao] : '';
  });

  /**
   * Prazo: dias até o fim da vigência (o último termo da conta) e quanto dela já passou hoje.
   * Informação neutra: prazo não gera alerta, em nenhuma cor.
   */
  protected readonly prazo = computed(() => {
    const os = this.os();
    if (!os) return null;
    const hoje = this.relogio.hoje();
    const dias = diasParaOFim(os.vigenciaFim, hoje);
    const decorrido = prazoDecorrido(os.vigenciaInicio, os.vigenciaFim, hoje);
    const comecou = diasParaOFim(os.vigenciaInicio, hoje) <= 0;
    const n = Math.abs(dias);
    const fim = formatarData(os.vigenciaFim);
    let rotulo: string;
    if (dias > 0) rotulo = `para o fim da vigência, em ${fim}`;
    else if (dias === 0) rotulo = `a vigência termina hoje, ${fim}`;
    else rotulo = `desde o fim da vigência, em ${fim}`;
    return {
      valor: inteiro(n),
      unidade: n === 1 ? 'dia' : 'dias',
      rotulo,
      inicio: formatarData(os.vigenciaInicio),
      fim,
      decorrido: `${inteiro(decorrido.dias)} de ${inteiro(decorrido.total)} ${decorrido.total === 1 ? 'dia' : 'dias'}`,
      percentual: `${decorrido.percentual}%`,
      largura: decorrido.largura,
      // A marca "hoje" só cabe nas barras enquanto a vigência está em curso. Hoje já conta como
      // decorrido, então a marca fica no fim do dia de hoje.
      marcaHoje: comecou && dias >= 0 ? decorrido.largura : null,
      // "hoje, 21/12": dia e mês bastam, a vigência inteira está no cabeçalho do bloco.
      rotuloHoje: `hoje, ${formatarData(hoje).slice(0, 5)}`,
      // No começo da vigência o rótulo vai à direita do traço, para não cobrir os nomes.
      rotuloHojeADireita: decorrido.percentual < 25,
    };
  });

  /**
   * Horas da conta: alocadas − consumidas = saldo (pela situação), e o alerta de consumo
   * (RN-22, só OS ativa), que pinta o termo de consumo e ganha texto logo abaixo da conta.
   */
  protected readonly horas = computed(() => {
    const os = this.os();
    if (!os) return null;
    const exibicao = exibicaoDoSaldo(os.situacao, os.saldoHoras, os.horasTotais);
    const devolvida = exibicao.devolvidas !== null;
    const percentual = `${percentualInteiro(os.horasConsumidas, os.horasTotais)}%`;
    const consumidas = formatarHoras(os.horasConsumidas);
    const total = formatarHoras(os.horasTotais);
    const alerta = alertaDeConsumo(os.situacao, os.horasConsumidas, os.horasTotais);
    return {
      /** Primeiro termo da conta: o total de horas da OS, sempre visível. */
      alocadas: formatarHorasSemUnidade(os.horasTotais),
      consumidasValor: formatarHorasSemUnidade(os.horasConsumidas),
      // Cancelada: sem saldo ("—"), mas o total devolvido ao contrato fica escrito.
      saldo: devolvida ? exibicao.saldo : formatarHorasSemUnidade(os.saldoHoras),
      devolvida,
      rotuloSaldo: devolvida ? `sem saldo, ${exibicao.devolvidas} devolvidas ao contrato` : 'de saldo',
      secundario: exibicao.saldoSecundario,
      alerta,
      textoAlerta:
        alerta === 'critico'
          ? `Consumo crítico: ${percentual} das horas já foram usadas.`
          : `Consumo em atenção: ${percentual} das horas já foram usadas.`,
      consumidas,
      total,
      /** "0,00 de 127,25 h": o total da OS fica visível embaixo da barra de consumo. */
      consumidasDoTotal: `${formatarHorasSemUnidade(os.horasConsumidas)} de ${total}`,
      percentual,
      largura: larguraDaParte(os.horasConsumidas, os.horasTotais),
      descricao: devolvida ? `${exibicao.descricao}.` : '',
    };
  });

  /** Resumo do gráfico prazo x consumo para leitor de tela. */
  protected readonly descricaoPrazoConsumo = computed(() => {
    const p = this.prazo();
    const h = this.horas();
    if (!p || !h) return '';
    return [
      `Prazo decorrido: ${p.decorrido}, ${p.percentual}.`,
      `Horas consumidas: ${h.consumidas} de ${h.total}, ${h.percentual}.`,
      h.descricao,
    ]
      .filter(Boolean)
      .join(' ');
  });

  /**
   * Horas por item: o trilho é a parte do item nas horas da OS (o mesmo "% da OS" da legenda);
   * o preenchido, o consumo do item.
   * A legenda diz o peso do item na OS, o consumo e o valor ("94% da OS · 0,00 h consumidas ·
   * R$ 12.000,00"). Na OS cancelada não há saldo: as horas voltaram ao contrato, e o trilho
   * (hachura neutra) e a legenda dizem isso.
   */
  protected readonly horasPorItem = computed(() => {
    const os = this.os();
    if (!os) return [];
    const cancelada = os.situacao === 'cancelada';
    return os.itens.map((item) => ({
      id: item.id,
      perfil: item.perfil,
      horas: formatarHorasSemUnidade(item.horas),
      trilho: larguraDaParte(item.horas, os.horasTotais),
      consumo: cancelada ? null : larguraDaParte(item.horasConsumidas, item.horas),
      legenda: [
        `${pctDescrito(item.horas, os.horasTotais)} da OS`,
        cancelada ? 'devolvidas ao contrato' : `${formatarHoras(item.horasConsumidas)} consumidas`,
        formatarReais(item.valorTotal),
      ],
    }));
  });

  /** Parte desta OS: a ESP primeiro (em reais), depois uma linha por item do contrato (horas). */
  protected readonly partes = computed<LinhaParte[]>(() => {
    const os = this.os();
    if (!os) return [];
    const esp = linhaParte(
      'esp',
      os.esp.numero,
      `${os.esp.cliente} · ${formatarReais(os.esp.valorTotal)}`,
      {
        total: os.esp.valorTotal,
        esta: os.esp.valorDestaOs,
        outras: os.esp.valorOutrasOs,
        livre: os.esp.saldoDisponivel,
      },
      formatarReais,
    );
    const itens = os.itens.map((item) =>
      linhaParte(
        item.id,
        `Contrato ${os.contrato.numero} · ${item.perfil}`,
        `${formatarHoras(item.noContrato.horasTotais)} no contrato`,
        {
          total: item.noContrato.horasTotais,
          esta: item.noContrato.horasDestaOs,
          outras: item.noContrato.horasOutrasOs,
          livre: item.noContrato.horasLivres,
        },
        formatarHoras,
      ),
    );
    return [esp, ...itens];
  });

  protected readonly pergunta = computed(() => {
    const os = this.os();
    const numero = os?.numero ?? '';
    switch (this.confirmando()) {
      case 'cancelar':
        return `Cancelar a OS ${numero}? As horas voltam para o contrato ${os?.contrato.numero ?? ''} e o valor volta para a ${os?.esp.numero ?? 'ESP'}. Depois de cancelada, ela não pode mais ser editada nem reativada.`;
      case 'concluir':
        return `Concluir a OS ${numero}? Depois de concluída, ela não pode mais ser editada nem receber pessoas. O valor continua reservado na ESP.`;
      default:
        return '';
    }
  });

  constructor() {
    this.rota.paramMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((params) => {
      this.carregarInicial(params.get('id') ?? '');
    });
  }

  private carregarInicial(id: string): void {
    this.carga?.unsubscribe();
    this.acoes.unsubscribe();
    this.acoes = new Subscription();
    this.ocupado.set(false);
    this.idAtual = id;
    this.os.set(null);
    this.elegiveis.set([]);
    this.elegiveisCarregando.set(false);
    this.erroElegiveis.set(null);
    this.confirmando.set(null);
    this.erroSituacao.set(null);
    this.escolhas.set({});
    this.errosAlocacao.set({});
    this.carregando.set(true);
    this.erro.set(null);
    this.naoEncontrada.set(false);
    this.carga = this.api.detalhar(id).subscribe({
      next: (os) => {
        this.os.set(os);
        this.carregando.set(false);
        if (this.editavel()) {
          this.elegiveisCarregando.set(true);
          this.carga = this.api.pessoasElegiveis(id).subscribe({
            next: (pessoas) => {
              this.elegiveis.set(pessoas);
              this.elegiveisCarregando.set(false);
            },
            error: (e: unknown) => {
              this.erroElegiveis.set(mensagemDeErro(e));
              this.elegiveisCarregando.set(false);
            },
          });
        }
      },
      error: (e: unknown) => {
        this.erro.set(mensagemDeErro(e));
        this.naoEncontrada.set(e instanceof HttpErrorResponse && e.status === 404);
        this.carregando.set(false);
      },
    });
  }

  protected tentarDeNovo(): void {
    this.carregarInicial(this.idAtual);
  }

  /** Relê o detalhe do servidor, sem trocar a tela por esqueleto. */
  private recarregar(aoTerminar?: () => void): void {
    const id = this.idAtual;
    this.acoes.add(
      this.api.detalhar(id).subscribe({
        next: (os) => {
          if (id !== this.idAtual) return;
          this.os.set(os);
          this.ocupado.set(false);
          this.erroSituacao.set(null);
          this.errosAlocacao.set({});
          aoTerminar?.();
        },
        error: (e: unknown) => {
          if (id !== this.idAtual) return;
          this.ocupado.set(false);
          this.erroSituacao.set(mensagemDeErro(e));
        },
      }),
    );
  }

  protected elegiveisDoItem(itemId: string): PessoaElegivel[] {
    const item = this.os()?.itens.find((i) => i.id === itemId);
    const ja = new Set(item?.alocados.map((a) => a.pessoaId));
    return this.elegiveis().filter((p) => !ja.has(p.id));
  }

  protected mudarSituacao(situacao: SituacaoOs): void {
    if (this.ocupado()) return;
    const id = this.idAtual;
    this.erroSituacao.set(null);
    this.ocupado.set(true);
    const confirmado = this.confirmando();
    this.acoes.add(
      this.api.mudarSituacao(id, situacao).subscribe({
        next: () => {
          if (id !== this.idAtual) return;
          this.confirmando.set(null);
          this.recarregar(() => {
            // Decide depois de renderizar: o botão de origem pode ter sumido (OS final).
            this.focarDepois(confirmado ? [`#${IDS_BOTOES[confirmado]}`, 'h1'] : ['h1']);
          });
        },
        error: (e: unknown) => {
          if (id !== this.idAtual) return;
          this.ocupado.set(false);
          this.erroSituacao.set(mensagemDeErro(e));
        },
      }),
    );
  }

  protected pedirConfirmacao(qual: Confirmavel): void {
    this.erroSituacao.set(null);
    this.confirmando.set(qual);
    this.focarDepois(['.confirmacao']);
  }

  protected voltarDaConfirmacao(): void {
    const qual = this.confirmando();
    this.confirmando.set(null);
    if (qual) this.focarDepois([`#${IDS_BOTOES[qual]}`]);
  }

  protected escolher(itemId: string, pessoaId: string): void {
    this.escolhas.update((e) => ({ ...e, [itemId]: pessoaId }));
  }

  protected alocar(itemId: string): void {
    const pessoaId = this.escolhas()[itemId];
    if (!pessoaId || this.ocupado()) return;
    const id = this.idAtual;
    this.errosAlocacao.update((e) => ({ ...e, [itemId]: '' }));
    this.ocupado.set(true);
    this.acoes.add(
      this.api.alocar(id, itemId, pessoaId).subscribe({
        next: () => {
          if (id !== this.idAtual) return;
          this.escolhas.update((e) => ({ ...e, [itemId]: '' }));
          this.recarregar(() => this.focarDepois([`#pessoa-${itemId}`, 'h1']));
        },
        error: (e: unknown) => {
          if (id !== this.idAtual) return;
          this.ocupado.set(false);
          this.errosAlocacao.update((erros) => ({ ...erros, [itemId]: mensagemDeErro(e) }));
        },
      }),
    );
  }

  protected remover(itemId: string, pessoaId: string): void {
    if (this.ocupado()) return;
    const id = this.idAtual;
    // O alvo do foco é decidido antes: a próxima pessoa da célula, se houver.
    const alocados = this.os()?.itens.find((i) => i.id === itemId)?.alocados ?? [];
    const posicao = alocados.findIndex((a) => a.pessoaId === pessoaId);
    const proxima = posicao >= 0 ? alocados[posicao + 1] : undefined;
    this.errosAlocacao.update((e) => ({ ...e, [itemId]: '' }));
    this.ocupado.set(true);
    this.acoes.add(
      this.api.desalocar(id, itemId, pessoaId).subscribe({
        next: () => {
          if (id !== this.idAtual) return;
          this.recarregar(() =>
            this.focarDepois([
              ...(proxima ? [`#${idBotaoRemover(itemId, proxima.pessoaId)}`] : []),
              `#pessoa-${itemId}`,
              'h1',
            ]),
          );
        },
        error: (e: unknown) => {
          if (id !== this.idAtual) return;
          this.ocupado.set(false);
          this.errosAlocacao.update((erros) => ({ ...erros, [itemId]: mensagemDeErro(e) }));
        },
      }),
    );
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
