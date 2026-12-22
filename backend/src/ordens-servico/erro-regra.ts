import { UnprocessableEntityException } from '@nestjs/common';

/** Erro de regra de negócio: 422 com corpo exatamente `{ codigo, mensagem }`. */
export class ErroRegra extends UnprocessableEntityException {
  constructor(codigo: string, mensagem: string) {
    super({ codigo, mensagem });
  }
}
