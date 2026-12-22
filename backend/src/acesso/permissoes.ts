/** Do mais alto ao mais baixo na hierarquia; a tela mostra o primeiro como principal. */
export const PERFIS = [
  'administrador',
  'gestor',
  'gestor_fornecedor',
  'ate',
] as const;
export type Perfil = (typeof PERFIS)[number];

export type Permissao =
  'os:consultar_todas' | 'os:consultar_alocadas' | 'os:gerenciar';

const POR_PERFIL: Record<Perfil, readonly Permissao[]> = {
  administrador: ['os:consultar_todas', 'os:gerenciar'],
  gestor: ['os:consultar_todas', 'os:gerenciar'],
  gestor_fornecedor: [],
  ate: ['os:consultar_alocadas'],
};

/** Permissões somadas dos perfis, sem repetir e em ordem alfabética. */
export function permissoesDe(perfis: readonly Perfil[]): Permissao[] {
  return [...new Set(perfis.flatMap((p) => POR_PERFIL[p]))].sort();
}
