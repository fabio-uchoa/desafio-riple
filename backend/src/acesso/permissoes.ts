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
  | 'os:consultar_alocadas'
  | 'os:gerenciar'
  | 'apontamento:lancar'
  | 'apontamento:aprovar'
  | 'periodo:fechar'
  | 'periodo:consultar_fornecedor'
  | 'documento:responder';

// Lançar e aprovar horas e fechar período pedem uma pessoa e uma unidade: o administrador não tem nenhuma das duas.
const POR_PERFIL: Record<Perfil, readonly Permissao[]> = {
  administrador: ['os:consultar_todas', 'os:gerenciar'],
  gestor: [
    'os:consultar_todas',
    'os:gerenciar',
    'apontamento:aprovar',
    'periodo:fechar',
  ],
  gestor_fornecedor: ['periodo:consultar_fornecedor', 'documento:responder'],
  ate: ['os:consultar_alocadas', 'apontamento:lancar'],
};

/** Permissões somadas dos perfis, sem repetir e em ordem alfabética. */
export function permissoesDe(perfis: readonly Perfil[]): Permissao[] {
  return [...new Set(perfis.flatMap((p) => POR_PERFIL[p]))].sort();
}
