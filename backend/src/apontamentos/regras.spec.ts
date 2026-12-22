import { describe, expect, it } from 'vitest';
import {
  calcularJornada,
  formatarDataBr,
  formatarMinutos,
  LIMITE_MINUTOS_DIA,
} from './regras.js';

describe('calcularJornada', () => {
  it('08:00 às 17:00 desconta 1 h de almoço e dá 8 h', () => {
    expect(calcularJornada('08:00', '17:00')).toEqual({
      bruto: 540,
      almoco: 60,
      minutos: 480,
    });
  });

  it('6 h exatas não têm desconto', () => {
    expect(calcularJornada('08:00', '14:00')).toEqual({
      bruto: 360,
      almoco: 0,
      minutos: 360,
    });
  });

  it('6 h 01 têm desconto', () => {
    expect(calcularJornada('08:00', '14:01')).toEqual({
      bruto: 361,
      almoco: 60,
      minutos: 301,
    });
  });
});

describe('formatarMinutos', () => {
  it('formata minutos como H:MM', () => {
    expect(formatarMinutos(45)).toBe('0:45');
    expect(formatarMinutos(450)).toBe('7:30');
    expect(formatarMinutos(5760)).toBe('96:00');
    expect(formatarMinutos(LIMITE_MINUTOS_DIA)).toBe('20:00');
  });
});

describe('formatarDataBr', () => {
  it('formata AAAA-MM-DD como dd/mm/aaaa', () => {
    expect(formatarDataBr('2026-02-01')).toBe('01/02/2026');
    expect(formatarDataBr('2026-12-31')).toBe('31/12/2026');
  });
});
