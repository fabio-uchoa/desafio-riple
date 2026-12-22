import { Component, ElementRef, computed, inject, signal, viewChildren } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { mensagemDeErro } from '../../erro-api';
import { formatarData, formatarHoras, formatarReais } from '../../formatacao';
import { Icone } from '../../icone';
import { OrdensServicoApi, ResumoOs, SituacaoOs } from '../ordens-servico.api';
import {
  AlertaConsumo,
  ExibicaoSaldo,
  ROTULOS_SITUACAO,
  alertaDeConsumo,
  exibicaoDoSaldo,
  percentualConsumo,
} from '../situacao-os';

// ---------------------------------------------------------------------------------------------
// Contas de horas sem ponto flutuante: as strings decimais da API viram micro-horas inteiras.
// ---------------------------------------------------------------------------------------------

/** "127.250000" em micro-horas (BigInt). Casas além da sexta são descartadas; texto inválido vale 0. */
function paraMicro(decimal: string): bigint {
  const m = /^(-?)(\d*)(?:\.(\d*))?$/.exec(decimal.trim());
  if (!m || (m[2] === '' && !m[3])) return 0n;
  const [, sinal, inteiro, frac = ''] = m;
  const valor = BigInt((inteiro || '0') + (frac + '000000').slice(0, 6));
  return sinal === '-' ? -valor : valor;
}

/** Micro-horas de volta para a string decimal com seis casas, no formato da API. */
function deMicro(micro: bigint): string {
  const negativo = micro < 0n;
  const texto = (negativo ? -micro : micro).toString().padStart(7, '0');
  return `${negativo ? '-' : ''}${texto.slice(0, -6)}.${texto.slice(-6)}`;
}

/** Soma exata de horas em string decimal ("120.000000" + "7.250000" = "127.250000"). */
export function somarHoras(valores: readonly string[]): string {
  return deMicro(valores.reduce((soma, valor) => soma + paraMicro(valor), 0n));
}

/**
 * Percentual consumido, truncado no inteiro e calculado em micro-horas: "84%" nunca aparece
 * ao lado de um alerta crítico (85%), e 29/100 não vira 28 por erro de ponto flutuante.
 */
export function percentualInteiro(consumidas: string, totais: string): number {
  const total = paraMicro(totais);
  const consumo = paraMicro(consumidas);
  if (total <= 0n || consumo <= 0n) return 0;
  return Number((consumo * 100n) / total);
}

/** Largura em % com no máximo quatro casas (só desenha; o número exibido vem do texto). */
function porcento(razao: number): string {
  const limitada = Math.min(Math.max(razao, 0), 1);
  return `${Number((limitada * 100).toFixed(4))}%`;
}

/** Só a parte numérica de formatarHoras ("747,25 h" vira "747,25"), para o número grande. */
function semUnidade(horas: string): string {
  return formatarHoras(horas).replace(/ h$/, '');
}

// ---------------------------------------------------------------------------------------------
// Escala do gráfico "Horas por OS": marcas redondas (1, 2 ou 5 vezes uma potência de 10).
// ---------------------------------------------------------------------------------------------

export interface MarcaEscala {
  valor: number;
  /** Posição da marca na escala, em %. */
  posicao: string;
  rotulo: string;
}

export interface EscalaHoras {
  fim: number;
  marcas: MarcaEscala[];
}

const NUMERO_EIXO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

/**
 * Escala de 0 até a marca redonda logo acima de `maximo`, com 2 a 5 intervalos. Entre os passos
 * possíveis, fica o que fecha a escala mais perto do maior total (a barra maior quase cheia).
 */
export function escalaDeHoras(maximo: number): EscalaHoras {
  let passo = 25;
  let intervalos = 4;
  if (maximo > 0) {
    let melhorFim = Number.POSITIVE_INFINITY;
    for (let expoente = -2; expoente <= 9; expoente++) {
      for (const base of [1, 2, 5]) {
        const candidato = base * 10 ** expoente;
        const n = Math.ceil(maximo / candidato - 1e-9);
        if (n >= 2 && n <= 5 && n * candidato < melhorFim) {
          melhorFim = n * candidato;
          passo = candidato;
          intervalos = n;
        }
      }
    }
  }
  const marcas = Array.from({ length: intervalos + 1 }, (_, i) => {
    const valor = Number((i * passo).toFixed(6));
    return { valor, posicao: porcento(i / intervalos), rotulo: `${NUMERO_EIXO.format(valor)} h` };
  });
  return { fim: Number((intervalos * passo).toFixed(6)), marcas };
}

// ---------------------------------------------------------------------------------------------
// Componente
// ---------------------------------------------------------------------------------------------

type FiltroSituacao = SituacaoOs | 'todas';

const SITUACOES: readonly SituacaoOs[] = ['ativa', 'suspensa', 'concluida', 'cancelada'];

