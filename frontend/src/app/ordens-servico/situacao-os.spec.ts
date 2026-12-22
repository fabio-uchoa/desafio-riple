import { TestBed } from '@angular/core/testing';
import {
  alertaDeConsumo,
  dataLocalIso,
  diasParaOFim,
  emAndamento,
  exibicaoDoSaldo,
  fixarHoje,
  largura,
  larguraDaParte,
  percentualConsumo,
  percentualInteiro,
  prazoDecorrido,
  RELOGIO,
} from './situacao-os';

describe('exibicaoDoSaldo', () => {
  it('OS ativa mostra o saldo em destaque', () => {
    const e = exibicaoDoSaldo('ativa', '40.000000', '100.000000');
    expect(e.saldo).toBe('40,00 h');
    expect(e.apoio).toBeNull();
    expect(e.devolvidas).toBeNull();
    expect(e.descricao).toBe('Saldo de 40,00 h de 100,00 h');
    expect(e.saldoSecundario).toBe(false);
  });

  it('OS concluída mostra o saldo em tom secundário', () => {
    const e = exibicaoDoSaldo('concluida', '10.000000', '100.000000');
    expect(e.saldo).toBe('10,00 h');
    expect(e.saldoSecundario).toBe(true);
  });

  it('OS cancelada troca o saldo por traço e diz quantas horas voltaram ao contrato', () => {
    const e = exibicaoDoSaldo('cancelada', '140.000000', '140.000000');
    expect(e.saldo).toBe('—');
    expect(e.apoio).toBe('Horas devolvidas ao contrato');
    expect(e.devolvidas).toBe('140,00 h');
    expect(e.descricao).toBe('OS cancelada: 140,00 h devolvidas ao contrato');
    expect(e.saldoSecundario).toBe(true);
  });
});

describe('emAndamento', () => {
  it('só ativa e suspensa estão em andamento', () => {
    expect(emAndamento('ativa')).toBe(true);
    expect(emAndamento('suspensa')).toBe(true);
    expect(emAndamento('concluida')).toBe(false);
    expect(emAndamento('cancelada')).toBe(false);
  });
});

describe('percentualInteiro', () => {
  it('trunca o percentual no inteiro, sem ponto flutuante', () => {
    expect(percentualInteiro('29.000000', '100.000000')).toBe(29);
    expect(percentualInteiro('84.600000', '100.000000')).toBe(84);
    expect(percentualInteiro('169.990000', '200.000000')).toBe(84);
    expect(percentualInteiro('170.000000', '200.000000')).toBe(85);
    expect(percentualInteiro('2.550000', '3.000000')).toBe(85);
    expect(percentualInteiro('2.030000', '2.900000')).toBe(70);
  });

  it('passa de 100 quando a parte excede o total', () => {
    expect(percentualInteiro('165.000000', '150.000000')).toBe(110);
  });

  it('serve também para reais', () => {
    expect(percentualInteiro('14000.00', '200000.00')).toBe(7);
  });

  it('dá 0 com total 0 ou parte negativa', () => {
    expect(percentualInteiro('10.000000', '0.000000')).toBe(0);
    expect(percentualInteiro('-5.000000', '100.000000')).toBe(0);
  });

  it('nunca escreve 84% quando o alerta já é crítico', () => {
    for (const [consumidas, totais] of [
      ['2.550000', '3.000000'],
      ['85.000000', '100.000000'],
      ['127.500000', '150.000000'],
      ['108.162500', '127.250000'],
    ]) {
      expect(alertaDeConsumo('ativa', consumidas, totais)).toBe('critico');
      expect(percentualInteiro(consumidas, totais)).toBeGreaterThanOrEqual(85);
    }
  });
});

