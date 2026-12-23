import { describe, expect, it } from 'vitest';
import type { Perfil } from '../acesso/permissoes.js';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import { FechamentoPolitica } from './fechamento.politica.js';

const conta = (perfis: Perfil[], ligada: Partial<Usuario>): Usuario => ({
  id: 'u',
  nome: 'Conta',
  email: 'conta@exemplo.test',
  ativo: true,
  pessoaId: null,
  fornecedorId: null,
  perfis,
  ...ligada,
});
const fechar = (perfis: Perfil[], pessoaId: string | null = 'p') =>
  new FechamentoPolitica().fechar(conta(perfis, { pessoaId }));
const doFornecedor =
  (acao: 'acompanhar' | 'responder') =>
  (perfis: Perfil[], fornecedorId: string | null = 'f') =>
    new FechamentoPolitica()[acao](conta(perfis, { fornecedorId }));

describe('FechamentoPolitica.fechar', () => {
  it('gestor ligado a uma pessoa fecha', () => {
    expect(fechar(['gestor'])).toBe(true);
  });
  it('gestor sem pessoa ligada não fecha', () => {
    expect(fechar(['gestor'], null)).toBe(false);
  });
  it.each([['ate'], ['administrador'], ['gestor_fornecedor']] as const)(
    '%s não fecha',
    (perfil) => {
      expect(fechar([perfil])).toBe(false);
    },
  );
  it('sem conta não fecha', () => {
    expect(new FechamentoPolitica().fechar(null)).toBe(false);
  });
});

describe.each(['acompanhar', 'responder'] as const)(
  'FechamentoPolitica.%s',
  (acao) => {
    const pode = doFornecedor(acao);
    it('gestor do fornecedor ligado a um fornecedor pode', () => {
      expect(pode(['gestor_fornecedor'])).toBe(true);
    });
    it('sem fornecedor ligado não pode', () => {
      expect(pode(['gestor_fornecedor'], null)).toBe(false);
    });
    it.each([['ate'], ['administrador'], ['gestor']] as const)(
      '%s não pode',
      (perfil) => {
        expect(pode([perfil])).toBe(false);
      },
    );
    it('sem conta não pode', () => {
      expect(new FechamentoPolitica()[acao](null)).toBe(false);
    });
  },
);
