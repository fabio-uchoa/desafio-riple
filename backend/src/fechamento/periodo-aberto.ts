import type { EntityManager } from 'typeorm';
import { ErroRegra } from '../ordens-servico/erro-regra.js';
import { formatarData } from './formatos.js';
import { nomeDoPeriodo } from './regras.js';

/** Se o período `p` está fechado por inteiro (DN-46). */
export const FECHADO_POR_INTEIRO = `EXISTS (
                SELECT 1 FROM periodos_fechamentos pf
                 WHERE pf.periodo_id = p.id AND pf.reaberto_em IS NULL)`;

export interface PeriodoTravado {
  id: string;
  /** "dezembro de 2026 (21/11/2026 a 20/12/2026)". */
  nome: string;
  fechado: boolean;
}

/**
 * Segura o período e diz se ele está fechado. Fechar o período inteiro espera quem o segura assim, e
 * quem chega depois espera o fechamento e já o encontra. A trava e a leitura são duas consultas: numa
 * só, quem esperou leria o que valia antes da espera. Quem também trava a OS trava a OS primeiro.
 */
export async function segurarPeriodo(
  m: EntityManager,
  qual: { id: string } | { data: string },
): Promise<PeriodoTravado | null> {
  const [onde, valor] =
    'id' in qual
      ? ['id = $1', qual.id]
      : ['$1::date BETWEEN inicio AND fim', qual.data];
  const travados: { id: string }[] = await m.query(
    `SELECT id FROM periodos WHERE ${onde} FOR SHARE`,
    [valor],
  );
  if (travados.length === 0) return null;
  const [p]: { id: string; inicio: string; fim: string; fechado: boolean }[] =
    await m.query(
      `SELECT p.id, to_char(p.inicio, 'YYYY-MM-DD') AS inicio,
              to_char(p.fim, 'YYYY-MM-DD') AS fim, ${FECHADO_POR_INTEIRO} AS fechado
         FROM periodos p WHERE p.id = $1`,
      [travados[0].id],
    );
  return {
    id: p.id,
    nome: `${nomeDoPeriodo(p.fim)} (${formatarData(p.inicio)} a ${formatarData(p.fim)})`,
    fechado: p.fechado,
  };
}

/** Com o período fechado por inteiro, nenhuma OS dele fecha nem reabre (DN-46). */
export async function exigirPeriodoNaoFechado(
  m: EntityManager,
  periodoId: string,
  oQueFalta: string,
): Promise<void> {
  const periodo = await segurarPeriodo(m, { id: periodoId });
  if (!periodo?.fechado) return;
  throw new ErroRegra(
    'PE_FECHADO',
    `O período de ${periodo.nome} está fechado: ${oQueFalta}`,
  );
}
