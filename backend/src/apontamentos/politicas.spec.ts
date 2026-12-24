import { describe, expect, it } from 'vitest';
import type { Perfil } from '../acesso/permissoes.js';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import { ApontamentosPolitica } from './apontamentos.politica.js';
import { AprovacaoPolitica } from './aprovacao.politica.js';

const PESSOA = '00000000-0000-4000-8000-000000000001';

const conta = (
  perfis: Perfil[],
  pessoaId: string | null = PESSOA,
): Usuario => ({
  id: 'u',
  nome: 'Conta',
  email: 'conta@exemplo.test',
  ativo: true,
  pessoaId,
  fornecedorId: null,
  perfis,
});

describe('ApontamentosPolitica.lancar', () => {
  const lancar = (u: Usuario | null) => new ApontamentosPolitica().lancar(u);

  it('ATE ligado a uma pessoa lança', () => {
    expect(lancar(conta(['ate']))).toBe(true);
  });
  it('ATE sem pessoa ligada não lança', () => {
    expect(lancar(conta(['ate'], null))).toBe(false);
  });
  it.each([['gestor'], ['gestor_fornecedor']] as const)(
    '%s não lança',
    (perfil) => {
      expect(lancar(conta([perfil]))).toBe(false);
    },
  );
  it('sem conta não lança', () => {
    expect(lancar(null)).toBe(false);
  });
  it('só o administrador ligado a uma pessoa lança por outra', () => {
    const porOutra = (u: Usuario | null) =>
      new ApontamentosPolitica().lancarPorOutra(u);
    expect(lancar(conta(['administrador']))).toBe(true);
    expect(porOutra(conta(['administrador']))).toBe(true);
    expect(porOutra(conta(['administrador'], null))).toBe(false);
    expect(porOutra(conta(['ate', 'gestor']))).toBe(false);
    expect(porOutra(null)).toBe(false);
  });
});

describe('AprovacaoPolitica.aprovar', () => {
  const aprovar = (u: Usuario | null) => new AprovacaoPolitica().aprovar(u);

  it.each([['gestor'], ['administrador']] as const)(
    '%s aprova, desde que ligado a uma pessoa',
    (perfil) => {
      expect(aprovar(conta([perfil]))).toBe(true);
      expect(aprovar(conta([perfil], null))).toBe(false);
    },
  );
  it.each([['ate'], ['gestor_fornecedor']] as const)(
    '%s não aprova',
    (perfil) => {
      expect(aprovar(conta([perfil]))).toBe(false);
    },
  );
  it('sem conta não aprova', () => {
    expect(aprovar(null)).toBe(false);
  });
});
