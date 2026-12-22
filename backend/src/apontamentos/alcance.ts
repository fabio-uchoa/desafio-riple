import { ErroRegra } from '../ordens-servico/erro-regra.js';

/** Unidade do gestor e todas as abaixo dela (RN-28), como `arvore`. O $1 é a unidade do gestor. */
export const ARVORE = `WITH RECURSIVE arvore AS (
       SELECT $1::uuid AS id
       UNION
       SELECT u.id FROM unidades u JOIN arvore a ON u.unidade_mae_id = a.id
     )`;

export function foraDaUnidade(): ErroRegra {
  return new ErroRegra(
    'AP_FORA_DA_UNIDADE',
    'O lançamento é de uma OS fora da sua unidade.',
  );
}

/** DN-23: vale para aprovar, recusar e editar. */
export function proprioLancamento(mensagem: string): ErroRegra {
  return new ErroRegra('AP_PROPRIO_LANCAMENTO', mensagem);
}
