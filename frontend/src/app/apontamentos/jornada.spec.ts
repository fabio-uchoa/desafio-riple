import { calcularJornada, contaDaJornada, fraseDoAlmoco } from './jornada';

describe('calcularJornada', () => {
  it('acima de 6 h desconta 1 h de almoço', () => {
    expect(calcularJornada('08:00', '17:00')).toEqual({ bruto: 540, almoco: 60, minutos: 480 });
    expect(calcularJornada('08:00', '14:01')).toEqual({ bruto: 361, almoco: 60, minutos: 301 });
  });

  it('6 h exatas não têm desconto', () => {
    expect(calcularJornada('08:00', '14:00')).toEqual({ bruto: 360, almoco: 0, minutos: 360 });
  });

  it('blocos seguidos que passam de 6 h: 8h às 12h e 12h às 17h dão 8 h', () => {
    const manha = [{ entrada: '08:00', saida: '12:00', almoco: 0 }];
    expect(calcularJornada('12:00', '17:00', manha)).toEqual({
      bruto: 300,
      almoco: 60,
      minutos: 240,
    });
    // Com o intervalo já deixado, não desconta de novo.
    expect(calcularJornada('13:00', '17:00', manha)).toMatchObject({ almoco: 0, minutos: 240 });
    // Com menos de 1 h de intervalo, só o que falta.
    expect(calcularJornada('12:40', '17:00', manha)).toMatchObject({ almoco: 20, minutos: 240 });
  });

  it('o que outro lançamento do dia já descontou não se desconta de novo', () => {
    const dia = [{ entrada: '08:00', saida: '17:00', almoco: 60 }];
    expect(calcularJornada('17:00', '19:00', dia)).toMatchObject({ almoco: 0, minutos: 120 });
  });

  it('nunca mostra horas negativas', () => {
    const dia = [
      { entrada: '08:00', saida: '12:00', almoco: 0 },
      { entrada: '12:30', saida: '17:00', almoco: 0 },
    ];
    expect(calcularJornada('12:00', '12:30', dia)).toEqual({ bruto: 30, almoco: 60, minutos: 0 });
  });

  it('dá null sem os dois horários ou com a saída até a entrada', () => {
    expect(calcularJornada('', '17:00')).toBeNull();
    expect(calcularJornada('08:00', '')).toBeNull();
    expect(calcularJornada('09:00', '09:00')).toBeNull();
    expect(calcularJornada('22:00', '02:00')).toBeNull();
  });
});

describe('contaDaJornada', () => {
  it('escreve a conta com o almoço', () => {
    expect(contaDaJornada({ bruto: 540, almoco: 60, minutos: 480 })).toBe(
      '9:00 menos 1:00 de almoço = 8:00',
    );
  });

  it('sem desconto, diz só as horas', () => {
    expect(contaDaJornada({ bruto: 360, almoco: 0, minutos: 360 })).toBe(
      '6:00, sem desconto de almoço',
    );
  });
});

describe('fraseDoAlmoco', () => {
  it('só aparece com desconto', () => {
    expect(fraseDoAlmoco(60)).toBe('menos 1:00 de almoço');
    expect(fraseDoAlmoco(20)).toBe('menos 0:20 de almoço');
    expect(fraseDoAlmoco(0)).toBeNull();
  });
});
