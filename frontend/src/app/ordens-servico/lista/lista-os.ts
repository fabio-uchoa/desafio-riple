import {
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Sessao } from '../../acesso/sessao';
import { mensagemDeErro } from '../../erro-api';
import { formatarData, formatarHorasCurtas, formatarReais, somarHoras } from '../../formatacao';
import { Icone } from '../../icone';
import { OrdensServicoApi, ResumoOs, SituacaoOs } from '../ordens-servico.api';
import {
  AlertaConsumo,
  ExibicaoSaldo,
  RELOGIO,
  ROTULOS_SITUACAO,
  alertaDeConsumo,
  emAndamento,
  exibicaoDoSaldo,
  larguraDaParte,
  percentualInteiro,
  prazoDecorrido,
} from '../situacao-os';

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

/** OS por página. A API devolve a lista inteira; a divisão é só da tela (DN-29). */
const POR_PAGINA = 20;

interface LinhaOs {
  os: ResumoOs;
  rotuloSituacao: string;
  exibicao: ExibicaoSaldo;
  cancelada: boolean;
  /** "01/02 a 31/12/2026", ou com os dois anos se forem diferentes. */
  vigencia: string;
  /** "97% do prazo". Só informa: o Riple não alerta por prazo. */
  prazo: string;
  /** "300 de 400 h". */
  horas: string;
  saldo: string;
  valor: string;
  /** Largura da barra e "75% · Atenção"; null na cancelada, que não mede consumo. */
  uso: { largura: string; texto: string } | null;
  alerta: AlertaConsumo | null;
}

/** O ano do início só aparece se for diferente do ano do fim. */
function vigenciaCurta(inicio: string, fim: string): string {
  const de = formatarData(inicio);
  const ate = formatarData(fim);
  return `${de.slice(6) === ate.slice(6) ? de.slice(0, 5) : de} a ${ate}`;
}

