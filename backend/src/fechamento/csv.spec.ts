import { describe, expect, it } from 'vitest';
import { csvDoFechamento, type LinhaExportada } from './csv.js';

const PERIODO = {
  nome: 'dezembro de 2026',
  inicio: '2026-11-21',
  fim: '2026-12-20',
};
const LINHA: LinhaExportada = {
  numero: '2/2026',
  projeto: 'PRJ-001 Portal de Serviços',
  fornecedor: 'Alfa Sistemas Ltda',
  perfil: 'Analista de Sistemas',
  valorUnitario: '100.00',
  minutos: 5765,
  valor: '9608.33',
  fechadoPor: 'Ana Souza',
  fechadoEm: '2026-12-23',
};
const linhas = (csv: string) => csv.split('\r\n');

describe('csvDoFechamento', () => {
  it('sai pronto para o Excel em português: BOM, ponto e vírgula e vírgula decimal', () => {
    const csv = csvDoFechamento(PERIODO, [LINHA]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(linhas(csv.slice(1))).toEqual([
      'Período;Início;Fim;OS;Projeto;Fornecedor;Perfil;Valor da hora (R$);Horas;Minutos;Valor (R$);Fechada por;Fechada em',
      'dezembro de 2026;21/11/2026;20/12/2026;OS 2/2026;PRJ-001 Portal de Serviços;Alfa Sistemas Ltda;Analista de Sistemas;100,00;96:05;5765;9608,33;Ana Souza;23/12/2026',
      '',
    ]);
  });

  it('a OS fechada sem horas sai com zero, sem perfil nem preço', () => {
    const vazia = {
      ...LINHA,
      perfil: null,
      valorUnitario: null,
      minutos: 0,
      valor: '0.00',
    };
    expect(linhas(csvDoFechamento(PERIODO, [vazia]))[1]).toContain(
      ';Alfa Sistemas Ltda;;;0:00;0;0,00;Ana Souza;',
    );
  });

  it('põe entre aspas o texto com separador, aspas ou quebra de linha', () => {
    const [, linha] = csvDoFechamento(PERIODO, [
      { ...LINHA, projeto: 'A;B', fornecedor: 'Dita "Alfa"' },
    ]).split('\r\n');
    expect(linha).toContain(';"A;B";"Dita ""Alfa""";');
    expect(
      csvDoFechamento(PERIODO, [{ ...LINHA, perfil: 'um\ndois' }]),
    ).toContain(';"um\ndois";');
  });

  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', ' =1'])(
    'não deixa a planilha ler %j como fórmula',
    (perfil) => {
      expect(csvDoFechamento(PERIODO, [{ ...LINHA, perfil }])).toContain(
        `;'${perfil};`,
      );
    },
  );
});
