import { formatarMinutos, lerMinutos } from '../formatacao';

/** Com mais de 6 h no dia, 1 h é de almoço (RN-34). */
const LIMITE_SEM_ALMOCO = 360;
const MINUTOS_ALMOCO = 60;

/** Outro lançamento da pessoa no mesmo dia, com o almoço já descontado dele. Horas em `HH:MM`. */
export interface Bloco {
  entrada: string;
  saida: string;
  almoco: number;
}

export interface Jornada {
  bruto: number;
  almoco: number;
  minutos: number;
}

/**
 * Prévia do cálculo do servidor, que é quem vale. Horas em `HH:MM`, no mesmo dia; sem os dois
 * horários, ou com a saída até a entrada, dá null. O almoço é do dia inteiro, uma vez só: o que os
 * `outros` lançamentos já descontaram não se desconta de novo.
 */
export function calcularJornada(
  entrada: string,
  saida: string,
  outros: readonly Bloco[] = [],
): Jornada | null {
  const de = lerMinutos(entrada);
  const ate = lerMinutos(saida);
  if (de === null || ate === null || ate <= de) return null;
  const doDia = outros.map((b) => ({
    de: lerMinutos(b.entrada) ?? 0,
    ate: lerMinutos(b.saida) ?? 0,
  }));
  const jaDescontado = outros.reduce((soma, b) => soma + b.almoco, 0);
  const almoco = Math.max(0, almocoDoDia([{ de, ate }, ...doDia]) - jaDescontado);
  const bruto = ate - de;
  return { bruto, almoco, minutos: Math.max(0, bruto - almoco) };
}

/** 1 h com mais de 6 h somadas, menos o maior intervalo que a pessoa já deixou entre os blocos. */
function almocoDoDia(blocos: { de: number; ate: number }[]): number {
  if (blocos.some((b) => b.ate - b.de > LIMITE_SEM_ALMOCO)) return MINUTOS_ALMOCO;
  if (blocos.reduce((soma, b) => soma + b.ate - b.de, 0) <= LIMITE_SEM_ALMOCO) return 0;
  const emOrdem = [...blocos].sort((a, b) => a.de - b.de);
  const intervalos = emOrdem.slice(1).map((b, i) => b.de - emOrdem[i].ate);
  return Math.max(0, MINUTOS_ALMOCO - Math.max(0, ...intervalos));
}

/** O almoço descontado de um lançamento da lista: "menos 1:00 de almoço"; null sem desconto. */
export const fraseDoAlmoco = (almoco: number): string | null =>
  almoco > 0 ? `menos ${formatarMinutos(almoco)} de almoço` : null;

/** "9:00 menos 1:00 de almoço = 8:00" ou "6:00, sem desconto de almoço". */
export function contaDaJornada(j: Jornada): string {
  return j.almoco
    ? `${formatarMinutos(j.bruto)} menos ${formatarMinutos(j.almoco)} de almoço = ${formatarMinutos(j.minutos)}`
    : `${formatarMinutos(j.minutos)}, sem desconto de almoço`;
}

/** "08:00 às 17:00"; "—" no lançamento anterior à entrada e saída (DN-26). */
export function formatarHorario(l: { entrada: string | null; saida: string | null }): string {
  return l.entrada && l.saida ? `${l.entrada} às ${l.saida}` : '—';
}
