import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { ARVORE } from '../apontamentos/alcance.js';
import type { PessoaAgindo } from '../apontamentos/pessoa-agindo.js';
import {
  DOCUMENTOS,
  type SituacaoDosDocumentos,
} from '../documentos/situacao.js';
import { exigirJustificativa } from '../erros/justificativa.js';
import { ErroRegra } from '../ordens-servico/erro-regra.js';
import type { SituacaoOs } from '../ordens-servico/regras.js';
import { csvDoFechamento, type LinhaExportada } from './csv.js';
import type { EntradaReabrir, FiltrosPainel, TotaisVistos } from './dto.js';
import { dia } from './instantes.js';
import {
  exigirPeriodoNaoFechado,
  FECHADO_POR_INTEIRO,
} from './periodo-aberto.js';
import {
  consolidar,
  nomeDoPeriodo,
  type ConsolidadoDoPeriodo,
  type FornecedorDaOs,
} from './regras.js';

export interface Periodo {
  id: string;
  /** "dezembro de 2026" (RN-42). */
  nome: string;
  /** AAAA-MM-DD, inclusivas. */
  inicio: string;
  fim: string;
  terminou: boolean;
  /** Ainda não começou: não fecha. */
  futuro: boolean;
  /** Fechado por inteiro: nenhuma OS dele fecha nem reabre (DN-46). */
  fechado: boolean;
}

export interface OsNoPeriodo {
  os: { id: string; numero: string; situacao: SituacaoOs };
  projetoId: string;
  projeto: string;
  fornecedor: FornecedorDaOs;
  pendentes: number;
  /** Só os aprovados; depois de fechada, os da fotografia. */
  minutos: number;
  valor: string;
  /** `em` é a data em São Paulo, AAAA-MM-DD. */
  fechamento: {
    id: string;
    por: string;
    em: string;
    documentos: SituacaoDosDocumentos;
  } | null;
  /** Só na OS aberta: a última vez que ela foi reaberta neste período. */
  reabertura: { por: string; em: string } | null;
}

export interface PeriodoEscolhido {
  /** Do mais recente ao mais antigo. */
  periodos: Periodo[];
  periodo: Periodo | null;
}

export interface Painel extends PeriodoEscolhido {
  ordens: OsNoPeriodo[];
  /** As mesmas `ordens`, somadas por fornecedor. */
  consolidado: ConsolidadoDoPeriodo;
  /** O que os filtros oferecem: tudo o que há no período, filtrado ou não. */
  opcoes: { os: string[]; projetos: { id: string; nome: string }[] };
}

export interface ItemNoPeriodo {
  itemOsId: string;
  perfil: string;
  valorUnitario: string;
  minutos: number;
  valor: string;
  pessoas: { id: string; nome: string; minutos: number }[];
}

export interface DetalheDaOs {
  itens: ItemNoPeriodo[];
  /** Os fechamentos que foram reabertos, do mais recente ao mais antigo (RN-45). */
  historico: {
    id: string;
    minutos: number;
    valor: string;
    fechadoPor: string;
    /** AAAA-MM-DD, em São Paulo. */
    fechadoEm: string;
    reabertoPor: string;
    reabertoEm: string;
    justificativa: string;
    /** Até onde os documentos deste fechamento chegaram. */
    documentos: SituacaoDosDocumentos;
  }[];
}

/** Que OS alguém enxerga: a condição usa `$1`, que é o `id`, sobre a OS `o` e o contrato `c`. */
export interface Alcance {
  com: string;
  onde: string;
  id: string | null;
}

/** As OS da unidade do gestor e das abaixo dela; as do administrador são todas. */
const doGestor = (g: PessoaAgindo): Alcance => ({
  com: ARVORE,
  onde: 'o.unidade_id IN (SELECT id FROM arvore)',
  id: g.unidadeId,
});

export interface Alvo {
  numero: string;
  situacao: SituacaoOs;
  fim: string;
  dentro: boolean;
  futuro: boolean;
  alcanca: boolean;
  fechamentoId: string | null;
}

export const HOJE = `(now() AT TIME ZONE 'America/Sao_Paulo')::date`;

/** Lançamentos da OS `o` no período `p`; cada período fecha só o seu intervalo (DN-34). */
const NO_PERIODO = `io.os_id = o.id AND a.data BETWEEN p.inicio AND p.fim`;

/**
 * Horas aprovadas e valor de cada item da OS `o` no período `p`. O preço é o gravado na OS, e o
 * valor é arredondado ao centavo por item (DN-36).
 */
