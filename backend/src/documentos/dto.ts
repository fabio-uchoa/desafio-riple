import { z } from 'zod';
import { dataSchema } from '../apontamentos/dto.js';

/**
 * Texto colado de outro programa pode trazer tabulação, espaço que não quebra, acento separado da
 * letra e caractere invisível. Aqui ele fica como se tivesse sido digitado.
 */
const texto = z.string().transform((colado) =>
  colado
    .normalize('NFC')
    .replace(/\r\n?|[\v\f\u2028\u2029]/g, '\n')
    .replace(/[\t\p{Zs}]/gu, ' ')
    .replace(/(?!\n)[\p{Cc}\p{Cf}]/gu, ''),
);

/**
 * O termo que o gestor emite ou corrige. Horas e valor não entram: vêm do fechamento (RN-47). O
 * mínimo de caracteres do objeto e das entregas e os símbolos que o PDF não tem são regra (422) e
 * ficam no serviço.
 */
export const termoSchema = z.object({
  /** O fechamento e a versão do termo que a tela mostrou; 0 quando ainda não havia termo. */
  fechamentoId: z.uuid(),
  versao: z.int().min(0),
  tipo: z.enum(['total', 'parcial']),
  dataEmissao: dataSchema,
  dataEntrega: dataSchema,
  objeto: texto.pipe(z.string().max(2000)),
  entregas: texto.pipe(z.string().max(2000)),
  indiceAtraso: z
    .string()
    .regex(
      /^(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/,
      'Use de 0 a 100, com até duas casas',
    )
    .nullable(),
  local: texto.pipe(z.string().trim().min(1).max(80)),
});

export type EntradaTermo = z.infer<typeof termoSchema>;

/** O fechamento e o relatório de horas que a tela mostrou; nulo quando ainda não havia. */
export const disponibilizarSchema = z.object({
  fechamentoId: z.uuid(),
  relatorioId: z.uuid().nullable(),
});

export type EntradaDisponibilizar = z.infer<typeof disponibilizarSchema>;

/** A resposta ao relatório de horas ou ao RST que a tela mostrou. Motivo vazio é regra (422). */
export const respostaSchema = z.object({
  id: z.uuid(),
  aprovado: z.boolean(),
  motivo: texto.pipe(z.string().max(500)).default(''),
});

export type EntradaResposta = z.infer<typeof respostaSchema>;

/** O que vai com o arquivo no formulário: o RST que a tela mostrou, vazio quando ainda não havia. */
export const envioDoRstSchema = z.object({
  rstId: z.union([z.uuid(), z.literal('')]).transform((id) => id || null),
});

export type EntradaEnvioDoRst = z.infer<typeof envioDoRstSchema>;

/** A versão do termo que a tela mostrou. */
export const assinaturaSchema = z.object({ versao: z.int().min(1) });

export type EntradaAssinatura = z.infer<typeof assinaturaSchema>;
