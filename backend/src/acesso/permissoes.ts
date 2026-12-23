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

// O administrador faz tudo o que o gestor faz, em todas as unidades, e só ele cuida dos períodos e
// reabre o que foi fechado. Lançar horas e responder pelo fornecedor continuam só de quem é de lá.
const POR_PERFIL: Record<Perfil, readonly Permissao[]> = {
  administrador: [
    'os:consultar_todas',
    'os:gerenciar',
    'apontamento:aprovar',
    'periodo:fechar',
    'periodo:administrar',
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
