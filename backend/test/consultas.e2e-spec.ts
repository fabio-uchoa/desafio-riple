import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { semear } from '../src/database/seed.js';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';

describe('Consultas de apoio (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;

  beforeAll(async () => {
    app = await criarApp();
    ds = app.get(DataSource);
  });

  beforeEach(async () => {
    await limparBanco(ds);
    await semear(ds);
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/contratos traz 3 contratos com horas disponíveis', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/contratos')
      .expect(200);
    expect(res.body).toHaveLength(3);
    const itens = res.body
      .filter((c: { numero: string }) => c.numero === '0001')
      .flatMap((c: { itens: unknown[] }) => c.itens);
    const dev = itens.find(
      (i: { perfil: string }) => i.perfil === 'Desenvolvedor',
    );
    expect(dev.horasDisponiveis).toBe('2000.000000');
    expect(res.body[0].fornecedor).toEqual({
      id: expect.any(String),
      razaoSocial: expect.any(String),
      ativo: expect.any(Boolean),
    });
  });

  it('horas de OS canceladas voltam a ficar disponíveis', async () => {
    const [item] = await ds.query(
      `SELECT i.id, c.id AS contrato_id FROM itens_contrato i
         JOIN contratos c ON c.id = i.contrato_id WHERE i.perfil = 'Desenvolvedor' AND c.numero = '0001'`,
    );
    const [{ projeto_id, esp_id, unidade_id }] = await ds.query(
      `SELECT p.id AS projeto_id, pe.esp_id, (SELECT id FROM unidades LIMIT 1) AS unidade_id
         FROM projetos p JOIN projetos_esps pe ON pe.projeto_id = p.id LIMIT 1`,
    );
    const criar = async (numero: string, situacao: string) => {
      const [os] = await ds.query(
        `INSERT INTO ordens_servico (numero, processo_sei, contrato_id, projeto_id, esp_id, unidade_id, vigencia_inicio, vigencia_fim, situacao)
         SELECT $1, '359.00000001/2026-01', c.id, $2, $3, $4, c.vigencia_inicio, c.vigencia_fim, $5
           FROM contratos c WHERE c.id = $6 RETURNING id`,
        [numero, projeto_id, esp_id, unidade_id, situacao, item.contrato_id],
      );
      await ds.query(
        `INSERT INTO itens_os (os_id, item_contrato_id, horas, valor_unitario) VALUES ($1, $2, 100.5, 10)`,
        [os.id, item.id],
      );
    };
    await criar('1/2026', 'ativa');
    await criar('2/2026', 'cancelada');
    const res = await request(app.getHttpServer())
      .get('/api/contratos')
      .expect(200);
    const dev = res.body
      .flatMap((c: { itens: unknown[] }) => c.itens)
      .find((i: { id: string }) => i.id === item.id);
    expect(dev.horasDisponiveis).toBe('1899.500000');
  });

  it('GET /api/projetos traz PRJ-001 com 2 ESPs', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/projetos')
      .expect(200);
    const prj = res.body.find(
      (p: { codigo: string }) => p.codigo === 'PRJ-001',
    );
    expect(prj.esps).toHaveLength(2);
    const esp = prj.esps.find(
      (e: { numero: string }) => e.numero === 'ESP-001',
    );
    expect(esp.saldoDisponivel).toBe('200000.00');
    expect(Object.keys(esp).sort()).toEqual(
      [
        'cliente',
        'id',
        'numero',
        'saldoDisponivel',
        'valorComprometido',
        'valorTotal',
      ].sort(),
    );
  });

  it('GET /api/unidades traz 4', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/unidades')
      .expect(200);
    expect(res.body).toHaveLength(4);
    expect(Object.keys(res.body[0]).sort()).toEqual(
      ['id', 'nome', 'tipo', 'unidadeMaeId'].sort(),
    );
  });

  it('GET /api/pessoas traz 4', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/pessoas')
      .expect(200);
    expect(res.body).toHaveLength(4);
    expect(Object.keys(res.body[0]).sort()).toEqual(
      ['email', 'id', 'nome', 'papel', 'unidade', 'unidadeId'].sort(),
    );
  });
});
