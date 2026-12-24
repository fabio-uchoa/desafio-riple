import { z } from 'zod';

/** Hora do dia, HH:MM, de 00:00 a 23:59. */
const horaSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use o formato HH:MM');

/** Data AAAA-MM-DD; o ano 0000 passa no zod, mas não existe no PostgreSQL. */
export const dataSchema = z.iso.date().regex(/^(?!0000)/, 'Data inválida');

// O zod confere só forma e tipos (400). Saldo, limite do dia, horário, datas e alocação
// são regras de negócio (422) e ficam no serviço.
export const entradaApontamentoSchema = z.object({
  itemOsId: z.uuid(),
  data: dataSchema,
  entrada: horaSchema,
  saida: horaSchema,
  /** Dito por quem lança: sem isso, a saída antes da entrada é erro de digitação (DN-25). */
  saidaNoDiaSeguinte: z.boolean().optional(),
  atividade: z.string().trim().min(1).max(1000),
});

export type EntradaApontamento = z.infer<typeof entradaApontamentoSchema>;

/** Quantas alterações o lançamento tinha quando a tela o mostrou (DN-31). */
const versaoSchema = z.int().min(0);

// O mínimo de 20 caracteres da justificativa é regra de negócio (422) e fica no serviço.
export const edicaoGestorSchema = entradaApontamentoSchema.extend({
  justificativa: z.string().max(500),
  versao: versaoSchema,
});

export type EdicaoGestor = z.infer<typeof edicaoGestorSchema>;

/** Mês da consulta, AAAA-MM. */
export const mesSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use o formato AAAA-MM');

/** De quem são os lançamentos, quando o administrador age por outra pessoa. */
export const pessoaSchema = z.uuid().optional();

/** Filtros da fila do gestor; as datas são inclusivas. */
export const filtrosFilaSchema = z.object({
  situacao: z.enum(['pendente', 'aprovado']),
  /** Número da OS, N/AAAA. */
  os: z.string().max(20).optional(),
  inicio: dataSchema.optional(),
  fim: dataSchema.optional(),
});

export type FiltrosFila = z.infer<typeof filtrosFilaSchema>;

export const aprovarSchema = z.object({
  lancamentos: z
    .array(z.object({ id: z.uuid(), versao: versaoSchema }))
    .min(1)
    .max(200),
});

export type EntradaAprovar = z.infer<typeof aprovarSchema>;

// Motivo vazio depois do trim é regra de negócio (422) e fica no serviço.
export const recusarSchema = z.object({
  motivo: z.string().max(500),
  versao: versaoSchema,
});

export type EntradaRecusar = z.infer<typeof recusarSchema>;
