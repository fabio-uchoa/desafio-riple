/** Do mais alto ao mais baixo na hierarquia; a tela mostra o primeiro como principal. */
export const PERFIS = [
  'administrador',
  'gestor',
  'gestor_fornecedor',
  'ate',
] as const;
export type Perfil = (typeof PERFIS)[number];

export type Permissao =
  | 'os:consultar_todas'
  | 'os:gerenciar'
  | 'apontamento:lancar'
  | 'apontamento:aprovar'
  | 'periodo:fechar'
  | 'periodo:administrar'
  | 'periodo:consultar_fornecedor'
  | 'documento:responder';

// O administrador abre todas as telas (DN-47): faz o que o gestor faz, em todas as unidades, lança as
// horas de qualquer pessoa e responde por qualquer fornecedor. Só ele cuida dos períodos e reabre o
// que foi fechado.
const POR_PERFIL: Record<Perfil, readonly Permissao[]> = {
  administrador: [
    'os:consultar_todas',
    'os:gerenciar',
    'apontamento:lancar',
    'apontamento:aprovar',
    'periodo:fechar',
    'periodo:administrar',
    'periodo:consultar_fornecedor',
    'documento:responder',
  ],
  gestor: [
    'os:consultar_todas',
    'os:gerenciar',
    'apontamento:aprovar',
    'periodo:fechar',
  ],
  gestor_fornecedor: ['periodo:consultar_fornecedor', 'documento:responder'],
  ate: ['apontamento:lancar'],
};

/** Permissões somadas dos perfis, sem repetir e em ordem alfabética. */
export function permissoesDe(perfis: readonly Perfil[]): Permissao[] {
  return [...new Set(perfis.flatMap((p) => POR_PERFIL[p]))].sort();
}
