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
  it.each([['gestor'], ['administrador'], ['gestor_fornecedor']] as const)(
    '%s não lança',
    (perfil) => {
      expect(lancar(conta([perfil]))).toBe(false);
    },
  );
  it('sem conta não lança', () => {
    expect(lancar(null)).toBe(false);
  });
});

describe('AprovacaoPolitica.aprovar', () => {
  const aprovar = (u: Usuario | null) => new AprovacaoPolitica().aprovar(u);

  it('gestor ligado a uma pessoa aprova', () => {
    expect(aprovar(conta(['gestor']))).toBe(true);
  });
  it('gestor sem pessoa ligada não aprova', () => {
    expect(aprovar(conta(['gestor'], null))).toBe(false);
  });
  it.each([['ate'], ['administrador'], ['gestor_fornecedor']] as const)(
    '%s não aprova',
    (perfil) => {
      expect(aprovar(conta([perfil]))).toBe(false);
    },
  );
  it('sem conta não aprova', () => {
    expect(aprovar(null)).toBe(false);
  });
});
