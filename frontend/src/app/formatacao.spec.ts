import {
  deMicro,
  formatarData,
  formatarHoras,
  formatarHorasCurtas,
  formatarHorasSemUnidade,
  formatarMinutos,
  formatarReais,
  formatarTamanho,
  lerMinutos,
  paraMicro,
  somarHoras,
} from './formatacao';

describe('formatacao', () => {
  it('formata horas com duas casas e vírgula', () => {
    expect(formatarHoras('150.000000')).toBe('150,00 h');
    expect(formatarHoras('0.500000')).toBe('0,50 h');
    expect(formatarHoras('1234.567000')).toBe('1.234,57 h');
    expect(formatarHoras('7.254999')).toBe('7,25 h');
    expect(formatarHoras('0.000000')).toBe('0,00 h');
  });

  it('formata horas curtas, com as casas só quando há fração', () => {
    expect(formatarHorasCurtas('300.000000')).toBe('300');
    expect(formatarHorasCurtas('12480.000000')).toBe('12.480');
    expect(formatarHorasCurtas('40.500000')).toBe('40,50');
    expect(formatarHorasCurtas('99.999000')).toBe('100');
    expect(formatarHorasCurtas('-10.000000')).toBe('-10');
  });

  it('formata horas sem a unidade, para o número grande', () => {
    expect(formatarHorasSemUnidade('747.250000')).toBe('747,25');
    expect(formatarHorasSemUnidade('1234.567000')).toBe('1.234,57');
    expect(formatarHorasSemUnidade('-15.000000')).toBe('-15,00');
    expect(formatarHorasSemUnidade('0.000000')).toBe('0,00');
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

describe('micro-horas', () => {
  it('paraMicro lê a string decimal da API em micro-horas inteiras', () => {
    expect(paraMicro('127.250000')).toBe(127_250_000n);
    expect(paraMicro('0.1')).toBe(100_000n);
    expect(paraMicro('-1.5')).toBe(-1_500_000n);
    expect(paraMicro('12')).toBe(12_000_000n);
    expect(paraMicro('.5')).toBe(500_000n);
    // Casas além da sexta são descartadas.
    expect(paraMicro('1.0000009')).toBe(1_000_000n);
  });

  it('paraMicro vale 0 para texto inválido ou vazio', () => {
    expect(paraMicro('')).toBe(0n);
    expect(paraMicro('abc')).toBe(0n);
    expect(paraMicro('-')).toBe(0n);
    expect(paraMicro('.')).toBe(0n);
  });

  it('deMicro escreve a string decimal com seis casas', () => {
    expect(deMicro(127_250_000n)).toBe('127.250000');
    expect(deMicro(5n)).toBe('0.000005');
    expect(deMicro(-500_000n)).toBe('-0.500000');
    expect(deMicro(0n)).toBe('0.000000');
  });

  it('somarHoras soma strings decimais sem erro de ponto flutuante', () => {
    expect(somarHoras(['120.000000', '7.250000'])).toBe('127.250000');
    expect(somarHoras(['0.1', '0.2'])).toBe('0.300000');
    expect(somarHoras(['-1.5', '1'])).toBe('-0.500000');
    expect(somarHoras([])).toBe('0.000000');
  });
});

describe('tamanho de arquivo', () => {
  it('fala em KB até 1 MB, e em MB com uma casa daí em diante', () => {
    expect(formatarTamanho(122880)).toBe('120 KB');
    expect(formatarTamanho(1572864)).toBe('1,5 MB');
    expect(formatarTamanho(10 * 1024 * 1024)).toBe('10,0 MB');
  });

  it('um arquivo bem pequeno não aparece com 0 KB', () => {
    expect(formatarTamanho(300)).toBe('1 KB');
  });
});

describe('minutos de lançamento', () => {
  it('formatarMinutos escreve H:MM', () => {
    expect(formatarMinutos(450)).toBe('7:30');
    expect(formatarMinutos(0)).toBe('0:00');
    expect(formatarMinutos(5)).toBe('0:05');
    expect(formatarMinutos(1200)).toBe('20:00');
    expect(formatarMinutos(6720)).toBe('112:00');
    expect(formatarMinutos(-65)).toBe('-1:05');
  });

  it('formatarMinutos não escreve "-0:00" para frações negativas que truncam em zero', () => {
    expect(formatarMinutos(-0.5)).toBe('0:00');
    expect(formatarMinutos(-0)).toBe('0:00');
  });

  it('lerMinutos aceita H:MM, HH:MM e horas inteiras', () => {
    expect(lerMinutos('7:30')).toBe(450);
    expect(lerMinutos('07:30')).toBe(450);
    expect(lerMinutos('0:01')).toBe(1);
    expect(lerMinutos('20:00')).toBe(1200);
    expect(lerMinutos('8')).toBe(480);
    expect(lerMinutos(' 8:15 ')).toBe(495);
  });

  it('lerMinutos devolve o valor de "25:00" e deixa a faixa para quem valida', () => {
    expect(lerMinutos('25:00')).toBe(1500);
  });

  it('lerMinutos dá null fora do formato', () => {
    expect(lerMinutos('8:60')).toBeNull();
    expect(lerMinutos('7h30')).toBeNull();
    expect(lerMinutos('')).toBeNull();
    expect(lerMinutos('   ')).toBeNull();
    expect(lerMinutos('7:5')).toBeNull();
    expect(lerMinutos('7,5')).toBeNull();
    expect(lerMinutos('-1:00')).toBeNull();
    expect(lerMinutos('123:00')).toBeNull();
    expect(lerMinutos(':30')).toBeNull();
  });
});
