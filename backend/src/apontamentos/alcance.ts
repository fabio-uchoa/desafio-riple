import { ErroRegra } from '../ordens-servico/erro-regra.js';

/**
 * Unidade do gestor e todas as abaixo dela (RN-28), como `arvore`. O $1 é a unidade do gestor; nulo,
 * que é o do administrador, são todas (RN-37).
 */
export const ARVORE = `WITH RECURSIVE arvore AS (
       SELECT id FROM unidades WHERE $1::uuid IS NULL OR id = $1
       UNION
       SELECT u.id FROM unidades u JOIN arvore a ON u.unidade_mae_id = a.id
     )`;

export function foraDaUnidade(): ErroRegra {
  return new ErroRegra(
    'AP_FORA_DA_UNIDADE',
    'O lançamento é de uma OS fora da sua unidade.',
  );
}

/**
 * Versão do lançamento `a`: quantas vezes o gestor já o alterou. A tela devolve a que mostrou, e a
 * ação só vale se ainda for a mesma (DN-31).
 */
export const VERSAO = `(SELECT count(*)::int FROM apontamentos_alteracoes x
                WHERE x.apontamento_id = a.id)`;

export function alteradoAgora(
  mensagem = 'Este lançamento foi alterado depois que você abriu a tela. Confira os valores novos e tente de novo.',
): ErroRegra {
  return new ErroRegra('AP_ALTERADO_AGORA', mensagem);
}

/** DN-23: vale para aprovar, recusar e editar. */
export function proprioLancamento(mensagem: string): ErroRegra {
  return new ErroRegra('AP_PROPRIO_LANCAMENTO', mensagem);
}
