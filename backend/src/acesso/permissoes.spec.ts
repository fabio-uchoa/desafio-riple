import { describe, expect, it } from 'vitest';
import { permissoesDe } from './permissoes.js';

const TODAS = [
  'apontamento:aprovar',
  'apontamento:lancar',
  'documento:responder',
  'os:consultar_todas',
  'os:gerenciar',
  'periodo:administrar',
  'periodo:consultar_fornecedor',
  'periodo:fechar',
];

describe('permissoesDe', () => {
  it('administrador tem todas as permissões', () => {
    expect(permissoesDe(['administrador'])).toEqual(TODAS);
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
    expect(permissoesDe(['ate', 'gestor'])).toEqual([
      'apontamento:aprovar',
      'apontamento:lancar',
      'os:consultar_todas',
      'os:gerenciar',
      'periodo:fechar',
    ]);
    expect(
      permissoesDe(['ate', 'gestor', 'gestor_fornecedor', 'administrador']),
    ).toEqual(TODAS);
  });
});
