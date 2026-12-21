import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { semear } from '../src/database/seed.js';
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
    await semear(ds);

    const itens = await ds.query(
      `SELECT count(*)::int AS n FROM itens_contrato i
         JOIN contratos c ON c.id = i.contrato_id WHERE c.numero = $1`,
      ['0001'],
    );
    expect(itens[0].n).toBe(3);

    const esps = await ds.query(
      `SELECT count(*)::int AS n FROM projetos_esps pe
         JOIN projetos p ON p.id = pe.projeto_id WHERE p.codigo = $1`,
      ['PRJ-001'],
    );
    expect(esps[0].n).toBe(2);

    const soma = await ds.query(
      `SELECT sum(valor_total)::text AS total FROM esps`,
    );
    expect(soma[0].total).toBe('250000.00');

    const os = await ds.query(`SELECT count(*)::int AS n FROM ordens_servico`);
    expect(os[0].n).toBe(0);
  });

  it('semear é idempotente', async () => {
    await semear(ds);
    await semear(ds);

    const fornecedores = await ds.query(
      `SELECT count(*)::int AS n FROM fornecedores`,
    );
    expect(fornecedores[0].n).toBe(2);
  });
});
