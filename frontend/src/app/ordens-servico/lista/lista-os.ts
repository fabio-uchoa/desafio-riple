import { Component, ElementRef, computed, inject, signal, viewChildren } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Sessao } from '../../acesso/sessao';
import { mensagemDeErro } from '../../erro-api';
import {
  deMicro,
  formatarData,
  formatarHoras,
  formatarHorasSemUnidade,
  formatarReais,
  paraMicro,
  somarHoras,
} from '../../formatacao';
import { Icone } from '../../icone';
import { OrdensServicoApi, ResumoOs, SituacaoOs } from '../ordens-servico.api';
import {
  AlertaConsumo,
  ExibicaoSaldo,
  PrazoDecorrido,
  RELOGIO,
  ROTULOS_SITUACAO,
  alertaDeConsumo,
  emAndamento,
  exibicaoDoSaldo,
  largura,
  larguraDaParte,
  percentualInteiro,
  prazoDecorrido,
} from '../situacao-os';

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
    return {
      valor,
      posicao: largura((i / intervalos) * 100),
      rotulo: `${NUMERO_EIXO.format(valor)} h`,
    };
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

/** Palavra visível do alerta: atenção e crítico não se distinguem só pela cor. */
const ROTULO_ALERTA: Record<AlertaConsumo, string> = {
  atencao: 'Atenção',
  critico: 'Crítico',
};

const TEXTO_ALERTA: Record<AlertaConsumo, string> = {
  atencao: 'consumo em atenção',
  critico: 'consumo crítico',
};

/** "restam 4,00 h" (ou "excedeu 2,00 h", se o consumo passou das horas totais). */
function textoDoSaldo(saldoHoras: string): string {
  const saldo = paraMicro(saldoHoras);
  return saldo < 0n
    ? `excedeu ${formatarHoras(deMicro(-saldo))}`
    : `restam ${formatarHoras(saldoHoras)}`;
}

interface LinhaOs {
  os: ResumoOs;
  rotuloSituacao: string;
  exibicao: ExibicaoSaldo;
  cancelada: boolean;
  /** Vigência em duas linhas: o início e, embaixo, "a" mais o fim. */
  inicio: string;
  fim: string;
  horasTotais: string;
  consumidas: string;
  valor: string;
  /** Percentual e largura da barra fina; null na cancelada (a coluna mostra "—"). */
  consumo: { percentual: string; largura: string } | null;
  alerta: AlertaConsumo | null;
  /** "Crítico" ou "Atenção", escrito ao lado do consumo. */
  rotuloAlerta: string | null;
}

interface BarraOs {
  os: ResumoOs;
  /**
   * Comprimento da barra (horas totais) na escala comum, como fração de 0 a 1. A escala é a
   * coluna do gráfico menos a reserva da anotação à direita; o CSS faz a conta.
   */
  comprimento: string;
  /** Parte consumida, em % da própria barra. */
  larguraConsumo: string;
  percentual: string;
  /** Prazo decorrido da vigência: o traço grafite mede em % da própria barra. Não alerta. */
  prazo: PrazoDecorrido;
  suspensa: boolean;
  alerta: AlertaConsumo | null;
  /** "Crítico: restam 20,00 h" ou "Atenção: restam 85,00 h". */
  aviso: string | null;
}

