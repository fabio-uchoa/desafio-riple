import { describe, expect, it } from 'vitest';
import { senhaUnicaDoAmbiente } from './acessos.js';

describe('senhaUnicaDoAmbiente', () => {
  it('fora de produção, sem a variável, valem as senhas do README', () => {
    expect(senhaUnicaDoAmbiente({})).toBeUndefined();
  });
  it('SENHA_EXEMPLOS substitui todas', () => {
    expect(senhaUnicaDoAmbiente({ SENHA_EXEMPLOS: 'outra-senha' })).toBe(
      'outra-senha',
    );
  });
  it.each([undefined, '', '   '])(
    'em produção recusa SENHA_EXEMPLOS vazia (%j)',
    (SENHA_EXEMPLOS) => {
      expect(() =>
        senhaUnicaDoAmbiente({ NODE_ENV: 'production', SENHA_EXEMPLOS }),
      ).toThrow(/SENHA_EXEMPLOS/);
    },
  );
});