const PLURAL_SITUACAO: Record<SituacaoOs, string> = {
  ativa: 'Ativas',
  suspensa: 'Suspensas',
  concluida: 'Concluídas',
  cancelada: 'Canceladas',
};

const TEXTO_ALERTA: Record<AlertaConsumo, string> = {
  atencao: 'consumo em atenção',
  critico: 'consumo crítico',
};

/** Ativa ou suspensa: a OS ainda reserva horas e pode receber trabalho. */
function emAndamento(os: ResumoOs): boolean {
  return os.situacao === 'ativa' || os.situacao === 'suspensa';
}

/** RN-22 só vale para OS em andamento; concluída e cancelada não alertam. */
function alertaDa(os: ResumoOs): AlertaConsumo | null {
  return emAndamento(os) ? alertaDeConsumo(os.horasConsumidas, os.horasTotais) : null;
}

/** "Restam 4,00 h" (ou "Excedeu 2,00 h", se o consumo passou das horas totais). */
function textoDoSaldo(saldoHoras: string): string {
  const saldo = paraMicro(saldoHoras);
  return saldo < 0n
    ? `Excedeu ${formatarHoras(deMicro(-saldo))}`
    : `Restam ${formatarHoras(saldoHoras)}`;
}

interface LinhaOs {
  os: ResumoOs;
  rotuloSituacao: string;
  exibicao: ExibicaoSaldo;
  vigencia: string;
  horasTotais: string;
  consumidas: string;
  valor: string;
  /** Percentual e largura da barra fina; null na cancelada (a coluna mostra "—"). */
  consumo: { percentual: string; largura: string } | null;
  alerta: AlertaConsumo | null;
  textoAlerta: string | null;
}

interface BarraOs {
  os: ResumoOs;
  /** Comprimento da barra (horas totais) na escala comum, em %. */
  larguraTotal: string;
  /** Parte consumida, em % da própria barra. */
  larguraConsumo: string;
  percentual: string;
  suspensa: boolean;
  alerta: AlertaConsumo | null;
  aviso: string | null;
}

@Component({
  selector: 'app-lista-os',
  imports: [RouterLink, Icone],
  styleUrl: './lista-os.scss',
  templateUrl: './lista-os.html',
})
export class ListaOs {
  private readonly api = inject(OrdensServicoApi);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  private readonly ordens = signal<ResumoOs[]>([]);

  /** Botões das abas; o primeiro é "Todas". */
  private readonly botoesAbas = viewChildren<ElementRef<HTMLButtonElement>>('aba');

  /** Os filtros moram na query string (?situacao=ativa&projeto=PRJ-001). */
  private readonly parametros = toSignal(this.rota.queryParamMap, { requireSync: true });

  protected readonly linhas = computed<LinhaOs[]>(() =>
    this.ordens().map((os) => {
      const alerta = alertaDa(os);
      const cancelada = os.situacao === 'cancelada';
      return {
        os,
        rotuloSituacao: ROTULOS_SITUACAO[os.situacao],
        exibicao: exibicaoDoSaldo(os.situacao, os.saldoHoras, os.horasTotais),
        vigencia: `${formatarData(os.vigenciaInicio)} a ${formatarData(os.vigenciaFim)}`,
        horasTotais: formatarHoras(os.horasTotais),
        consumidas: formatarHoras(os.horasConsumidas),
        valor: formatarReais(os.valorTotal),
        consumo: cancelada
          ? null
          : {
              percentual: `${percentualInteiro(os.horasConsumidas, os.horasTotais)}%`,
              largura: porcento(percentualConsumo(os.horasConsumidas, os.horasTotais) / 100),
            },
        alerta,
        textoAlerta: alerta ? TEXTO_ALERTA[alerta] : null,
      };
    }),
  );

  // ---- Resumo tipográfico: OS ativas e suspensas ----

  private readonly andamento = computed(() => this.ordens().filter(emAndamento));

  protected readonly resumo = computed(() => {
    const ordens = this.andamento();
    return {
      quantidade: ordens.length,
      reservadas: semUnidade(somarHoras(ordens.map((os) => os.horasTotais))),
      consumidas: semUnidade(somarHoras(ordens.map((os) => os.horasConsumidas))),
      saldo: semUnidade(somarHoras(ordens.map((os) => os.saldoHoras))),
    };
  });

  // ---- Horas por OS ----

