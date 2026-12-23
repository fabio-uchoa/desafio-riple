// Pedaços de SQL: um instante do banco lido em São Paulo.

/** O dia, AAAA-MM-DD. */
export const dia = (coluna: string): string => instante(coluna, 'YYYY-MM-DD');

/** A hora, HH:MM. */
export const hora = (coluna: string): string => instante(coluna, 'HH24:MI');

const instante = (coluna: string, formato: string): string =>
  `to_char(${coluna} AT TIME ZONE 'America/Sao_Paulo', '${formato}')`;
