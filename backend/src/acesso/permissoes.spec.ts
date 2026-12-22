import { describe, expect, it } from 'vitest';
import { permissoesDe } from './permissoes.js';

describe('permissoesDe', () => {
  it.each(['administrador', 'gestor'] as const)(
    '%s consulta todas as OS e gerencia',
    (perfil) => {
      expect(permissoesDe([perfil])).toEqual([
        'os:consultar_todas',
        'os:gerenciar',
      ]);
    },
  );
  it('ATE só consulta as OS em que está alocado', () => {
    expect(permissoesDe(['ate'])).toEqual(['os:consultar_alocadas']);
  });
  it('gestor do fornecedor e conta sem perfil não acessam OS', () => {
    expect(permissoesDe(['gestor_fornecedor'])).toEqual([]);
    expect(permissoesDe([])).toEqual([]);
  });
  it('com vários perfis, as permissões se somam sem repetir', () => {
    expect(permissoesDe(['ate', 'gestor', 'administrador'])).toEqual([
      'os:consultar_alocadas',
      'os:consultar_todas',
      'os:gerenciar',
    ]);
  });
});
