import { z } from 'zod';

export const painelSchema = z.object({ periodo: z.uuid().optional() });

export type EntradaPainel = z.infer<typeof painelSchema>;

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