const ITENS_APROVADOS = `
       SELECT io.id AS item_os_id, ic.perfil, io.valor_unitario,
              sum(a.minutos)::int AS minutos,
              round(sum(a.minutos) * io.valor_unitario / 60, 2) AS valor
         FROM apontamentos a
         JOIN itens_os io ON io.id = a.item_os_id
         JOIN itens_contrato ic ON ic.id = io.item_contrato_id
        WHERE ${NO_PERIODO} AND a.situacao = 'aprovado'
        GROUP BY io.id, ic.perfil`;

/** A soma dos itens: `t.minutos` e `t.valor`. */
export const TOTAIS = `(SELECT COALESCE(sum(i.minutos), 0)::int AS minutos,
                 COALESCE(sum(i.valor), 0)::numeric(14,2) AS valor
            FROM (${ITENS_APROVADOS}) i)`;

export const PENDENTES = `(SELECT count(*)::int
                FROM apontamentos a
                JOIN itens_os io ON io.id = a.item_os_id
               WHERE ${NO_PERIODO} AND a.situacao = 'pendente')`;

export const VIGENCIA_ALCANCA = `(o.vigencia_inicio <= p.fim AND o.vigencia_fim >= p.inicio)`;

/** Segura a OS até o fim da transação: fechar, reabrir e cada passo dos documentos esperam a vez. */
export const travarOs = (m: EntityManager, osId: string): Promise<unknown> =>
  m.query('SELECT 1 FROM ordens_servico WHERE id = $1 FOR UPDATE', [osId]);

@Injectable()
export class FechamentoService {
  constructor(private readonly ds: DataSource) {}

  /** As OS das unidades do gestor no período, uma a uma e somadas por fornecedor. */
  async painel(
    g: PessoaAgindo,
    periodoId: string | undefined,
    filtros: FiltrosPainel,
  ): Promise<Painel> {
    const escolha = await this.escolherPeriodo(periodoId);
    const todas = escolha.periodo
      ? await this.ordens(doGestor(g), escolha.periodo.id)
      : [];
    const ordens = todas.filter(
      (o) =>
        (!filtros.os || o.os.numero === filtros.os) &&
        (!filtros.projeto || o.projetoId === filtros.projeto),
    );
    const projetos = new Map(todas.map((o) => [o.projetoId, o.projeto]));
    return {
      ...escolha,
      ordens,
      consolidado: consolidar(ordens),
      opcoes: {
        os: todas.map((o) => o.os.numero),
        projetos: [...projetos]
          .map(([id, nome]) => ({ id, nome }))
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      },
    };
  }

  /** Sem escolher, vem o último que terminou, que é o que está para fechar. */
  async escolherPeriodo(periodoId?: string): Promise<PeriodoEscolhido> {
    const linhas: Omit<Periodo, 'nome'>[] = await this.ds.query(
      `SELECT id,
              to_char(inicio, 'YYYY-MM-DD') AS inicio,
              to_char(fim, 'YYYY-MM-DD') AS fim,
              fim < ${HOJE} AS terminou,
              inicio > ${HOJE} AS futuro,
              ${FECHADO_POR_INTEIRO} AS fechado
         FROM periodos p ORDER BY p.fim DESC`,
    );
    const periodos = linhas.map((p) => ({ ...p, nome: nomeDoPeriodo(p.fim) }));
    const periodo = periodoId
      ? periodos.find((p) => p.id === periodoId)
      : (periodos.find((p) => p.terminou) ?? periodos.find((p) => !p.futuro));
    if (!periodo && periodoId) {
      throw new NotFoundException('Período não encontrado.');
    }
    return { periodos, periodo: periodo ?? null };
  }

