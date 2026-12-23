import { describe, expect, it } from 'vitest';
import { permissoesDe } from './permissoes.js';

describe('permissoesDe', () => {
  it('administrador faz o que o gestor faz e administra os períodos, sem lançar horas', () => {
    expect(permissoesDe(['administrador'])).toEqual([
      'apontamento:aprovar',
      'os:consultar_todas',
      'os:gerenciar',
      'periodo:administrar',
      'periodo:fechar',
    ]);
  });
  it('gestor consulta todas as OS, gerencia, aprova horas e fecha as OS do período, sem reabrir', () => {
    expect(permissoesDe(['gestor'])).toEqual([
      'apontamento:aprovar',
      'os:consultar_todas',
      'os:gerenciar',
      'periodo:fechar',
    ]);
  });
  it('ATE só lança as próprias horas', () => {
    expect(permissoesDe(['ate'])).toEqual(['apontamento:lancar']);
  });
  it('gestor do fornecedor acompanha os períodos e responde pelos documentos', () => {
    expect(permissoesDe(['gestor_fornecedor'])).toEqual([
      'documento:responder',
      'periodo:consultar_fornecedor',
    ]);
  });
  it('conta sem perfil não acessa nada', () => {
    expect(permissoesDe([])).toEqual([]);
  });
  it('com vários perfis, as permissões se somam sem repetir', () => {
    expect(permissoesDe(['ate', 'gestor', 'administrador'])).toEqual([
      'apontamento:aprovar',
      'apontamento:lancar',
      'os:consultar_todas',
      'os:gerenciar',
      'periodo:administrar',
      'periodo:fechar',
    ]);
  });
});