describe('percentualConsumo e largura (só desenho)', () => {
  it('percentualConsumo devolve a parte com fração e passa de 100 quando excede', () => {
    expect(percentualConsumo('122.500000', '340.000000')).toBeCloseTo(36.03, 2);
    expect(percentualConsumo('150', '100')).toBe(150);
    expect(percentualConsumo('10.000000', '0.000000')).toBe(0);
  });

  it('largura limita de 0% a 100%, com até duas casas', () => {
    expect(largura(31.8125)).toBe('31.81%');
    expect(largura(150)).toBe('100%');
    expect(largura(-5)).toBe('0%');
    expect(largura(Number.NaN)).toBe('0%');
    expect(larguraDaParte('7.250000', '120.000000')).toBe('6.04%');
    expect(larguraDaParte('10', '0')).toBe('0%');
  });
});

describe('alertaDeConsumo (RN-22)', () => {
  it('não alerta abaixo de 70%', () => {
    expect(alertaDeConsumo('ativa', '0.000000', '127.250000')).toBeNull();
    expect(alertaDeConsumo('ativa', '69.990000', '100.000000')).toBeNull();
  });

  it('pede atenção a partir de 70%, inclusive', () => {
    expect(alertaDeConsumo('ativa', '70.000000', '100.000000')).toBe('atencao');
    expect(alertaDeConsumo('ativa', '105.000000', '150.000000')).toBe('atencao');
    expect(alertaDeConsumo('ativa', '64.000000', '80.000000')).toBe('atencao');
    expect(alertaDeConsumo('ativa', '84.990000', '100.000000')).toBe('atencao');
  });

  it('é crítico a partir de 85%, inclusive, e acima de 100%', () => {
    expect(alertaDeConsumo('ativa', '85.000000', '100.000000')).toBe('critico');
    expect(alertaDeConsumo('ativa', '127.500000', '150.000000')).toBe('critico');
    expect(alertaDeConsumo('ativa', '196.000000', '200.000000')).toBe('critico');
    expect(alertaDeConsumo('ativa', '210.000000', '200.000000')).toBe('critico');
  });

  it('acerta os limites exatos que o ponto flutuante erra', () => {
    // 2,55 * 100 = 254,99999999999997 < 3 * 85 em ponto flutuante.
    expect(2.55 * 100 < 3 * 85).toBe(true);
    expect(alertaDeConsumo('ativa', '2.550000', '3.000000')).toBe('critico');
    // 2,03 * 100 = 202,99999999999997 < 2,9 * 70 em ponto flutuante.
    expect(2.03 * 100 < 2.9 * 70).toBe(true);
    expect(alertaDeConsumo('ativa', '2.030000', '2.900000')).toBe('atencao');
  });

  it('só a OS ativa alerta: suspensa, concluída e cancelada não, mesmo com 90%', () => {
    expect(alertaDeConsumo('ativa', '90.000000', '100.000000')).toBe('critico');
    expect(alertaDeConsumo('suspensa', '90.000000', '100.000000')).toBeNull();
    expect(alertaDeConsumo('concluida', '90.000000', '100.000000')).toBeNull();
    expect(alertaDeConsumo('cancelada', '90.000000', '100.000000')).toBeNull();
  });

  it('aceita outro limite de atenção', () => {
    expect(alertaDeConsumo('ativa', '60.000000', '100.000000', 60)).toBe('atencao');
    expect(alertaDeConsumo('ativa', '59.999999', '100.000000', 60)).toBeNull();
  });

  it('não alerta quando o total é 0', () => {
    expect(alertaDeConsumo('ativa', '10.000000', '0.000000')).toBeNull();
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
  it('conta hoje como decorrido: 324 de 334 dias em 21/12, coerente com 10 dias para o fim', () => {
    const p = prazoDecorrido('2026-02-01', '2026-12-31', '2026-12-21');
    expect(p).toEqual({ dias: 324, total: 334, percentual: 97, largura: '97.01%' });
    expect(p.total - p.dias).toBe(diasParaOFim('2026-12-31', '2026-12-21'));
  });

  it('total - dias é igual aos dias para o fim em qualquer dia da vigência', () => {
    for (const hoje of ['2026-02-01', '2026-02-02', '2026-07-15', '2026-12-30', '2026-12-31']) {
      const p = prazoDecorrido('2026-02-01', '2026-12-31', hoje);
      expect(p.total - p.dias).toBe(diasParaOFim('2026-12-31', hoje));
    }
  });

  it('no primeiro dia já conta 1', () => {
    expect(prazoDecorrido('2026-02-01', '2026-12-31', '2026-02-01').dias).toBe(1);
  });

  it('no próprio dia do fim, 334 de 334, 100%', () => {
    expect(prazoDecorrido('2026-02-01', '2026-12-31', '2026-12-31')).toEqual({
      dias: 334,
      total: 334,
      percentual: 100,
      largura: '100%',
    });
  });

  it('é zero antes do início', () => {
    expect(prazoDecorrido('2026-02-01', '2026-12-31', '2026-01-15')).toEqual({
      dias: 0,
      total: 334,
      percentual: 0,
      largura: '0%',
    });
  });

  it('para no total depois do fim', () => {
    expect(prazoDecorrido('2026-01-01', '2026-06-30', '2026-12-21')).toEqual({
      dias: 181,
      total: 181,
      percentual: 100,
      largura: '100%',
    });
  });

  it('vigência de um dia, no próprio dia: 1 de 1', () => {
    expect(prazoDecorrido('2026-12-21', '2026-12-21', '2026-12-21')).toEqual({
      dias: 1,
      total: 1,
      percentual: 100,
      largura: '100%',
    });
  });

  it('trunca o percentual: 112 de 365 dias é 30%', () => {
    const p = prazoDecorrido('2026-09-01', '2027-08-31', '2026-12-21');
    expect([p.dias, p.total, p.percentual, p.largura]).toEqual([112, 365, 30, '30.68%']);
  });
});

describe('RELOGIO', () => {
  afterEach(() => vi.useRealTimers());

  it('dataLocalIso escreve a data local em YYYY-MM-DD', () => {
    expect(dataLocalIso(new Date('2026-12-22T01:59:00-03:00'))).toBe('2026-12-22');
    expect(dataLocalIso(new Date('2027-01-05T00:00:00-03:00'))).toBe('2027-01-05');
  });

  it('dataLocalIso usa o fuso de São Paulo, não o do navegador', () => {
    expect(dataLocalIso(new Date('2026-12-23T02:00:00Z'))).toBe('2026-12-22');
    expect(dataLocalIso(new Date('2026-12-23T03:00:00Z'))).toBe('2026-12-23');
  });

  it('o relógio padrão devolve a data local de hoje', () => {
    expect(TestBed.inject(RELOGIO).hoje()).toBe(dataLocalIso(new Date()));
  });

  it('o relógio padrão vira o dia à meia-noite, sem recarregar a página', () => {
    vi.useFakeTimers({ now: new Date('2026-12-21T23:59:30-03:00') });
    const relogio = TestBed.inject(RELOGIO);
    expect(relogio.hoje()).toBe('2026-12-21');
    vi.advanceTimersByTime(29_000);
    expect(relogio.hoje()).toBe('2026-12-21');
    vi.advanceTimersByTime(2_000);
    expect(relogio.hoje()).toBe('2026-12-22');
    // E segue virando nos dias seguintes.
    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect(relogio.hoje()).toBe('2026-12-23');
  });

  it('confere a data quando a aba volta a ficar visível', () => {
    vi.useFakeTimers({ now: new Date('2026-12-21T10:00:00-03:00') });
    const relogio = TestBed.inject(RELOGIO);
    expect(relogio.hoje()).toBe('2026-12-21');
    // O computador dormiu: o relógio do sistema andou sem o temporizador disparar.
    vi.setSystemTime(new Date('2026-12-23T08:00:00-03:00'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(relogio.hoje()).toBe('2026-12-23');
  });

  it('fixarHoje fixa a data, para telas e testes', () => {
    TestBed.configureTestingModule({ providers: [fixarHoje('2026-12-21')] });
    expect(TestBed.inject(RELOGIO).hoje()).toBe('2026-12-21');
  });
});
