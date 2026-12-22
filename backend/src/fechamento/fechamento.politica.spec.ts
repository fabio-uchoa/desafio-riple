import { describe, expect, it } from 'vitest';
import type { Perfil } from '../acesso/permissoes.js';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import { FechamentoPolitica } from './fechamento.politica.js';

const fechar = (perfis: Perfil[], pessoaId: string | null = 'p') => {
  const conta: Usuario = {
    id: 'u',
    nome: 'Conta',
    email: 'conta@exemplo.test',
    ativo: true,
    pessoaId,
    perfis,
  };
  return new FechamentoPolitica().fechar(conta);
};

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
