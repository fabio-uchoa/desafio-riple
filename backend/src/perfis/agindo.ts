import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';

export type Papel = 'gestor' | 'alocada';

export interface PessoaAgindo {
  id: string;
  nome: string;
  papel: Papel;
  unidadeId: string;
}

/** Cabeçalho (em minúsculas, como o Node entrega) com o id da pessoa que age. */
export const CABECALHO_PESSOA = 'x-pessoa-id';

/** Chave do metadado com os papéis aceitos pela rota. */
export const PAPEIS_CHAVE = 'perfis:papeis';

/** Declara os papéis aceitos, na classe ou no método. Rota sem ele não passa pelo guard. */
export const Papeis = (...papeis: Papel[]) => SetMetadata(PAPEIS_CHAVE, papeis);

/** Chave onde o guard guarda a pessoa na requisição. */
export const PESSOA_NA_REQUISICAO = 'pessoaAgindo';

/** Devolve a pessoa que o guard pôs na requisição. */
export const Agindo = createParamDecorator(
  (_dado: unknown, contexto: ExecutionContext): PessoaAgindo =>
    contexto.switchToHttp().getRequest()[PESSOA_NA_REQUISICAO],
);
