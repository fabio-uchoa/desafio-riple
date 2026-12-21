import { formatarData, formatarHoras, formatarReais } from './formatacao';

describe('formatacao', () => {
  it('formata horas com duas casas e vírgula', () => {
    expect(formatarHoras('150.000000')).toBe('150,00 h');
    expect(formatarHoras('0.500000')).toBe('0,50 h');
    expect(formatarHoras('1234.567000')).toBe('1.234,57 h');
    expect(formatarHoras('7.254999')).toBe('7,25 h');
    expect(formatarHoras('0.000000')).toBe('0,00 h');
  });

  it('formata reais com espaço normal depois de R$', () => {
    expect(formatarReais('14000.00')).toBe('R$ 14.000,00');
    expect(formatarReais('1234567.8')).toBe('R$ 1.234.567,80');
    expect(formatarReais('0.00')).toBe('R$ 0,00');
    expect(formatarReais('14000.00')).not.toContain('\u00a0');
  });

  it('arredonda só para exibir, sem perder precisão em valores grandes', () => {
    expect(formatarReais('99999999999999.995')).toBe('R$ 100.000.000.000.000,00');
    expect(formatarHoras('100000000.000000')).toBe('100.000.000,00 h');
  });

  it('formata data ISO como dia/mês/ano', () => {
    expect(formatarData('2026-01-31')).toBe('31/01/2026');
  });
});
