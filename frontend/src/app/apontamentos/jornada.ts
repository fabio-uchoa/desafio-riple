import { formatarMinutos, lerMinutos } from '../formatacao';

/** Acima de 6 h entre entrada e saída, 1 h de almoço é descontada (RN-34). */
const LIMITE_SEM_ALMOCO = 360;
const MINUTOS_ALMOCO = 60;

export interface Jornada {
  bruto: number;
  almoco: number;
  minutos: number;
}

/**
 * Prévia do cálculo do servidor, que é quem vale. Horas em `HH:MM`, no mesmo dia; sem os dois
 * horários, ou com a saída até a entrada, dá null.
 */
export function calcularJornada(entrada: string, saida: string): Jornada | null {
  const de = lerMinutos(entrada);
  const ate = lerMinutos(saida);
  if (de === null || ate === null || ate <= de) return null;
  const bruto = ate - de;
  const almoco = bruto > LIMITE_SEM_ALMOCO ? MINUTOS_ALMOCO : 0;
  return { bruto, almoco, minutos: bruto - almoco };
}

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
