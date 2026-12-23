import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { paginasDe, textoDoPdf } from '../../test/helpers/pdf.js';
import type { ItemNoPeriodo } from '../fechamento/fechamento.service.js';
import {
  relatorioDeHoras,
  termoDeAceite,
  type DadosDoPeriodo,
  type Termo,
} from './modelos.js';
import { GeradorDePdf } from './pdf.js';

const AGORA = '23/12/2026 às 12:30';
const OS: DadosDoPeriodo = {
  os: { id: 'os-2', numero: '2/2026' },
  periodo: {
    id: 'p-12',
    nome: 'dezembro de 2026',
    inicio: '2026-11-21',
    fim: '2026-12-20',
  },
  projeto: 'PRJ-001 Portal de Serviços',
  cliente: 'Secretaria Fictícia',
  contrato: '0001/2026',
  fornecedor: 'Alfa Sistemas Ltda',
  unidade: 'Gerência de Sistemas',
  processoSei: '359.00000002/2026-22',
  fechamento: {
    id: 'f-1',
    minutos: 5775,
    valor: '10125.50',
    por: 'Ana Souza',
    em: '2026-12-23',
    hora: '12:05',
  },
};
const item = (perfil: string, pessoas: [string, number][]): ItemNoPeriodo => ({
  itemOsId: perfil,
  perfil,
  valorUnitario: '105.20',
  minutos: pessoas.reduce((soma, [, m]) => soma + m, 0),
  valor: '10125.50',
  pessoas: pessoas.map(([nome, minutos]) => ({ id: nome, nome, minutos })),
});
const TERMO: Termo = {
  versao: 1,
  tipo: 'total',
  dataEmissao: '2026-12-23',
  dataEntrega: '2026-12-20',
  objeto: 'Análise e desenvolvimento do Portal de Serviços.',
  entregas: 'Telas de cadastro.\nDuas APIs.',
  indiceAtraso: null,
  local: 'São Paulo',
  emitidoPor: 'Ana Souza',
  emitidoEm: '2026-12-23',
  assinadoPor: null,
  assinadoEm: null,
  assinadoHora: null,
};

describe('relatório de horas', () => {
  const texto = (itens: ItemNoPeriodo[]) =>
    textoDoPdf(relatorioDeHoras(OS, itens, AGORA));

  it('traz os dados da OS, quem fechou e os totais', () => {
    const t = texto([item('Analista', [['Carla Dias', 5775]])]);
    for (const trecho of [
      'OS 2/2026, dezembro de 2026',
      '21/11/2026 a 20/12/2026',
      'Alfa Sistemas Ltda',
      '0001/2026',
      'PRJ-001 Portal de Serviços',
      'Secretaria Fictícia',
      'Gerência de Sistemas',
      '359.00000002/2026-22',
      'Ana Souza, em 23/12/2026 às 12:05',
      '96:15',
      'R$ 105,20',
      'R$ 10.125,50',
      `HORAS-2/2026-12/2026, gerado em ${AGORA}`,
      'Página 1 de 1',
    ]) {
      expect(t).toContain(trecho);
    }
  });

  it('agrupa as pessoas embaixo do perfil, e a linha do total fecha a tabela', () => {
    const t = texto([
      item('Analista', [
        ['Bruno Lima', 480],
        ['Carla Dias', 61],
      ]),
      item('Desenvolvedor', [['Bruno Lima', 60]]),
    ]);
    const ordem = [
      'Analista',
      'Bruno Lima',
      '8:00',
      'Carla Dias',
      '1:01',
      'Desenvolvedor',
      'Bruno Lima',
      '1:00',
      'Total do período',
    ];
    let de = 0;
    for (const trecho of ordem) {
      const em = t.indexOf(trecho, de);
      expect(em, trecho).toBeGreaterThanOrEqual(de);
      de = em + trecho.length;
    }
  });

  it('sem horas, diz isso no lugar da tabela', () => {
    expect(texto([])).toContain('Nenhuma hora aprovada neste período.');
  });

  it('com muita gente, passa para outras páginas e numera cada uma', async () => {
    const pessoas = Array.from({ length: 120 }, (_, i): [string, number] => [
      `Pessoa ${i + 1}`,
      60,
    ]);
    const pdf = await new GeradorDePdf().gerar(
      relatorioDeHoras(OS, [item('Analista', pessoas)], AGORA),
    );
    expect(paginasDe(pdf)).toBeGreaterThan(2);
  });
});

describe('termo de aceite', () => {
  const texto = (mudanca: Partial<Termo> = {}) =>
    textoDoPdf(termoDeAceite(OS, { ...TERMO, ...mudanca }, AGORA));

  it('traz as horas e o valor do fechamento, quem emitiu e o código', () => {
    const t = texto();
    for (const trecho of [
      'Aceite total',
      'aceita os serviços',
      '96:15',
      'R$ 10.125,50',
      TERMO.objeto,
      TERMO.entregas,
      'Sem atraso',
      'São Paulo, 23 de dezembro de 2026',
      'Ana Souza',
      'Ainda sem assinatura.',
      'TA-2/2026-12/2026, versão 1',
    ]) {
      expect(t).toContain(trecho);
    }
  });

  it('o aceite parcial é dito no título e no texto', () => {
    const t = texto({ tipo: 'parcial' });
    expect(t).toContain('Aceite parcial');
    expect(t).toContain('aceita em parte os serviços');
    expect(t).not.toContain('Aceite total');
  });

  it('o índice de atraso aparece sem mudar o valor, e acima de 10% lembra as penalidades', () => {
    const dez = texto({ indiceAtraso: '10.00' });
    expect(dez).toContain('10,00%');
    expect(dez).toContain('R$ 10.125,50');
    expect(dez).not.toContain('penalidades');
    expect(texto({ indiceAtraso: '10.01' })).toContain('penalidades');
  });

  it('assinado, traz quem assinou no lugar de quem emitiu, e quando', () => {
    const t = texto({
      assinadoPor: 'Diego Alves',
      assinadoEm: '2026-12-24',
      assinadoHora: '09:10',
    });
    expect(t).toContain('Diego Alves');
    expect(t).toContain('Assinado no sistema em 24/12/2026 às 09:10.');
    expect(t).not.toContain('Ana Souza');
    expect(t).not.toContain('sem assinatura');
  });

  it('o dia 1 sai como 1º na data por extenso', () => {
    expect(texto({ dataEmissao: '2027-01-01' })).toContain(
      'São Paulo, 1º de janeiro de 2027',
    );
  });
});

describe('gerador de PDF', () => {
  it('não lê outros arquivos do servidor nem endereços', async () => {
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const arquivo = join(mkdtempSync(join(tmpdir(), 'pdf-')), 'imagem.png');
    writeFileSync(arquivo, Buffer.from(png, 'base64'));
    const gerar = (image: string) =>
      new GeradorDePdf().gerar({ content: [{ image }] });

    // A imagem é válida: o que impede a leitura é a política, não o formato.
    await expect(gerar(`data:image/png;base64,${png}`)).resolves.toBeDefined();
    await expect(gerar(arquivo)).rejects.toThrow(/denied/i);
    await expect(gerar('http://127.0.0.1:9/a.png')).rejects.toThrow(/denied/i);
  });
});
