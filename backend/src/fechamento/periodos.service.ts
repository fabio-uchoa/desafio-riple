import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { PessoaAgindo } from '../apontamentos/pessoa-agindo.js';
import { exigirJustificativa } from '../erros/justificativa.js';
import { ErroRegra } from '../ordens-servico/erro-regra.js';
import type { DatasDoPeriodo, EntradaReabrir } from './dto.js';
import {
  HOJE,
  PENDENTES,
  TOTAIS,
  VIGENCIA_ALCANCA,
} from './fechamento.service.js';
import { formatarData } from './formatos.js';
import { dia } from './instantes.js';
import { nomeDoPeriodo } from './regras.js';

export interface PeriodoCadastrado {
  id: string;
  /** "dezembro de 2026" (RN-42). */
  nome: string;
  /** AAAA-MM-DD, inclusivas. */
  inicio: string;
  fim: string;
  terminou: boolean;
  /** O fechamento em vigor do período inteiro; `em` é o dia em São Paulo. */
  fechamento: { id: string; por: string; em: string } | null;
  /** Os fechamentos reabertos, do mais recente ao mais antigo. */
  historico: {
    id: string;
    fechadoPor: string;
    fechadoEm: string;
    reabertoPor: string;
    reabertoEm: string;
    justificativa: string;
  }[];
  /** OS fechadas no período e, delas, quantas ainda não têm o termo assinado. */
  fechadas: number;
  semTermo: number;
  /** Números das OS com horas ou pendentes que ainda não fecharam: impedem fechar o período. */
  aFaturar: string[];
  /** Alguma OS, ou ele inteiro, já fechou: as datas não mudam mais, nem depois de reabrir. */
  usado: boolean;
}

interface Travado {
  inicio: string;
  fim: string;
  terminou: boolean;
  usado: boolean;
  fechamentoId: string | null;
}

/** As OS que o período `p` alcança (DN-35), com o fechamento em vigor `f`. */
const ORDENS_DO_PERIODO = `ordens_servico o
         LEFT JOIN fechamentos f
                ON f.os_id = o.id AND f.periodo_id = p.id AND f.reaberto_em IS NULL
         CROSS JOIN LATERAL ${TOTAIS} t
         CROSS JOIN LATERAL (SELECT ${PENDENTES} AS pendentes) q
        WHERE (f.id IS NOT NULL OR (o.situacao <> 'cancelada' AND ${VIGENCIA_ALCANCA}))`;

const A_FATURAR = `f.id IS NULL AND (t.minutos > 0 OR q.pendentes > 0)`;

const EM_ORDEM = `split_part(o.numero, '/', 2), split_part(o.numero, '/', 1)::numeric`;

const USADO = `(EXISTS (SELECT 1 FROM fechamentos x WHERE x.periodo_id = p.id)
              OR EXISTS (SELECT 1 FROM periodos_fechamentos x WHERE x.periodo_id = p.id))`;

/** Violação da restrição que não deixa um dia cair em dois períodos. */
const SOBREPOSICAO = '23P01';

/**
 * O cadastro dos períodos e o fechamento deles por inteiro (DN-46). Fechar o período é a segunda
 * trava: a primeira é a de cada OS. Com as duas, reabrir uma OS pede antes reabrir o período.
 */
@Injectable()
export class PeriodosService {
  constructor(private readonly ds: DataSource) {}

