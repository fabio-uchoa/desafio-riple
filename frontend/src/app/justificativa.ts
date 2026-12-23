// A justificativa do gestor, igual ao editar um lançamento (RN-40) e ao reabrir um período (RN-45):
// de 20 a 500 caracteres depois do trim, como o servidor confere.
import { AbstractControl, ValidationErrors } from '@angular/forms';

export const JUSTIFICATIVA_MIN = 20;
const JUSTIFICATIVA_MAX = 500;

/** Sem as pontas e por caractere, como o servidor conta: um emoji vale 1, não 2. */
export const caracteresDaJustificativa = (texto: string): number => [...texto.trim()].length;

export function justificativaValida(c: AbstractControl<string>): ValidationErrors | null {
  const tamanho = caracteresDaJustificativa(c.value);
  if (tamanho === 0) return { required: true };
  if (tamanho < JUSTIFICATIVA_MIN) return { curta: true };
  return c.value.trim().length > JUSTIFICATIVA_MAX ? { longa: true } : null;
}

export function mensagemDaJustificativa(c: AbstractControl): string {
  if (c.hasError('required')) return 'Informe a justificativa.';
  return c.hasError('curta')
    ? `A justificativa precisa ter pelo menos ${JUSTIFICATIVA_MIN} caracteres.`
    : `A justificativa vai até ${JUSTIFICATIVA_MAX} caracteres.`;
}
