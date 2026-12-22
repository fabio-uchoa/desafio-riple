import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { mensagemDeValidacao } from './validacao.js';

describe('mensagemDeValidacao', () => {
  it('cita o caminho de cada problema, separados por "; "', () => {
    expect(
      mensagemDeValidacao([
        { message: 'a', path: ['numero'] },
        { message: 'b', path: ['itens', 0, { key: 'horas' }] },
        { message: 'c' },
      ]),
    ).toBe('numero: a; itens.0.horas: b; c');
  });
  it('corta depois de 10 problemas', () => {
    const muitos = Array.from({ length: 12 }, (_, i) => ({
      message: 'm',
      path: [`c${i}`],
    }));
    const m = mensagemDeValidacao(muitos);
    expect(m).toContain('c9: m');
    expect(m).not.toContain('c10');
    expect(m.endsWith('e mais 2 problema(s)')).toBe(true);
  });
  it('lista vazia tem mensagem genérica', () => {
    expect(mensagemDeValidacao([])).toBe('Entrada inválida.');
  });
  it('mensagens do zod em português depois de carregar o módulo', () => {
    const r = z.object({ numero: z.string() }).safeParse({ numero: 1 });
    expect(mensagemDeValidacao(r.error?.issues ?? [])).toBe(
      'numero: Entrada inválida: esperava um texto, recebeu um número',
    );
  });
});
