import { ErroRegra } from '../ordens-servico/erro-regra.js';

/** Caracteres que a justificativa do gestor precisa ter, sem contar as pontas (RN-40, RN-45). */
export const JUSTIFICATIVA_MINIMA = 20;

/** O texto sem as pontas, ou o 422 com o código de quem chama. */
export function exigirJustificativa(texto: string, codigo: string): string {
  const motivo = texto.trim();
  // Por caractere, como o banco conta: um emoji vale 1, não 2.
  if (Array.from(motivo).length < JUSTIFICATIVA_MINIMA) {
    throw new ErroRegra(
      codigo,
      `A justificativa precisa ter pelo menos ${JUSTIFICATIVA_MINIMA} caracteres.`,
    );
  }
  return motivo;
}
