import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { semearComOrdens } from '../src/database/seed.js';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';

describe('Dados de exemplo (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;

  beforeAll(async () => {
    app = await criarApp();
    ds = app.get(DataSource);
  });

  beforeEach(async () => {
    await limparBanco(ds);
  });

  afterAll(async () => {
    await app.close();
  });

  it('semear cria a cadeia de exemplo', async () => {
    await semearComOrdens(ds);

    const itens = await ds.query(
      `SELECT count(*)::int AS n FROM itens_contrato i
         JOIN contratos c ON c.id = i.contrato_id WHERE c.numero = $1`,
      ['0001'],
    );
    expect(itens[0].n).toBe(3);

    const gama = await ds.query(
      `SELECT count(*)::int AS n FROM itens_contrato i
         JOIN contratos c ON c.id = i.contrato_id WHERE c.numero = $1`,
      ['0003'],
    );
    expect(gama[0].n).toBe(2);

    const fornecedores = await ds.query(
      `SELECT count(*)::int AS n FROM fornecedores WHERE ativo`,
    );
    expect(fornecedores[0].n).toBe(2);

    const esps = await ds.query(
      `SELECT count(*)::int AS n FROM projetos_esps pe
         JOIN projetos p ON p.id = pe.projeto_id WHERE p.codigo = $1`,
      ['PRJ-001'],
    );
    expect(esps[0].n).toBe(2);

    const esps2 = await ds.query(
      `SELECT count(*)::int AS n FROM projetos_esps pe
         JOIN projetos p ON p.id = pe.projeto_id WHERE p.codigo = $1`,
      ['PRJ-002'],
    );
    expect(esps2[0].n).toBe(1);

    const soma = await ds.query(
      `SELECT sum(valor_total)::text AS total FROM esps`,
    );
    expect(soma[0].total).toBe('370000.00');
  });

  async function resumo() {
    const q = async (sql: string) => (await ds.query(sql)) as never[];
    return {
      os: await q(`SELECT count(*)::int AS n FROM ordens_servico`),
      situacoes: await q(
        `SELECT situacao, count(*)::int AS n FROM ordens_servico GROUP BY situacao ORDER BY situacao`,
      ),
      esps: await q(
        `SELECT numero, valor_comprometido::text AS v FROM esps ORDER BY numero`,
      ),
      alocacoes: await q(`SELECT count(*)::int AS n FROM alocacoes`),
      fornecedores: await q(`SELECT count(*)::int AS n FROM fornecedores`),
    };
  }

  it('semear cria as seis OS pelas regras da API', async () => {
    await semearComOrdens(ds);
    const r = await resumo();
    expect(r.os).toEqual([{ n: 6 }]);
    expect(r.situacoes).toEqual([
      { situacao: 'ativa', n: 3 },
      { situacao: 'cancelada', n: 1 },
      { situacao: 'concluida', n: 1 },
      { situacao: 'suspensa', n: 1 },
    ]);
    expect(r.esps).toEqual([
      { numero: 'ESP-001', v: '33380.00' },
      { numero: 'ESP-002', v: '0.00' },
      { numero: 'ESP-003', v: '48900.00' },
    ]);
    expect(r.alocacoes).toEqual([{ n: 3 }]);
  });

  it('semear é idempotente', async () => {
    await semearComOrdens(ds);
    const primeira = await resumo();
    await semearComOrdens(ds);

    expect(await resumo()).toEqual(primeira);
    expect(primeira.fornecedores).toEqual([{ n: 3 }]);
  });

  it('papéis das pessoas', async () => {
    await semearComOrdens(ds);
    const linhas: { nome: string; papel: string }[] = await ds.query(
      `SELECT nome, papel FROM pessoas ORDER BY nome`,
    );
    expect(linhas).toEqual([
      { nome: 'Ana Souza', papel: 'gestor' },
      { nome: 'Bruno Lima', papel: 'alocada' },
      { nome: 'Carla Dias', papel: 'alocada' },
      { nome: 'Diego Alves', papel: 'gestor' },
    ]);
  });
});
