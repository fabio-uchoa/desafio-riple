// Conferências e mensagens dos campos de um lançamento, iguais ao lançar e ao editar.
import { AbstractControl, ValidationErrors } from '@angular/forms';
import { calcularJornada } from './jornada';

/** Um lançamento vai até 1200 minutos (20:00 h), já sem o almoço. */
const MINUTOS_MAX = 1200;
const ATIVIDADE_MAX = 1000;

const MSG_SAIDA_ORDEM = 'A saída precisa ser depois da entrada, no mesmo dia.';
const MSG_HORAS_FAIXA = 'O lançamento vai até 20:00 h.';
const MSG_ATIVIDADE_LONGA = 'A atividade vai até 1.000 caracteres.';
const MSGS_OBRIGATORIO = {
  data: 'Informe a data.',
  itemOsId: 'Selecione o item.',
  entrada: 'Informe a entrada.',
  saida: 'Informe a saída.',
  atividade: 'Descreva a atividade.',
} as const;

export type CampoLancamento = keyof typeof MSGS_OBRIGATORIO;

/** Saída vazia, até a entrada, ou que passa de 20:00 h de trabalho. */
export function saidaValida(c: AbstractControl<string>): ValidationErrors | null {
  if (!c.value) return { required: true };
  const entrada: unknown = c.parent?.get('entrada')?.value;
  if (typeof entrada !== 'string' || !entrada) return null;
  const jornada = calcularJornada(entrada, c.value);
  if (!jornada) return { ordem: true };
  return jornada.minutos > MINUTOS_MAX ? { faixa: true } : null;
}

/** Atividade de 1 a 1000 caracteres depois do trim, como o servidor confere. */
export function atividadeValida(c: AbstractControl): ValidationErrors | null {
  const texto = typeof c.value === 'string' ? c.value.trim() : '';
  if (!texto) return { required: true };
  return texto.length > ATIVIDADE_MAX ? { longa: true } : null;
}

/** A mensagem do erro do campo; sem erro conhecido, null. */
export function mensagemDoCampo(nome: CampoLancamento, c: AbstractControl): string | null {
  if (c.hasError('required')) return MSGS_OBRIGATORIO[nome];
  if (c.hasError('ordem')) return MSG_SAIDA_ORDEM;
  if (c.hasError('faixa')) return MSG_HORAS_FAIXA;
  if (c.hasError('longa')) return MSG_ATIVIDADE_LONGA;
  return null;
}