  /** DN-35: as OS não canceladas cuja vigência toca o período, e as que já fecharam nele. */
  ordens(alcance: Alcance, periodoId: string): Promise<OsNoPeriodo[]> {
    return this.ds.query(
      `${alcance.com}
       SELECT json_build_object('id', o.id, 'numero', o.numero, 'situacao', o.situacao) AS os,
              pr.id AS "projetoId", pr.codigo || ' ' || pr.nome AS projeto,
              json_build_object('id', fo.id, 'razaoSocial', fo.razao_social) AS fornecedor,
              ${PENDENTES} AS pendentes,
              COALESCE(f.minutos, t.minutos) AS minutos,
              COALESCE(f.valor, t.valor)::text AS valor,
              CASE WHEN f.id IS NOT NULL THEN json_build_object(
                'id', f.id, 'por', quem.nome, 'em', ${dia('f.fechado_em')},
                'documentos', ${DOCUMENTOS})
              END AS fechamento,
              CASE WHEN f.id IS NULL THEN (
                SELECT json_build_object('por', pe.nome, 'em', ${dia('r.reaberto_em')})
                  FROM fechamentos r JOIN pessoas pe ON pe.id = r.reaberto_por
                 WHERE r.os_id = o.id AND r.periodo_id = p.id
                 ORDER BY r.reaberto_em DESC LIMIT 1)
              END AS reabertura
         FROM ordens_servico o
         JOIN periodos p ON p.id = $2
         JOIN projetos pr ON pr.id = o.projeto_id
         JOIN contratos c ON c.id = o.contrato_id
         JOIN fornecedores fo ON fo.id = c.fornecedor_id
         LEFT JOIN fechamentos f
                ON f.os_id = o.id AND f.periodo_id = p.id AND f.reaberto_em IS NULL
         LEFT JOIN pessoas quem ON quem.id = f.fechado_por
         CROSS JOIN LATERAL ${TOTAIS} t
        WHERE ${alcance.onde}
          AND (f.id IS NOT NULL OR (o.situacao <> 'cancelada' AND ${VIGENCIA_ALCANCA}))
        ORDER BY split_part(o.numero, '/', 2), split_part(o.numero, '/', 1)::numeric`,
      [alcance.id, periodoId],
    );
  }

  /**
   * As OS fechadas do período, um item por linha, com os números da fotografia: a soma do arquivo
   * é o valor fechado do consolidado (DN-40), com os mesmos filtros.
   */
  async exportar(
    g: PessoaAgindo,
    periodoId: string,
    filtros: FiltrosPainel,
  ): Promise<{ nome: string; csv: string }> {
    const { periodo } = await this.escolherPeriodo(periodoId);
    const alcance = doGestor(g);
    const linhas: LinhaExportada[] = await this.ds.query(
      `${alcance.com}
       SELECT o.numero, pr.codigo || ' ' || pr.nome AS projeto,
              fo.razao_social AS fornecedor, i.perfil,
              i.valor_unitario::text AS "valorUnitario",
              COALESCE(i.minutos, 0) AS minutos,
              COALESCE(i.valor, 0)::numeric(14,2)::text AS valor,
              quem.nome AS "fechadoPor", ${dia('f.fechado_em')} AS "fechadoEm"
         FROM fechamentos f
         JOIN ordens_servico o ON o.id = f.os_id
         JOIN projetos pr ON pr.id = o.projeto_id
         JOIN contratos c ON c.id = o.contrato_id
         JOIN fornecedores fo ON fo.id = c.fornecedor_id
         JOIN pessoas quem ON quem.id = f.fechado_por
         LEFT JOIN fechamentos_itens i ON i.fechamento_id = f.id
        WHERE ${alcance.onde} AND f.periodo_id = $2 AND f.reaberto_em IS NULL
          AND ($3::text IS NULL OR o.numero = $3)
          AND ($4::uuid IS NULL OR pr.id = $4)
        ORDER BY split_part(o.numero, '/', 2), split_part(o.numero, '/', 1)::numeric,
                 i.perfil, i.item_os_id`,
      [alcance.id, periodoId, filtros.os ?? null, filtros.projeto ?? null],
    );
    return {
      nome: `faturamento-${periodo!.fim.slice(0, 7)}.csv`,
      csv: csvDoFechamento(periodo!, linhas),
    };
  }

  /** Horas e valor por item e os fechamentos já reabertos. */
  async detalhe(
    g: PessoaAgindo,
    periodoId: string,
    osId: string,
  ): Promise<DetalheDaOs> {
    const { fechamentoId } = await this.alvo(
      this.ds.manager,
      g,
      periodoId,
      osId,
    );
    const itens = await this.itens(periodoId, osId, fechamentoId);
    const historico: DetalheDaOs['historico'] = await this.ds.query(
      `SELECT f.id, f.minutos, f.valor::text AS valor,
              quem.nome AS "fechadoPor", ${dia('f.fechado_em')} AS "fechadoEm",
              r.nome AS "reabertoPor", ${dia('f.reaberto_em')} AS "reabertoEm",
              f.justificativa_reabertura AS justificativa, ${DOCUMENTOS} AS documentos
         FROM fechamentos f
         JOIN pessoas quem ON quem.id = f.fechado_por
         JOIN pessoas r ON r.id = f.reaberto_por
        WHERE f.os_id = $1 AND f.periodo_id = $2
        ORDER BY f.reaberto_em DESC`,
      [osId, periodoId],
    );
    return { itens, historico };
  }

