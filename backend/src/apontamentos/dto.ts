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

export const aprovarSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(200),
});

export type EntradaAprovar = z.infer<typeof aprovarSchema>;

// Motivo vazio depois do trim é regra de negócio (422) e fica no serviço.
export const recusarSchema = z.object({
  motivo: z.string().max(500),
});

export type EntradaRecusar = z.infer<typeof recusarSchema>;
