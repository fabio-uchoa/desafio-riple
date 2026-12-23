import { z } from 'zod';
import { dataSchema } from '../apontamentos/dto.js';

/**
 * O termo que o gestor emite ou corrige. Horas e valor não entram: vêm do fechamento (RN-47). O
 * mínimo de caracteres do objeto e das entregas é regra (422) e fica no serviço.
 */
export const termoSchema = z.object({
  /** O fechamento e a versão do termo que a tela mostrou; 0 quando ainda não havia termo. */
  fechamentoId: z.uuid(),
  versao: z.int().min(0),
  tipo: z.enum(['total', 'parcial']),
  dataEmissao: dataSchema,
  dataEntrega: dataSchema,
  objeto: z.string().max(2000),
  entregas: z.string().max(2000),
  indiceAtraso: z
    .string()
    .regex(
      /^(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/,
      'Use de 0 a 100, com até duas casas',
    )
    .nullable(),
  local: z.string().trim().min(1).max(80),
});

export type EntradaTermo = z.infer<typeof termoSchema>;

/** A versão do termo que o fornecedor viu. */
export const recebimentoSchema = z.object({ versao: z.int().min(1) });

export type EntradaRecebimento = z.infer<typeof recebimentoSchema>;
