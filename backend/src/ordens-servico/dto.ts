import { z } from 'zod';

// O zod confere só forma e tipos (400). Formato de número e de processo SEI
// são regras de negócio (422) e ficam no serviço.
export const entradaOsSchema = z.object({
  numero: z.string(),
  processoSei: z.string(),
  contratoId: z.uuid(),
  projetoId: z.uuid(),
  espId: z.uuid(),
  unidadeId: z.uuid(),
  vigenciaInicio: z.iso.date(),
  vigenciaFim: z.iso.date(),
  itens: z.array(
    z.object({
      itemContratoId: z.uuid(),
      horas: z
        .number()
        .min(0.000001)
        .max(100_000_000)
        .refine(
          (h) => Number(h.toFixed(6)) === h,
          'No máximo 6 casas decimais',
        ),
    }),
  ),
});

export type EntradaOs = z.infer<typeof entradaOsSchema>;

export const mudarSituacaoSchema = z.object({
  situacao: z.enum(['ativa', 'suspensa', 'concluida', 'cancelada']),
});

export type MudarSituacao = z.infer<typeof mudarSituacaoSchema>;

export const alocarPessoaSchema = z.object({ pessoaId: z.uuid() });

export type AlocarPessoa = z.infer<typeof alocarPessoaSchema>;
