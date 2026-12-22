/** DN-11: soma máxima, em minutos, que uma pessoa lança num dia. */
export const LIMITE_MINUTOS_DIA = 1200;

/** RN-40: caracteres que a justificativa do gestor precisa ter, sem contar as pontas. */
export const JUSTIFICATIVA_MINIMA = 20;

/** RN-34: acima de 6 h entre entrada e saída, desconta 1 h de almoço. */
const LIMITE_SEM_ALMOCO = 360;
const MINUTOS_ALMOCO = 60;

function minutosDoDia(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Minutos entre entrada e saída (HH:MM, mesmo dia, saída depois da entrada), o almoço descontado
 * e o que sobra. O desconto é por lançamento (DN-24).
 */
export function calcularJornada(
  entrada: string,
  saida: string,
): { bruto: number; almoco: number; minutos: number } {
  const bruto = minutosDoDia(saida) - minutosDoDia(entrada);
  const almoco = bruto > LIMITE_SEM_ALMOCO ? MINUTOS_ALMOCO : 0;
  return { bruto, almoco, minutos: bruto - almoco };
}

/** Minutos como H:MM, para mensagens: 45 dá '0:45', 450 dá '7:30'. */
export function formatarMinutos(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return `${horas}:${String(resto).padStart(2, '0')}`;
}

/** Data AAAA-MM-DD como dd/mm/aaaa, para mensagens. */
export function formatarDataBr(data: string): string {
  const [ano, mes, dia] = data.split('-');
  return `${dia}/${mes}/${ano}`;
}