/** Fração de 0 a 1, com até quatro casas, para o comprimento das barras. Só desenha. */
function fracao(parte: number, total: number): string {
  const f = total > 0 && Number.isFinite(parte) ? Math.min(Math.max(parte / total, 0), 1) : 0;
  return String(Number(f.toFixed(4)));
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
  /** Data de hoje, lida a cada uso: o prazo decorrido vira junto com o dia. */
  private readonly relogio = inject(RELOGIO);

  /** Criar OS é só para quem gerencia; o ATE apenas consulta. */
  private readonly sessao = inject(Sessao);
  protected readonly gerencia = computed(() => this.sessao.pode('os:gerenciar'));

  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  private readonly ordens = signal<ResumoOs[]>([]);

  /** Botões das abas; o primeiro é "Todas". */
  private readonly botoesAbas = viewChildren<ElementRef<HTMLButtonElement>>('aba');

  /** Os filtros moram na query string (?situacao=ativa&projeto=PRJ-001). */
  private readonly parametros = toSignal(this.rota.queryParamMap, { requireSync: true });

  protected readonly linhas = computed<LinhaOs[]>(() =>
    this.ordens().map((os) => {
      const alerta = alertaDeConsumo(os.situacao, os.horasConsumidas, os.horasTotais);
      const cancelada = os.situacao === 'cancelada';
      return {
        os,
        rotuloSituacao: ROTULOS_SITUACAO[os.situacao],
        exibicao: exibicaoDoSaldo(os.situacao, os.saldoHoras, os.horasTotais),
        cancelada,
        inicio: formatarData(os.vigenciaInicio),
        fim: formatarData(os.vigenciaFim),
        horasTotais: formatarHoras(os.horasTotais),
        consumidas: formatarHoras(os.horasConsumidas),
        valor: formatarReais(os.valorTotal),
        consumo: cancelada
          ? null
          : {
              percentual: `${percentualInteiro(os.horasConsumidas, os.horasTotais)}%`,
              largura: larguraDaParte(os.horasConsumidas, os.horasTotais),
            },
        alerta,
        rotuloAlerta: alerta ? ROTULO_ALERTA[alerta] : null,
      };
    }),
  );

  // ---- A conta: só as OS em andamento (ativas e suspensas) ----
  // O servidor considera que toda OS não cancelada reserva horas, inclusive a concluída. O
  // resumo não é esse total: é a conta das OS em andamento, por isso "horas alocadas" (as horas
  // dos itens dessas OS), e não "reservadas".

  private readonly andamento = computed(() =>
    this.ordens().filter((os) => emAndamento(os.situacao)),
  );

  protected readonly resumo = computed(() => {
    const ordens = this.andamento();
    return {
      quantidade: ordens.length,
      alocadas: formatarHorasSemUnidade(somarHoras(ordens.map((os) => os.horasTotais))),
      consumidas: formatarHorasSemUnidade(somarHoras(ordens.map((os) => os.horasConsumidas))),
      saldo: formatarHorasSemUnidade(somarHoras(ordens.map((os) => os.saldoHoras))),
    };
  });

  // ---- Horas por OS ----

  protected readonly grafico = computed(() => {
    const ordens = this.andamento();
    if (ordens.length === 0) return null;
    const hoje = this.relogio.hoje();
    const escala = escalaDeHoras(Math.max(...ordens.map((os) => Number(os.horasTotais))));
    const barras: BarraOs[] = ordens.map((os) => {
      const alerta = alertaDeConsumo(os.situacao, os.horasConsumidas, os.horasTotais);
      return {
        os,
        comprimento: fracao(Number(os.horasTotais), escala.fim),
        larguraConsumo: larguraDaParte(os.horasConsumidas, os.horasTotais),
        percentual: `${percentualInteiro(os.horasConsumidas, os.horasTotais)}%`,
        prazo: prazoDecorrido(os.vigenciaInicio, os.vigenciaFim, hoje),
        suspensa: os.situacao === 'suspensa',
        alerta,
        aviso: alerta ? `${ROTULO_ALERTA[alerta]}: ${textoDoSaldo(os.saldoHoras)}` : null,
      };
    });
    const fim = escala.marcas[escala.marcas.length - 1].rotulo;
    const frases = barras.map((b) => {
      const quem = b.suspensa ? `${b.os.numero}, suspensa` : b.os.numero;
      const conta = `${formatarHoras(b.os.horasConsumidas)} de ${formatarHoras(b.os.horasTotais)} consumidas, ${b.percentual}`;
      const alerta = b.alerta
        ? `, ${TEXTO_ALERTA[b.alerta]}, ${textoDoSaldo(b.os.saldoHoras)}`
        : '';
      return `${quem}: ${conta}${alerta}; prazo decorrido ${b.prazo.percentual}%.`;
    });
    return {
      escala,
      barras,
      /** Meta do cabeçalho: "Ativas e suspensas, de 0 a 400 h". */
      meta: `Ativas e suspensas, de 0 a ${fim}`,
      descricao: [
        `Horas por OS ativas e suspensas, escala de 0 a ${fim}, com o prazo decorrido de cada uma.`,
        ...frases,
      ].join(' '),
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
