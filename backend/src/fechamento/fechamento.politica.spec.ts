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
const daPessoa =
  (acao: 'fechar' | 'administrar') =>
  (perfis: Perfil[], pessoaId: string | null = 'p') =>
    new FechamentoPolitica()[acao](conta(perfis, { pessoaId }));
const doFornecedor =
  (acao: 'acompanhar' | 'responder') =>
  (perfis: Perfil[], fornecedorId: string | null = 'f') =>
    new FechamentoPolitica()[acao](conta(perfis, { fornecedorId }));

describe('FechamentoPolitica.fechar', () => {
  const fechar = daPessoa('fechar');
  it.each([['gestor'], ['administrador']] as const)(
    '%s fecha, desde que ligado a uma pessoa',
    (perfil) => {
      expect(fechar([perfil])).toBe(true);
      expect(fechar([perfil], null)).toBe(false);
    },
  );
  it.each([['ate'], ['gestor_fornecedor']] as const)(
    '%s não fecha',
    (perfil) => {
      expect(fechar([perfil])).toBe(false);
    },
  );
  it('sem conta não fecha', () => {
    expect(new FechamentoPolitica().fechar(null)).toBe(false);
  });
});

describe('FechamentoPolitica.administrar', () => {
  const administrar = daPessoa('administrar');
  it('só o administrador, ligado a uma pessoa', () => {
    expect(administrar(['administrador'])).toBe(true);
    expect(administrar(['administrador'], null)).toBe(false);
  });
  it.each([['gestor'], ['ate'], ['gestor_fornecedor']] as const)(
    '%s não reabre nem cuida dos períodos',
    (perfil) => {
      expect(administrar([perfil])).toBe(false);
    },
  );
  it('sem conta não pode', () => {
    expect(new FechamentoPolitica().administrar(null)).toBe(false);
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
    it('administrador pode sem fornecedor, desde que ligado a uma pessoa', () => {
      const politica = new FechamentoPolitica();
      const perfis: Perfil[] = ['administrador'];
      expect(politica[acao](conta(perfis, { pessoaId: 'p' }))).toBe(true);
      expect(politica[acao](conta(perfis, {}))).toBe(false);
    });
    it.each([['ate'], ['gestor']] as const)('%s não pode', (perfil) => {
      expect(pode([perfil])).toBe(false);
    });
    it('sem conta não pode', () => {
      expect(new FechamentoPolitica()[acao](null)).toBe(false);
    });
  },
);
