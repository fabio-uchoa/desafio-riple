import { TestBed } from '@angular/core/testing';
import {
  alertaDeConsumo,
  dataLocalIso,
  diasParaOFim,
  exibicaoDoSaldo,
  HOJE,
  larguraDoSaldo,
  percentualConsumo,
  prazoDecorrido,
} from './situacao-os';

describe('exibicaoDoSaldo', () => {
  it('OS ativa mostra o saldo em destaque e a régua ativa', () => {
    const e = exibicaoDoSaldo('ativa', '40.000000', '100.000000');
    expect(e.saldo).toBe('40,00 h');
    expect(e.apoio).toBeNull();
    expect(e.reguaInativa).toBe(false);
    expect(e.saldoSecundario).toBe(false);
  });

  it('OS concluída mostra o saldo em tom secundário e a régua inativa', () => {
    const e = exibicaoDoSaldo('concluida', '10.000000', '100.000000');
    expect(e.saldo).toBe('10,00 h');
    expect(e.reguaInativa).toBe(true);
    expect(e.saldoSecundario).toBe(true);
  });

  it('OS cancelada troca o saldo por traço em tom secundário, com o texto de apoio', () => {
    const e = exibicaoDoSaldo('cancelada', '100.000000', '100.000000');
    expect(e.saldo).toBe('—');
    expect(e.apoio).toBe('Horas devolvidas ao contrato');
    expect(e.reguaInativa).toBe(true);
    expect(e.saldoSecundario).toBe(true);
  });
});

describe('larguraDoSaldo', () => {
  it('limita a largura entre 0% e 100%', () => {
    expect(larguraDoSaldo('150', '100')).toBe('100%');
    expect(larguraDoSaldo('-5', '100')).toBe('0%');
    expect(larguraDoSaldo('25', '100')).toBe('25%');
    expect(larguraDoSaldo('10', '0')).toBe('0%');
  });
});

describe('percentualConsumo', () => {
  it('devolve a parte consumida das horas totais, em %', () => {
    expect(percentualConsumo('122.500000', '340.000000')).toBeCloseTo(36.03, 2);
    expect(percentualConsumo('0.000000', '127.250000')).toBe(0);
    expect(percentualConsumo('200.000000', '200.000000')).toBe(100);
  });

  it('passa de 100 quando o consumo excede as horas totais', () => {
    expect(percentualConsumo('150', '100')).toBe(150);
  });

  it('devolve 0 quando o total é 0', () => {
    expect(percentualConsumo('10.000000', '0.000000')).toBe(0);
    expect(percentualConsumo('0', '0')).toBe(0);
  });
});

describe('alertaDeConsumo (RN-22)', () => {
  it('não alerta abaixo de 70%', () => {
    expect(alertaDeConsumo('0.000000', '127.250000')).toBeNull();
    expect(alertaDeConsumo('69.990000', '100.000000')).toBeNull();
  });

  it('pede atenção a partir de 70%, inclusive', () => {
    expect(alertaDeConsumo('70.000000', '100.000000')).toBe('atencao');
    expect(alertaDeConsumo('105.000000', '150.000000')).toBe('atencao');
    expect(alertaDeConsumo('64.000000', '80.000000')).toBe('atencao');
    expect(alertaDeConsumo('84.990000', '100.000000')).toBe('atencao');
  });

  it('é crítico a partir de 85%, inclusive, e acima de 100%', () => {
    expect(alertaDeConsumo('85.000000', '100.000000')).toBe('critico');
    expect(alertaDeConsumo('127.500000', '150.000000')).toBe('critico');
    expect(alertaDeConsumo('196.000000', '200.000000')).toBe('critico');
    expect(alertaDeConsumo('210.000000', '200.000000')).toBe('critico');
  });

  it('não alerta quando o total é 0', () => {
    expect(alertaDeConsumo('10.000000', '0.000000')).toBeNull();
  });
});

describe('diasParaOFim', () => {
  it('conta os dias corridos de hoje até o fim da vigência', () => {
    expect(diasParaOFim('2026-12-31', '2026-12-21')).toBe(10);
    expect(diasParaOFim('2026-12-21', '2026-12-21')).toBe(0);
    expect(diasParaOFim('2027-03-31', '2026-12-21')).toBe(100);
  });

  it('é negativo quando o fim já passou', () => {
    expect(diasParaOFim('2026-10-31', '2026-12-21')).toBe(-51);
  });

  it('conta em UTC: a troca de horário de verão não tira nem põe dia', () => {
    expect(diasParaOFim('2026-11-02', '2026-10-31')).toBe(2);
    expect(diasParaOFim('2027-03-29', '2027-03-27')).toBe(2);
  });
});

describe('prazoDecorrido', () => {
  it('conta os dias passados desde o início contra o total da vigência, com os dois extremos', () => {
    const p = prazoDecorrido('2026-02-01', '2026-12-31', '2026-12-21');
    expect(p.dias).toBe(323);
    expect(p.total).toBe(334);
    expect(p.percentual).toBeCloseTo(96.71, 2);
  });

  it('é zero antes do início', () => {
    expect(prazoDecorrido('2026-02-01', '2026-12-31', '2026-01-15')).toEqual({
      dias: 0,
      total: 334,
      percentual: 0,
    });
  });

  it('para no total depois do fim', () => {
    expect(prazoDecorrido('2026-01-01', '2026-06-30', '2026-12-21')).toEqual({
      dias: 181,
      total: 181,
      percentual: 100,
    });
  });

  it('vigência de um dia só tem total 1', () => {
    expect(prazoDecorrido('2026-12-21', '2026-12-21', '2026-12-21')).toEqual({
      dias: 0,
      total: 1,
      percentual: 0,
    });
  });
});

describe('HOJE', () => {
  it('dataLocalIso escreve a data local em YYYY-MM-DD', () => {
    expect(dataLocalIso(new Date(2026, 11, 21, 23, 59))).toBe('2026-12-21');
    expect(dataLocalIso(new Date(2027, 0, 5, 0, 0))).toBe('2027-01-05');
  });

  it('o token devolve, por padrão, a data local de hoje', () => {
    expect(TestBed.inject(HOJE)).toBe(dataLocalIso(new Date()));
  });

  it('o token aceita uma data fixa, para telas e testes', () => {
    TestBed.configureTestingModule({ providers: [{ provide: HOJE, useValue: '2026-12-21' }] });
    expect(TestBed.inject(HOJE)).toBe('2026-12-21');
  });
});
