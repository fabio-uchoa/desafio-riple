import type { EntityManager } from 'typeorm';
import {
  FECHADO_POR_INTEIRO,
  segurarPeriodo,
} from '../fechamento/periodo-aberto.js';
import { nomeDoPeriodo } from '../fechamento/regras.js';
import { ErroRegra } from '../ordens-servico/erro-regra.js';
import { formatarDataBr } from './regras.js';

/** Se o lançamento `a`, da OS `o`, está num período fechado, só para ela (RN-44) ou por inteiro (DN-46). */
export const PERIODO_FECHADO = `(EXISTS (
                SELECT 1 FROM periodos p
                 WHERE a.data BETWEEN p.inicio AND p.fim AND ${FECHADO_POR_INTEIRO})
              OR EXISTS (
                SELECT 1 FROM fechamentos f
                  JOIN periodos p ON p.id = f.periodo_id
                 WHERE f.os_id = o.id AND f.reaberto_em IS NULL
                   AND a.data BETWEEN p.inicio AND p.fim))`;

/**
 * RN-44: depois de fechado, nada do período muda. Quem lança ou edita chama com a OS já travada:
 * fechar usa a mesma trava, e o que foi fechado enquanto se esperava aparece aqui. O período inteiro
 * tem a trava dele.
 */
export async function exigirPeriodoAberto(
  m: EntityManager,
  osId: string,
  data: string,
): Promise<void> {
  const periodo = await segurarPeriodo(m, { data });
  if (periodo?.fechado) {
    throw new ErroRegra(
      'AP_PERIODO_FECHADO',
      `O período de ${periodo.nome} está fechado: nada dele pode ser lançado, alterado nem excluído.`,
    );
  }
  const fechados: { numero: string; inicio: string; fim: string }[] =
    await m.query(
      `SELECT o.numero,
              to_char(p.inicio, 'YYYY-MM-DD') AS inicio,
              to_char(p.fim, 'YYYY-MM-DD') AS fim
         FROM fechamentos f
         JOIN periodos p ON p.id = f.periodo_id
         JOIN ordens_servico o ON o.id = f.os_id
        WHERE f.os_id = $1 AND f.reaberto_em IS NULL
          AND $2::date BETWEEN p.inicio AND p.fim`,
      [osId, data],
    );
  if (fechados.length === 0) return;
  const { numero, inicio, fim } = fechados[0];
  throw new ErroRegra(
    'AP_PERIODO_FECHADO',
    `O período de ${nomeDoPeriodo(fim)} (${formatarDataBr(inicio)} a ${formatarDataBr(fim)}) está fechado para a OS ${numero}: nada dele pode ser lançado, alterado nem excluído.`,
  );
}
