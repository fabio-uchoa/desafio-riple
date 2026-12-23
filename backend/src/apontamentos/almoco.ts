import type { EntityManager } from 'typeorm';
import { PERIODO_FECHADO } from './periodo-fechado.js';
import type { PessoaAgindo } from './pessoa-agindo.js';
import { almocoDoDia, duracao, type Bloco } from './regras.js';

/** O lançamento `a` como fica no registro das alterações (RN-41). Precisa de `o` e `ic`. */
export const FOTO = `json_build_object(
                'itemOsId', a.item_os_id,
                'os', o.numero,
                'perfil', ic.perfil,
                'data', to_char(a.data, 'YYYY-MM-DD'),
                'entrada', to_char(a.hora_entrada, 'HH24:MI'),
                'saida', to_char(a.hora_saida, 'HH24:MI'),
                'minutos', a.minutos,
                'atividade', a.atividade)`;

interface Consulta {
  query<T>(sql: string, params?: unknown[]): Promise<T>;
}

/** Os lançamentos que ocupam o dia da pessoa, menos `exceto`. Sem horário, não contam (DN-26). */
export function blocosDoDia(
  q: Consulta,
  pessoaId: string,
  data: string,
  exceto: string | null,
): Promise<Bloco[]> {
  return q.query(
    `SELECT to_char(hora_entrada, 'HH24:MI') AS entrada,
            to_char(hora_saida, 'HH24:MI') AS saida,
            almoco_minutos AS almoco
       FROM apontamentos
      WHERE pessoa_id = $1 AND data = $2 AND situacao IN ('pendente','aprovado')
        AND hora_entrada IS NOT NULL AND id IS DISTINCT FROM $3
      ORDER BY hora_entrada`,
    [pessoaId, data, exceto],
  );
}

/** As OS em que a pessoa tem horas nesses dias: `acertarAlmoco` pode mudar qualquer uma. */
export async function osDosDias(
  m: EntityManager,
  pessoaId: string,
  datas: string[],
): Promise<string[]> {
  const linhas: { osId: string }[] = await m.query(
    `SELECT DISTINCT io.os_id AS "osId"
       FROM apontamentos a JOIN itens_os io ON io.id = a.item_os_id
      WHERE a.pessoa_id = $1 AND a.data = ANY($2::date[])
        AND a.situacao IN ('pendente','aprovado')`,
    [pessoaId, datas],
  );
  return linhas.map((l) => l.osId);
}

/** Trava as OS em ordem de id, sem repetir. */
export async function travarOs(
  m: EntityManager,
  osIds: readonly string[],
): Promise<void> {
  await m.query(
    'SELECT 1 FROM ordens_servico WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
    [[...new Set(osIds)]],
  );
}

/**
 * Depois das OS: serializa os horários e a soma do dia da pessoa. Sem bloquear as chaves
 * estrangeiras que apontam para ela (`NO KEY`): dois gestores que também lançam podem editar um
 * o lançamento do outro ao mesmo tempo.
 */
export async function travarPessoa(
  m: EntityManager,
  id: string,
): Promise<void> {
  await m.query('SELECT 1 FROM pessoas WHERE id = $1 FOR NO KEY UPDATE', [id]);
}

/** Depois da pessoa: o lançamento e os dos dias dela, em ordem de id, como o aprovar em lote. */
export async function travarDias(
  m: EntityManager,
  pessoaId: string,
  datas: string[],
  id: string,
): Promise<void> {
  await m.query(
    `SELECT 1 FROM apontamentos
      WHERE id = $1 OR (pessoa_id = $2 AND data = ANY($3::date[]))
      ORDER BY id FOR UPDATE`,
    [id, pessoaId, datas],
  );
}

interface LancamentoDoDia extends Bloco {
  id: string;
  minutos: number;
  osId: string;
  itemOsId: string;
  fechado: boolean;
}

/**
 * Depois que um lançamento do dia mudou ou foi recusado, o almoço descontado nos outros pode sobrar
 * ou faltar: acerta neles, e o acerto fica registrado como alteração de quem agiu. Chamar com a
 * pessoa, os lançamentos do dia e as OS de `travadas` já travados. Não mexe no que está fechado nem passa do saldo do item.
 */
export async function acertarAlmoco(
  m: EntityManager,
  g: PessoaAgindo,
  dia: { pessoaId: string; data: string },
  travadas: readonly string[],
  porque: string,
): Promise<void> {
  const linhas: LancamentoDoDia[] = await m.query(
    `SELECT a.id, a.minutos, a.almoco_minutos AS almoco,
            to_char(a.hora_entrada, 'HH24:MI') AS entrada,
            to_char(a.hora_saida, 'HH24:MI') AS saida,
            o.id AS "osId", a.item_os_id AS "itemOsId", ${PERIODO_FECHADO} AS fechado
       FROM apontamentos a
       JOIN itens_os io ON io.id = a.item_os_id
       JOIN ordens_servico o ON o.id = io.os_id
      WHERE a.pessoa_id = $1 AND a.data = $2 AND a.situacao IN ('pendente','aprovado')
        AND a.hora_entrada IS NOT NULL`,
    [dia.pessoaId, dia.data],
  );
  // Positivo: falta descontar. Negativo: foi descontado demais.
  let diferenca =
    almocoDoDia(linhas) - linhas.reduce((soma, l) => soma + l.almoco, 0);
  const mexiveis = linhas
    .filter((l) => !l.fechado && travadas.includes(l.osId))
    .sort((a, b) => duracao(b) - duracao(a));
  for (const l of mexiveis) {
    if (diferenca === 0) return;
    const mudanca =
      diferenca > 0
        ? Math.min(diferenca, l.minutos - 1)
        : -Math.min(-diferenca, l.almoco, await saldoDoItem(m, l.itemOsId));
    if (mudanca === 0) continue;
    diferenca -= mudanca;
    await gravar(m, g, l.id, mudanca, porque);
  }
}

async function saldoDoItem(
  m: EntityManager,
  itemOsId: string,
): Promise<number> {
  const [{ saldo }]: { saldo: number }[] = await m.query(
    `SELECT (floor(io.horas * 60) - c.minutos)::int AS saldo
       FROM itens_os io JOIN consumo_itens_os c ON c.item_os_id = io.id
      WHERE io.id = $1`,
    [itemOsId],
  );
  return Math.max(0, saldo);
}

async function gravar(
  m: EntityManager,
  g: PessoaAgindo,
  id: string,
  mudanca: number,
  porque: string,
): Promise<void> {
  const foto = async (): Promise<string> => {
    const [linha]: { foto: object }[] = await m.query(
      `SELECT ${FOTO} AS foto
         FROM apontamentos a
         JOIN itens_os io ON io.id = a.item_os_id
         JOIN ordens_servico o ON o.id = io.os_id
         JOIN itens_contrato ic ON ic.id = io.item_contrato_id
        WHERE a.id = $1`,
      [id],
    );
    return JSON.stringify(linha.foto);
  };
  const antes = await foto();
  await m.query(
    `UPDATE apontamentos
        SET almoco_minutos = almoco_minutos + $2, minutos = minutos - $2
      WHERE id = $1`,
    [id, mudanca],
  );
  await m.query(
    `INSERT INTO apontamentos_alteracoes
       (apontamento_id, alterado_por, justificativa, antes, depois)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, g.id, porque, antes, await foto()],
  );
}
