import { exibicaoDoSaldo, larguraDoSaldo } from './situacao-os';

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
