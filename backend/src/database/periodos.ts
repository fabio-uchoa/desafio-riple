import type { DataSource, EntityManager } from 'typeorm';

/**
 * Períodos de exemplo: de 21 a 20, de janeiro de 2026 a janeiro de 2027. Não há cadastro de
 * períodos (DN-34).
 */
export async function semearPeriodos(
  q: DataSource | EntityManager,
): Promise<void> {
  await q.query(
    `INSERT INTO periodos (inicio, fim)
     SELECT (mes + interval '20 days')::date, (mes + interval '1 month 19 days')::date
       FROM generate_series('2025-12-01'::date, '2026-12-01'::date, interval '1 month') AS mes`,
  );
}
