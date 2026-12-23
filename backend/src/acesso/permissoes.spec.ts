import { describe, expect, it } from 'vitest';
import { permissoesDe } from './permissoes.js';

describe('permissoesDe', () => {
  it('administrador consulta todas as OS e gerencia, sem lançar nem aprovar horas', () => {
    expect(permissoesDe(['administrador'])).toEqual([
      'os:consultar_todas',
      'os:gerenciar',
    ]);
  });
  it('gestor consulta todas as OS, gerencia, aprova horas e fecha o período', () => {
    expect(permissoesDe(['gestor'])).toEqual([
      'apontamento:aprovar',
      'os:consultar_todas',
      'os:gerenciar',
      'periodo:fechar',
    ]);
  });
  it('ATE consulta as OS em que está alocado e lança horas', () => {
    expect(permissoesDe(['ate'])).toEqual([
      'apontamento:lancar',
      'os:consultar_alocadas',
    ]);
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
      'os:consultar_alocadas',
      'os:consultar_todas',
      'os:gerenciar',
      'periodo:fechar',
    ]);
  });
});
