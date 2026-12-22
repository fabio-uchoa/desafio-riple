import { z } from 'zod';
import { LIMITE_MINUTOS_DIA } from './regras.js';

// O zod confere só forma e tipos (400). Saldo, limite do dia, datas e alocação
// são regras de negócio (422) e ficam no serviço.
export const entradaApontamentoSchema = z.object({
  itemOsId: z.uuid(),
  data: z.iso.date(),
  minutos: z.number().int().min(1).max(LIMITE_MINUTOS_DIA),
  atividade: z.string().trim().min(1).max(1000),
});

export type EntradaApontamento = z.infer<typeof entradaApontamentoSchema>;

/** Mês da consulta, AAAA-MM. */
export const mesSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use o formato AAAA-MM');