  /** Do mais recente ao mais antigo. */
  async listar(): Promise<PeriodoCadastrado[]> {
    const linhas: Omit<PeriodoCadastrado, 'nome'>[] = await this.ds.query(
      `SELECT p.id,
              to_char(p.inicio, 'YYYY-MM-DD') AS inicio,
              to_char(p.fim, 'YYYY-MM-DD') AS fim,
              p.fim < ${HOJE} AS terminou,
              (SELECT json_build_object('id', x.id, 'por', quem.nome, 'em', ${dia('x.fechado_em')})
                 FROM periodos_fechamentos x JOIN pessoas quem ON quem.id = x.fechado_por
                WHERE x.periodo_id = p.id AND x.reaberto_em IS NULL) AS fechamento,
              (SELECT COALESCE(json_agg(json_build_object(
                        'id', x.id,
                        'fechadoPor', quem.nome, 'fechadoEm', ${dia('x.fechado_em')},
                        'reabertoPor', r.nome, 'reabertoEm', ${dia('x.reaberto_em')},
                        'justificativa', x.justificativa_reabertura)
                        ORDER BY x.reaberto_em DESC), '[]'::json)
                 FROM periodos_fechamentos x
                 JOIN pessoas quem ON quem.id = x.fechado_por
                 JOIN pessoas r ON r.id = x.reaberto_por
                WHERE x.periodo_id = p.id) AS historico,
              os.fechadas, os."semTermo", os."aFaturar",
              ${USADO} AS usado
         FROM periodos p
         CROSS JOIN LATERAL (
           SELECT count(f.id)::int AS fechadas,
                  count(f.id) FILTER (WHERE NOT EXISTS (
                    SELECT 1 FROM termos_aceite ta
                     WHERE ta.fechamento_id = f.id AND ta.assinado_em IS NOT NULL))::int AS "semTermo",
                  COALESCE(json_agg(o.numero ORDER BY ${EM_ORDEM})
                             FILTER (WHERE ${A_FATURAR}), '[]'::json) AS "aFaturar"
             FROM ${ORDENS_DO_PERIODO}
         ) os
        ORDER BY p.fim DESC`,
    );
    return linhas.map((p) => ({ ...p, nome: nomeDoPeriodo(p.fim) }));
  }

  async criar(datas: DatasDoPeriodo): Promise<{ id: string }> {
    exigirOrdem(datas);
    return this.semSobrepor(datas, null, async () => {
      const [{ id }]: { id: string }[] = await this.ds.query(
        'INSERT INTO periodos (inicio, fim) VALUES ($1, $2) RETURNING id',
        [datas.inicio, datas.fim],
      );
      return { id };
    });
  }

  async editar(id: string, datas: DatasDoPeriodo): Promise<{ id: string }> {
    exigirOrdem(datas);
    return this.semSobrepor(datas, id, () =>
      this.ds.transaction(async (m) => {
        this.exigirSemUso(await this.travar(m, id), 'as datas não mudam mais');
        await m.query(
          'UPDATE periodos SET inicio = $2, fim = $3 WHERE id = $1',
          [id, datas.inicio, datas.fim],
        );
        return { id };
      }),
    );
  }

  /** Só o que nunca foi usado: o histórico dos fechamentos aponta para o período. */
  excluir(id: string): Promise<void> {
    return this.ds.transaction(async (m) => {
      this.exigirSemUso(await this.travar(m, id), 'ele não pode ser excluído');
      await m.query('DELETE FROM periodos WHERE id = $1', [id]);
    });
  }

  /**
   * Fecha o período inteiro. Só depois que ele termina e com tudo o que tem horas já fechado, OS por
   * OS: assim nenhuma hora fica de fora do faturamento sem ninguém ver.
   */
  fechar(g: PessoaAgindo, id: string): Promise<{ id: string }> {
    return this.ds.transaction(async (m) => {
      const p = await this.travar(m, id);
      const nome = nomeDoPeriodo(p.fim);
      if (p.fechamentoId) {
        throw new ErroRegra(
          'PE_JA_FECHADO',
          `O período de ${nome} já está fechado.`,
        );
      }
      if (!p.terminou) {
        throw new ErroRegra(
          'PE_NAO_TERMINOU',
          `O período de ${nome} vai até ${formatarData(p.fim)} e só fecha depois desse dia.`,
        );
      }
      const faltam: { numero: string }[] = await m.query(
        `SELECT o.numero
           FROM (SELECT * FROM periodos WHERE id = $1) p
           CROSS JOIN LATERAL (SELECT o.numero FROM ${ORDENS_DO_PERIODO} AND ${A_FATURAR}) o
          ORDER BY ${EM_ORDEM}`,
        [id],
      );
      if (faltam.length > 0) {
        const quais = faltam.map((o) => o.numero).join(', ');
        throw new ErroRegra(
          'PE_COM_OS_ABERTA',
          faltam.length === 1
            ? `A OS ${quais} tem horas em ${nome} e ainda não foi fechada. Feche a OS antes do período.`
            : `As OS ${quais} têm horas em ${nome} e ainda não foram fechadas. Feche as OS antes do período.`,
        );
      }
      const [novo]: { id: string }[] = await m.query(
        `INSERT INTO periodos_fechamentos (periodo_id, fechado_por)
         VALUES ($1, $2) RETURNING id`,
        [id, g.id],
      );
      return { id: novo.id };
    });
  }

