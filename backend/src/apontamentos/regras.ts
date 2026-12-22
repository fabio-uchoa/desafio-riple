/** DN-11: soma máxima, em minutos, que uma pessoa lança num dia. */
export const LIMITE_MINUTOS_DIA = 1200;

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
