import { describe, expect, it } from 'vitest';
import {
  formatarDataBr,
  formatarMinutos,
  LIMITE_MINUTOS_DIA,
} from './regras.js';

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
