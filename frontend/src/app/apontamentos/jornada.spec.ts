import { calcularJornada, contaDaJornada } from './jornada';

describe('calcularJornada', () => {
  it('acima de 6 h desconta 1 h de almoço', () => {
    expect(calcularJornada('08:00', '17:00')).toEqual({ bruto: 540, almoco: 60, minutos: 480 });
    expect(calcularJornada('08:00', '14:01')).toEqual({ bruto: 361, almoco: 60, minutos: 301 });
  });

  it('6 h exatas não têm desconto', () => {
    expect(calcularJornada('08:00', '14:00')).toEqual({ bruto: 360, almoco: 0, minutos: 360 });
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