/** Sem barra, a busca olha só o número antes do ano: "2" não acha toda OS de 2026. */
function numeroContem(numero: string, busca: string): boolean {
  return (busca.includes('/') ? numero : numero.split('/')[0]).includes(busca);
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

  /** Criar OS é só para quem gerencia. */
  private readonly sessao = inject(Sessao);
  protected readonly gerencia = computed(() => this.sessao.pode('os:gerenciar'));

  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  private readonly ordens = signal<ResumoOs[]>([]);

  /** Botões das abas; o primeiro é "Todas". */
  private readonly botoesAbas = viewChildren<ElementRef<HTMLButtonElement>>('aba');

  /** Título (oculto) da lista: recebe o foco ao trocar de página. */
  private readonly titulo = viewChild<ElementRef<HTMLElement>>('titulo');

  /** Filtros e página moram na query string (?situacao=ativa&projeto=PRJ-001&numero=2&pagina=2). */
  private readonly parametros = toSignal(this.rota.queryParamMap, { requireSync: true });

  protected readonly linhas = computed<LinhaOs[]>(() => {
    const hoje = this.relogio.hoje();
    return this.ordens().map((os) => {
      const alerta = alertaDeConsumo(os.situacao, os.horasConsumidas, os.horasTotais);
      const cancelada = os.situacao === 'cancelada';
      const percentual = `${percentualInteiro(os.horasConsumidas, os.horasTotais)}%`;
      const prazo = prazoDecorrido(os.vigenciaInicio, os.vigenciaFim, hoje);
      return {
        os,
        rotuloSituacao: ROTULOS_SITUACAO[os.situacao],
        exibicao: exibicaoDoSaldo(os.situacao, os.saldoHoras, os.horasTotais),
        cancelada,
        vigencia: vigenciaCurta(os.vigenciaInicio, os.vigenciaFim),
        prazo: `${prazo.percentual}% do prazo`,
        horas: `${formatarHorasCurtas(os.horasConsumidas)} de ${formatarHorasCurtas(os.horasTotais)}\u00a0h`,
        saldo: cancelada ? '—' : `${formatarHorasCurtas(os.saldoHoras)}\u00a0h`,
        valor: formatarReais(os.valorTotal),
        uso: cancelada
          ? null
          : {
              largura: larguraDaParte(os.horasConsumidas, os.horasTotais),
              texto: alerta ? `${percentual} · ${ROTULO_ALERTA[alerta]}` : percentual,
            },
        alerta,
      };
    });
  });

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
      alocadas: formatarHorasCurtas(somarHoras(ordens.map((os) => os.horasTotais))),
      consumidas: formatarHorasCurtas(somarHoras(ordens.map((os) => os.horasConsumidas))),
      saldo: formatarHorasCurtas(somarHoras(ordens.map((os) => os.saldoHoras))),
    };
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

  protected readonly busca = computed(() => (this.parametros().get('numero') ?? '').trim());

  /** Linhas do projeto e do número buscado, antes da situação: é o que as abas contam. */
  private readonly linhasDaBusca = computed(() => {
    const projeto = this.filtroProjeto();
    const busca = this.busca();
    return this.linhas().filter(
      ({ os }) =>
        (!projeto || os.projeto.codigo === projeto) && (!busca || numeroContem(os.numero, busca)),
    );
  });

  protected readonly abas = computed(() => {
    const linhas = this.linhasDaBusca();
    return [
      { valor: 'todas' as FiltroSituacao, rotulo: 'Todas', contagem: linhas.length },
      ...SITUACOES.map((situacao) => ({
        valor: situacao as FiltroSituacao,
        rotulo: PLURAL_SITUACAO[situacao],
        contagem: linhas.filter((l) => l.os.situacao === situacao).length,
      })),
    ];
  });

  private readonly linhasFiltradas = computed(() => {
    const situacao = this.filtroSituacao();
    return this.linhasDaBusca().filter((l) => situacao === 'todas' || l.os.situacao === situacao);
  });

  protected readonly paginas = computed(() => {
    const total = Math.max(Math.ceil(this.linhasFiltradas().length / POR_PAGINA), 1);
    return Array.from({ length: total }, (_, i) => i + 1);
  });

  /** Página do endereço, trazida para a faixa que existe; valor inválido vale 1. */
  protected readonly pagina = computed(() => {
    const valor = this.parametros().get('pagina') ?? '';
    const pedida = /^\d+$/.test(valor) ? Number(valor) : 1;
    return Math.min(Math.max(pedida, 1), this.paginas().length);
  });

  protected readonly linhasVisiveis = computed(() => {
    const inicio = (this.pagina() - 1) * POR_PAGINA;
    return this.linhasFiltradas().slice(inicio, inicio + POR_PAGINA);
  });

  /** "21 a 40 de 45 OS". */
  protected readonly contagem = computed(() => {
    const total = this.linhasFiltradas().length;
    if (total === 0) return 'Nenhuma OS na lista';
    const inicio = (this.pagina() - 1) * POR_PAGINA;
    return `${inicio + 1} a ${inicio + this.linhasVisiveis().length} de ${total} OS`;
  });

  protected readonly fraseSemResultado = computed(() => {
    const situacao = this.filtroSituacao();
    const projeto = this.filtroProjeto();
    const busca = this.busca();
    return [
      situacao === 'todas'
        ? 'Nenhuma OS'
        : `Nenhuma OS ${ROTULOS_SITUACAO[situacao].toLowerCase()}`,
      busca && ` com o número "${busca}"`,
      projeto && ` no projeto ${projeto}`,
      '.',
    ].join('');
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
    this.filtrar({ situacao: situacao === 'todas' ? null : situacao });
  }

  protected filtrarProjeto(evento: Event): void {
    this.filtrar({ projeto: (evento.target as HTMLSelectElement).value || null });
  }

  protected buscarNumero(evento: Event): void {
    this.filtrar({ numero: (evento.target as HTMLInputElement).value.trim() || null });
  }

  protected limparFiltros(): void {
    this.filtrar({ situacao: null, projeto: null, numero: null });
    // O botão "Limpar filtros" some com a tabela de volta; o foco vai para a aba "Todas".
    this.botoesAbas()[0]?.nativeElement.focus();
  }

  protected irParaPagina(pagina: number): void {
    this.navegar({ pagina: pagina === 1 ? null : String(pagina) });
    // Volta ao começo da lista; o botão usado pode ficar desabilitado e perderia o foco.
    this.titulo()?.nativeElement.focus();
  }

  /** Mudar um filtro volta para a primeira página. */
  private filtrar(parametros: Record<string, string | null>): void {
    this.navegar({ ...parametros, pagina: null });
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