  /**
   * Horas e valor de cada item da OS no período, com as horas de cada pessoa. Com um fechamento em
   * vigor, os itens são os da fotografia dele.
   */
  itens(
    periodoId: string,
    osId: string,
    fechamentoId: string | null,
  ): Promise<ItemNoPeriodo[]> {
    return this.ds.query(
      `SELECT i.item_os_id AS "itemOsId", i.perfil,
              i.valor_unitario::text AS "valorUnitario",
              i.minutos, i.valor::text AS valor, q.pessoas
         FROM ordens_servico o
         JOIN periodos p ON p.id = $2
         JOIN LATERAL (${
           fechamentoId
             ? 'SELECT * FROM fechamentos_itens WHERE fechamento_id = $3'
             : `${ITENS_APROVADOS} HAVING $3::uuid IS NULL`
         }) i ON true
         CROSS JOIN LATERAL (
           SELECT json_agg(json_build_object('id', x.id, 'nome', x.nome, 'minutos', x.minutos)
                           ORDER BY x.nome, x.id) AS pessoas
             FROM (SELECT pe.id, pe.nome, sum(a.minutos)::int AS minutos
                     FROM apontamentos a
                     JOIN pessoas pe ON pe.id = a.pessoa_id
                    WHERE a.item_os_id = i.item_os_id AND a.situacao = 'aprovado'
                      AND a.data BETWEEN p.inicio AND p.fim
                    GROUP BY pe.id) x
         ) q
        WHERE o.id = $1
        ORDER BY i.perfil, i.item_os_id`,
      [osId, periodoId, fechamentoId],
    );
  }

