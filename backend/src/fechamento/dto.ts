import { z } from 'zod';
import { dataSchema } from '../apontamentos/dto.js';

/** Os filtros da tela; o arquivo sai com os mesmos. */
export const filtrosPainelSchema = z.object({
  /** Número da OS, N/AAAA. */
  os: z.string().max(20).optional(),
  projeto: z.uuid().optional(),
});

export type FiltrosPainel = z.infer<typeof filtrosPainelSchema>;

export const painelSchema = filtrosPainelSchema.extend({
  periodo: z.uuid().optional(),
});

export type EntradaPainel = z.infer<typeof painelSchema>;

/** `fornecedor` só vale para o administrador; a conta do fornecedor vê sempre o dela. */
export const painelDoFornecedorSchema = z.object({
  periodo: z.uuid().optional(),
  fornecedor: z.uuid().optional(),
});

export type EntradaPainelDoFornecedor = z.infer<
  typeof painelDoFornecedorSchema
>;

/** Os totais que a tela mostrou: fechar só vale se ainda forem esses (DN-37). */
export const fecharSchema = z.object({
  minutos: z.int().min(0),
  valor: z.string().regex(/^\d{1,12}\.\d{2}$/, 'Use o formato 1234.56'),
});

export type TotaisVistos = z.infer<typeof fecharSchema>;

/** O fechamento que a tela mostrou e o motivo; o mínimo de caracteres é regra, no serviço (RN-45). */
export const reabrirSchema = z.object({
  fechamentoId: z.uuid(),
  justificativa: z.string().max(500),
});

export type EntradaReabrir = z.infer<typeof reabrirSchema>;

// O fim antes do início e a sobreposição são regras de negócio (422) e ficam no serviço.
export const datasDoPeriodoSchema = z.object({
  inicio: dataSchema,
  fim: dataSchema,
});

export type DatasDoPeriodo = z.infer<typeof datasDoPeriodoSchema>;
