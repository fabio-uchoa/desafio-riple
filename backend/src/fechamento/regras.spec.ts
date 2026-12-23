import { describe, expect, it } from 'vitest';
import { consolidar, nomeDoPeriodo } from './regras.js';

describe('nomeDoPeriodo', () => {
  it('leva o nome do mês em que termina, não do mês em que começa', () => {
    expect(nomeDoPeriodo('2026-12-20')).toBe('dezembro de 2026');
    expect(nomeDoPeriodo('2027-01-20')).toBe('janeiro de 2027');
    expect(nomeDoPeriodo('2026-03-20')).toBe('março de 2026');
  });
});

describe('consolidar', () => {
  const ALFA = { id: 'f1', razaoSocial: 'Alfa' };
  const GAMA = { id: 'f2', razaoSocial: 'Gama' };
  const os = (
    fornecedor: typeof ALFA,
    minutos: number,
    valor: string,
    pendentes = 0,
    fechada = false,
  ) => ({
    fornecedor,
    minutos,
    valor,
    pendentes,
    fechamento: fechada ? { por: 'Ana Souza', em: '2026-12-22' } : null,
  });

  it('soma o fechado à parte do que ainda está em aberto, por fornecedor', () => {
    expect(
      consolidar([
        os(GAMA, 480, '680.00', 2),
        os(ALFA, 5760, '9600.00', 0, true),
        os(ALFA, 60, '100.00', 1),
        os(ALFA, 30, '50.10', 0, true),
      ]),
    ).toEqual({
      fornecedores: [
        {
          fornecedor: ALFA,
          ordens: 3,
          fechadas: 2,
          minutos: 5790,
          valor: '9650.10',
          emAberto: { minutos: 60, valor: '100.00', pendentes: 1 },
        },
        {
          fornecedor: GAMA,
          ordens: 1,
          fechadas: 0,
          minutos: 0,
          valor: '0.00',
          emAberto: { minutos: 480, valor: '680.00', pendentes: 2 },
        },
      ],
      total: {
        ordens: 4,
        fechadas: 2,
        minutos: 5790,
        valor: '9650.10',
        emAberto: { minutos: 540, valor: '780.00', pendentes: 3 },
      },
    });
  });

  it('soma centavos sem erro de ponto flutuante, mesmo com valores grandes', () => {
    const { total } = consolidar([
      os(ALFA, 1, '0.10', 0, true),
      os(ALFA, 1, '0.20', 0, true),
      os(GAMA, 1, '999999999999.99', 0, true),
    ]);
    expect(total.valor).toBe('1000000000000.29');
  });

  it('põe os fornecedores em ordem alfabética, sem separar os acentuados', () => {
    const nomes = ['Zeta', 'Ômega', 'Alfa', 'Pi'];
    const { fornecedores } = consolidar(
      nomes.map((razaoSocial) =>
        os({ id: razaoSocial, razaoSocial }, 0, '0.00'),
      ),
    );
    expect(fornecedores.map((f) => f.fornecedor.razaoSocial)).toEqual([
      'Alfa',
      'Ômega',
      'Pi',
      'Zeta',
    ]);
  });

  it('sem OS, fica tudo zerado', () => {
    expect(consolidar([])).toEqual({
      fornecedores: [],
      total: {
        ordens: 0,
        fechadas: 0,
        minutos: 0,
        valor: '0.00',
        emAberto: { minutos: 0, valor: '0.00', pendentes: 0 },
      },
    });
  });
});