  /**
   * Fecha a OS no período (RN-43). A trava da OS é a mesma de lançar e editar: enquanto ela está
   * presa, nenhum lançamento entra, sai ou muda de valor. Aprovar e recusar não a usam, mas só
   * agem sobre pendentes, e com um pendente não se fecha.
   */
  fechar(
    g: PessoaAgindo,
    periodoId: string,
    osId: string,
    visto: TotaisVistos,
  ): Promise<{ id: string }> {
    return this.ds.transaction(async (m) => {
      await travarOs(m, osId);
      const alvo = await this.alvo(m, g, periodoId, osId);
      const nome = nomeDoPeriodo(alvo.fim);
      if (alvo.futuro) {
        throw new ErroRegra(
          'FE_PERIODO_FUTURO',
          `O período de ${nome} ainda não começou.`,
        );
      }
      if (alvo.situacao === 'cancelada') {
        throw new ErroRegra(
          'FE_OS_CANCELADA',
          `A OS ${alvo.numero} está cancelada e não tem o que fechar.`,
        );
      }
      if (!alvo.alcanca) {
        throw new ErroRegra(
          'FE_OS_FORA_DO_PERIODO',
          `A vigência da OS ${alvo.numero} não alcança o período de ${nome}.`,
        );
      }
      if (alvo.fechamentoId) {
        throw new ErroRegra(
          'FE_JA_FECHADO',
          `A OS ${alvo.numero} já está fechada no período de ${nome}.`,
        );
      }
      await exigirPeriodoNaoFechado(
        m,
        periodoId,
        'para fechar a OS, o administrador precisa reabrir o período.',
      );
      // Numa consulta só: os pendentes e a soma são do mesmo instante.
      const [t]: { pendentes: number; minutos: number; valor: string }[] =
        await m.query(
          `SELECT ${PENDENTES} AS pendentes, t.minutos, t.valor::text AS valor
             FROM ordens_servico o
             JOIN periodos p ON p.id = $2
             CROSS JOIN LATERAL ${TOTAIS} t
            WHERE o.id = $1`,
          [osId, periodoId],
        );
      if (t.pendentes > 0) {
        const quais =
          t.pendentes === 1
            ? '1 lançamento pendente'
            : `${t.pendentes} lançamentos pendentes`;
        throw new ErroRegra(
          'FE_COM_PENDENTES',
          `Há ${quais} na OS ${alvo.numero} no período de ${nome}: aprove ou recuse antes de fechar.`,
        );
      }
      if (t.minutos !== visto.minutos || t.valor !== visto.valor) {
        throw new ErroRegra(
          'FE_ALTERADO_AGORA',
          `As horas da OS ${alvo.numero} mudaram depois que você abriu a tela. Nada foi fechado: confira os valores novos e feche de novo.`,
        );
      }

      const [{ id }]: { id: string }[] = await m.query(
        `INSERT INTO fechamentos (periodo_id, os_id, fechado_por, minutos, valor)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [periodoId, osId, g.id, t.minutos, t.valor],
      );
      await m.query(
        `INSERT INTO fechamentos_itens
           (fechamento_id, item_os_id, perfil, valor_unitario, minutos, valor)
         SELECT $3, i.item_os_id, i.perfil, i.valor_unitario, i.minutos, i.valor
           FROM ordens_servico o
           JOIN periodos p ON p.id = $2
           CROSS JOIN LATERAL (${ITENS_APROVADOS}) i
          WHERE o.id = $1`,
        [osId, periodoId, id],
      );
      await m.query(
        `UPDATE apontamentos a SET fechamento_id = $3
           FROM itens_os io, ordens_servico o, periodos p
          WHERE io.id = a.item_os_id AND o.id = $1 AND p.id = $2
            AND ${NO_PERIODO} AND a.situacao = 'aprovado'`,
        [osId, periodoId, id],
      );
      return { id };
    });
  }

  /**
   * Reabre o período para a OS (RN-45): os lançamentos se soltam e voltam a poder mudar. O
   * fechamento e a fotografia dele ficam como histórico, com quem reabriu e o motivo (DN-39). Com o
   * período inteiro fechado, é preciso reabri-lo antes (DN-46).
   */
  reabrir(
    g: PessoaAgindo,
    periodoId: string,
    osId: string,
    { fechamentoId, justificativa }: EntradaReabrir,
  ): Promise<{ id: string }> {
    return this.ds.transaction(async (m) => {
      await travarOs(m, osId);
      const alvo = await this.alvo(m, g, periodoId, osId);
      const motivo = exigirJustificativa(
        justificativa,
        'FE_JUSTIFICATIVA_CURTA',
      );
      const nome = nomeDoPeriodo(alvo.fim);
      if (!alvo.fechamentoId) {
        throw new ErroRegra(
          'FE_NAO_FECHADO',
          `A OS ${alvo.numero} não está fechada no período de ${nome}.`,
        );
      }
      // Reaberta e fechada de novo por outro gestor: a tela mostrava outros valores.
      if (alvo.fechamentoId !== fechamentoId) {
        throw new ErroRegra(
          'FE_ALTERADO_AGORA',
          `A OS ${alvo.numero} foi fechada de novo depois que você abriu a tela. Nada foi reaberto: confira os valores novos e tente outra vez.`,
        );
      }
      await exigirPeriodoNaoFechado(
        m,
        periodoId,
        'reabra o período antes de reabrir a OS.',
      );
      await m.query(
        `UPDATE fechamentos
            SET reaberto_por = $2, reaberto_em = clock_timestamp(), justificativa_reabertura = $3
          WHERE id = $1`,
        [fechamentoId, g.id, motivo],
      );
      await m.query(
        'UPDATE apontamentos SET fechamento_id = NULL WHERE fechamento_id = $1',
        [fechamentoId],
      );
      return { id: fechamentoId };
    });
  }

  /** A OS e o período, se a OS está na unidade do gestor ou abaixo dela. Não trava nada. */
  async alvo(
    m: EntityManager,
    g: PessoaAgindo,
    periodoId: string,
    osId: string,
  ): Promise<Alvo> {
    const linhas: Alvo[] = await m.query(
      `${ARVORE}
       SELECT o.numero, o.situacao,
              to_char(p.fim, 'YYYY-MM-DD') AS fim,
              (o.unidade_id IN (SELECT id FROM arvore)) AS dentro,
              p.inicio > ${HOJE} AS futuro,
              ${VIGENCIA_ALCANCA} AS alcanca,
              (SELECT f.id FROM fechamentos f
                WHERE f.os_id = o.id AND f.periodo_id = p.id
                  AND f.reaberto_em IS NULL) AS "fechamentoId"
         FROM ordens_servico o CROSS JOIN periodos p
        WHERE o.id = $2 AND p.id = $3`,
      [g.unidadeId, osId, periodoId],
    );
    if (linhas.length === 0) {
      throw new NotFoundException(
        'Ordem de serviço ou período não encontrado.',
      );
    }
    if (!linhas[0].dentro) {
      throw new ErroRegra(
        'FE_FORA_DA_UNIDADE',
        `A OS ${linhas[0].numero} é de fora da sua unidade.`,
      );
    }
    return linhas[0];
  }
}
