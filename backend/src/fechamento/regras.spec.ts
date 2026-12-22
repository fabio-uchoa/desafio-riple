import { describe, expect, it } from 'vitest';
import { nomeDoPeriodo } from './regras.js';

describe('nomeDoPeriodo', () => {
  it('leva o nome do mês em que termina, não do mês em que começa', () => {
    expect(nomeDoPeriodo('2026-12-20')).toBe('dezembro de 2026');
    expect(nomeDoPeriodo('2027-01-20')).toBe('janeiro de 2027');
    expect(nomeDoPeriodo('2026-03-20')).toBe('março de 2026');
  });
});
