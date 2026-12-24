import { describe, expect, it } from 'vitest';
import {
  almocoDoDia,
  calcularJornada,
  formatarDataBr,
  formatarHorario,
  formatarMinutos,
  LIMITE_MINUTOS_DIA,
  type Bloco,
} from './regras.js';

const h = (entrada: string, saida: string, almoco = 0): Bloco => ({
  entrada,
  saida,
  almoco,
});

describe('calcularJornada', () => {
  it('08:00 às 17:00 desconta 1 h de almoço e dá 8 h', () => {
    expect(calcularJornada(h('08:00', '17:00'))).toEqual({
      bruto: 540,
      almoco: 60,
      minutos: 480,
    });
  });

  it('6 h exatas não têm desconto e 6 h 01 têm', () => {
    expect(calcularJornada(h('08:00', '14:00'))).toMatchObject({ almoco: 0 });
    expect(calcularJornada(h('08:00', '14:01'))).toEqual({
      bruto: 361,
      almoco: 60,
      minutos: 301,
    });
  });

  it('a saída menor que a entrada é no dia seguinte', () => {
    expect(calcularJornada(h('22:00', '02:00'))).toEqual({
      bruto: 240,
      almoco: 0,
      minutos: 240,
    });
    expect(calcularJornada(h('20:00', '05:00'))).toMatchObject({
      almoco: 60,
      minutos: 480,
    });
    // 18h às 21h e 22h às 02h: 7 h no dia, com 1 h de intervalo.
    expect(
      calcularJornada(h('18:00', '21:00'), [h('22:00', '02:00')]),
    ).toMatchObject({ almoco: 0 });
    expect(
      calcularJornada(h('22:00', '02:00'), [h('18:00', '22:00')]),
    ).toMatchObject({ almoco: 60 });
  });

  it('blocos seguidos que passam de 6 h: o segundo leva o desconto do dia', () => {
    // 8h às 12h e 12h às 17h: 4 h + 4 h = 8 h.
    expect(calcularJornada(h('12:00', '17:00'), [h('08:00', '12:00')])).toEqual(
      { bruto: 300, almoco: 60, minutos: 240 },
    );
  });

  it('com o intervalo já deixado, não desconta de novo', () => {
    // 8h às 12h e 13h às 17h: 4 h + 4 h = 8 h.
    expect(calcularJornada(h('13:00', '17:00'), [h('08:00', '12:00')])).toEqual(
      { bruto: 240, almoco: 0, minutos: 240 },
    );
  });

  it('o desconto é um só por dia', () => {
    expect(
      calcularJornada(h('18:00', '20:00'), [h('08:00', '18:00', 60)]),
    ).toMatchObject({ almoco: 0, minutos: 120 });
  });

  it('preencher o intervalo que servia de almoço traz o desconto', () => {
    const dia = [h('08:00', '12:00'), h('14:00', '17:00')];
    expect(calcularJornada(h('12:00', '14:00'), dia)).toMatchObject({
      almoco: 60,
      minutos: 60,
    });
  });
});

describe('almocoDoDia', () => {
  it('até 6 h somadas, nenhum', () => {
    expect(almocoDoDia([])).toBe(0);
    expect(almocoDoDia([h('08:00', '11:00'), h('11:00', '14:00')])).toBe(0);
  });

  it('com menos de 1 h de intervalo, desconta só o que falta', () => {
    expect(almocoDoDia([h('08:00', '12:00'), h('12:40', '17:00')])).toBe(20);
  });

  it('vale o maior intervalo, em qualquer ordem', () => {
    expect(
      almocoDoDia([
        h('14:00', '17:00'),
        h('08:00', '10:00'),
        h('10:15', '13:15'),
      ]),
    ).toBe(15);
  });

  it('o lançamento que sozinho passa de 6 h não teve intervalo', () => {
    expect(almocoDoDia([h('08:00', '15:00'), h('18:00', '19:00')])).toBe(60);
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

describe('formatarHorario', () => {
  it('diz quando a saída é no dia seguinte', () => {
    expect(formatarHorario(h('08:00', '17:00'))).toBe('08:00 às 17:00');
    expect(formatarHorario(h('22:00', '02:00'))).toBe(
      '22:00 às 02:00 do dia seguinte',
    );
  });
});