  /** Reabre o período. As OS continuam fechadas: cada uma se reabre à parte (DN-46). */
  reabrir(
    g: PessoaAgindo,
    id: string,
    { fechamentoId, justificativa }: EntradaReabrir,
  ): Promise<{ id: string }> {
    return this.ds.transaction(async (m) => {
      const p = await this.travar(m, id);
      const motivo = exigirJustificativa(
        justificativa,
        'PE_JUSTIFICATIVA_CURTA',
      );
      const nome = nomeDoPeriodo(p.fim);
      if (!p.fechamentoId) {
        throw new ErroRegra(
          'PE_NAO_FECHADO',
          `O período de ${nome} não está fechado.`,
        );
      }
      if (p.fechamentoId !== fechamentoId) {
        throw new ErroRegra(
          'PE_ALTERADO_AGORA',
          `O período de ${nome} foi fechado de novo depois que você abriu a tela. Nada foi reaberto: confira e tente outra vez.`,
        );
      }
      await m.query(
        `UPDATE periodos_fechamentos
            SET reaberto_por = $2, reaberto_em = clock_timestamp(), justificativa_reabertura = $3
          WHERE id = $1`,
        [fechamentoId, g.id, motivo],
      );
      return { id: fechamentoId };
    });
  }

  /** Espera quem está lançando ou fechando OS nele, e só depois lê (ver `segurarPeriodo`). */
  private async travar(m: EntityManager, id: string): Promise<Travado> {
    await m.query('SELECT 1 FROM periodos WHERE id = $1 FOR UPDATE', [id]);
    const linhas: Travado[] = await m.query(
      `SELECT to_char(p.inicio, 'YYYY-MM-DD') AS inicio,
              to_char(p.fim, 'YYYY-MM-DD') AS fim,
              p.fim < ${HOJE} AS terminou,
              ${USADO} AS usado,
              (SELECT x.id FROM periodos_fechamentos x
                WHERE x.periodo_id = p.id AND x.reaberto_em IS NULL) AS "fechamentoId"
         FROM periodos p WHERE p.id = $1`,
      [id],
    );
    if (linhas.length === 0) {
      throw new NotFoundException('Período não encontrado.');
    }
    return linhas[0];
  }

  private exigirSemUso({ usado, fim }: Travado, porIsso: string): void {
    if (!usado) return;
    throw new ErroRegra(
      'PE_EM_USO',
      `O período de ${nomeDoPeriodo(fim)} já teve fechamento, então ${porIsso}.`,
    );
  }

  /** Quem recusa a sobreposição é o banco, inclusive com dois pedidos ao mesmo tempo. */
  private async semSobrepor<T>(
    { inicio, fim }: DatasDoPeriodo,
    proprio: string | null,
    gravar: () => Promise<T>,
  ): Promise<T> {
    try {
      return await gravar();
    } catch (e) {
      if ((e as { code?: string }).code !== SOBREPOSICAO) throw e;
      const [outro]: { inicio: string; fim: string }[] = await this.ds.query(
        `SELECT to_char(inicio, 'YYYY-MM-DD') AS inicio, to_char(fim, 'YYYY-MM-DD') AS fim
           FROM periodos
          WHERE inicio <= $2 AND fim >= $1 AND id IS DISTINCT FROM $3
          ORDER BY inicio LIMIT 1`,
        [inicio, fim, proprio],
      );
      throw new ErroRegra(
        'PE_SOBREPOSTO',
        outro
          ? `As datas se sobrepõem ao período de ${nomeDoPeriodo(outro.fim)} (${formatarData(outro.inicio)} a ${formatarData(outro.fim)}).`
          : 'As datas se sobrepõem a outro período.',
      );
    }
  }
}

function exigirOrdem({ inicio, fim }: DatasDoPeriodo): void {
  if (fim < inicio) {
    throw new ErroRegra(
      'PE_DATAS_INVERTIDAS',
      'O fim do período não pode ser antes do início.',
    );
  }
}