  protected readonly grafico = computed(() => {
    const ordens = this.andamento();
    if (ordens.length === 0) return null;
    const escala = escalaDeHoras(Math.max(...ordens.map((os) => Number(os.horasTotais))));
    const barras: BarraOs[] = ordens.map((os) => {
      const alerta = alertaDa(os);
      return {
        os,
        larguraTotal: porcento(Number(os.horasTotais) / escala.fim),
        larguraConsumo: porcento(percentualConsumo(os.horasConsumidas, os.horasTotais) / 100),
        percentual: `${percentualInteiro(os.horasConsumidas, os.horasTotais)}%`,
        suspensa: os.situacao === 'suspensa',
        alerta,
        aviso: alerta ? textoDoSaldo(os.saldoHoras) : null,
      };
    });
    const fim = escala.marcas[escala.marcas.length - 1].rotulo;
    const frases = barras.map((b) => {
      const quem = b.suspensa ? `${b.os.numero}, suspensa` : b.os.numero;
      const conta = `${formatarHoras(b.os.horasConsumidas)} de ${formatarHoras(b.os.horasTotais)} consumidas, ${b.percentual}`;
      const alerta =
        b.alerta && b.aviso ? `, ${TEXTO_ALERTA[b.alerta]}, ${b.aviso.toLowerCase()}` : '';
      return `${quem}: ${conta}${alerta}.`;
    });
    return {
      escala,
      barras,
      descricao: [`Horas por OS ativas e suspensas, escala de 0 a ${fim}.`, ...frases].join(' '),
    };
  });

  // ---- Por situação ----

  protected readonly porSituacao = computed(() =>
    SITUACOES.map((situacao) => {
      const numeros = this.ordens()
        .filter((os) => os.situacao === situacao)
        .map((os) => os.numero);
      return {
        situacao,
        quantidade: numeros.length,
        nome: numeros.length === 1 ? ROTULOS_SITUACAO[situacao] : PLURAL_SITUACAO[situacao],
        numeros: numeros.join(', '),
      };
    }),
  );

  /** Um quadradinho por OS, agrupado na ordem das situações. */
  protected readonly unidades = computed(() =>
    SITUACOES.flatMap((situacao) => this.ordens().filter((os) => os.situacao === situacao)),
  );

  protected readonly descricaoSituacoes = computed(() => {
    const partes = this.porSituacao()
      .filter((g) => g.quantidade > 0)
      .map((g) => `${g.quantidade} ${g.nome.toLowerCase()}`);
    return `${this.ordens().length} OS: ${partes.join(', ')}`;
  });

  // ---- Filtros da tabela ----

  /** Projetos presentes nos dados, por código. */
  protected readonly projetos = computed(() => {
    const porCodigo = new Map(this.ordens().map((os) => [os.projeto.codigo, os.projeto]));
    return [...porCodigo.values()].sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR'));
  });

  protected readonly filtroSituacao = computed<FiltroSituacao>(() => {
    const valor = this.parametros().get('situacao');
    return SITUACOES.find((s) => s === valor) ?? 'todas';
  });

  protected readonly filtroProjeto = computed(() => {
    const valor = this.parametros().get('projeto') ?? '';
    return this.projetos().some((p) => p.codigo === valor) ? valor : '';
  });

  private readonly doProjeto = computed(() => {
    const projeto = this.filtroProjeto();
    return projeto ? this.ordens().filter((os) => os.projeto.codigo === projeto) : this.ordens();
  });

  /** Abas com a contagem dentro do projeto escolhido. */
  protected readonly abas = computed(() => {
    const ordens = this.doProjeto();
    return [
      { valor: 'todas' as FiltroSituacao, rotulo: 'Todas', contagem: ordens.length },
      ...SITUACOES.map((situacao) => ({
        valor: situacao as FiltroSituacao,
        rotulo: PLURAL_SITUACAO[situacao],
        contagem: ordens.filter((os) => os.situacao === situacao).length,
      })),
    ];
  });

  protected readonly linhasVisiveis = computed(() => {
    const situacao = this.filtroSituacao();
    const projeto = this.filtroProjeto();
    return this.linhas().filter(
      (l) =>
        (situacao === 'todas' || l.os.situacao === situacao) &&
        (!projeto || l.os.projeto.codigo === projeto),
    );
  });

  protected readonly fraseSemResultado = computed(() => {
    const situacao = this.filtroSituacao();
    const projeto = this.filtroProjeto();
    const quais =
      situacao === 'todas'
        ? 'Nenhuma OS'
        : `Nenhuma OS ${ROTULOS_SITUACAO[situacao].toLowerCase()}`;
    return projeto ? `${quais} no projeto ${projeto}.` : `${quais}.`;
  });

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    this.api.listar().subscribe({
      next: (ordens) => {
        this.ordens.set(ordens);
        this.carregando.set(false);
      },
      error: (e: unknown) => {
        this.erro.set(mensagemDeErro(e));
        this.carregando.set(false);
      },
    });
  }

  protected filtrarSituacao(situacao: FiltroSituacao): void {
    this.navegar({ situacao: situacao === 'todas' ? null : situacao });
  }

  protected filtrarProjeto(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.navegar({ projeto: valor || null });
  }

  protected limparFiltros(): void {
    this.navegar({ situacao: null, projeto: null });
    // O botão "Limpar filtros" some com a tabela de volta; o foco vai para a aba "Todas".
    this.botoesAbas()[0]?.nativeElement.focus();
  }

  private navegar(parametros: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.rota,
      queryParams: parametros,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
