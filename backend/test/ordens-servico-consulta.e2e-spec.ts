import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { semear } from '../src/database/seed.js';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';

type Ids = Record<string, string>;
const INEXISTENTE = '00000000-0000-4000-8000-000000000000';

describe('Lista e detalhe de OS (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let ids: Ids;
  let osId: string;

  beforeAll(async () => {
    app = await criarApp();
    ds = app.get(DataSource);
  });

  beforeEach(async () => {
    await limparBanco(ds);
    await semear(ds);
    ids = await carregarIds();
    const res = await request(app.getHttpServer())
      .post('/api/ordens-servico')
      .send(base())
      .expect(201);
    osId = res.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  async function um(sql: string, params: unknown[] = []): Promise<string> {
    const rows: { id: string }[] = await ds.query(sql, params);
    return rows[0].id;
  }

  async function carregarIds(): Promise<Ids> {
    const r: Ids = {};
    r.c1 = await um(`SELECT id FROM contratos WHERE numero = '0001'`);
    for (const perfil of ['Analista de Sistemas', 'Desenvolvedor']) {
      r[perfil] = await um(`SELECT id FROM itens_contrato WHERE perfil = $1`, [
        perfil,
      ]);
    }
    r.prj = await um(`SELECT id FROM projetos WHERE codigo = 'PRJ-001'`);
    r.esp1 = await um(`SELECT id FROM esps WHERE numero = 'ESP-001'`);
    r.un = await um(
      `SELECT id FROM unidades WHERE nome = 'Gerência de Sistemas'`,
    );
    r.bruno = await um(`SELECT id FROM pessoas WHERE nome = 'Bruno Lima'`);
    r.ana = await um(`SELECT id FROM pessoas WHERE nome = 'Ana Souza'`);
    return r;
  }

  function base(numero = '1/2026') {
    return {
      numero,
      processoSei: '359.00000001/2026-01',
      contratoId: ids.c1,
      projetoId: ids.prj,
      espId: ids.esp1,
      unidadeId: ids.un,
      vigenciaInicio: '2026-02-01',
      vigenciaFim: '2026-12-31',
      itens: [
        { itemContratoId: ids['Analista de Sistemas'], horas: 100 },
        { itemContratoId: ids['Desenvolvedor'], horas: 50 },
      ],
    };
  }

  const http = () => request(app.getHttpServer());

  it('lista a OS com horas e valor somados em SQL', async () => {
    const res = await http().get('/api/ordens-servico').expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toEqual({
      id: osId,
      numero: '1/2026',
      processoSei: '359.00000001/2026-01',
      projeto: { codigo: 'PRJ-001', nome: expect.any(String) },
      fornecedor: { razaoSocial: expect.any(String) },
      situacao: 'ativa',
      horasTotais: '150.000000',
      horasConsumidas: '0.000000',
      saldoHoras: '150.000000',
      valorTotal: '14000.00',
    });
  });

  it('lista a mais recente primeiro', async () => {
    const res2 = await http()
      .post('/api/ordens-servico')
      .send({
        ...base('2/2026'),
        itens: [{ itemContratoId: ids['Desenvolvedor'], horas: 1 }],
      })
      .expect(201);
    const res = await http().get('/api/ordens-servico').expect(200);
    expect(res.body.map((o: { id: string }) => o.id)).toEqual([
      res2.body.id,
      osId,
    ]);
  });

  it('detalha a OS com itens e alocados', async () => {
    const itemA: string = await um(
      'SELECT id FROM itens_os WHERE os_id = $1 AND item_contrato_id = $2',
      [osId, ids['Analista de Sistemas']],
    );
    await http()
      .post(`/api/ordens-servico/${osId}/itens/${itemA}/alocacoes`)
      .send({ pessoaId: ids.bruno })
      .expect(201);
    const [esp] = await ds.query(
      `SELECT (valor_total - valor_comprometido)::text AS saldo FROM esps WHERE id = $1`,
      [ids.esp1],
    );

    const res = await http().get(`/api/ordens-servico/${osId}`).expect(200);
    expect(res.body).toMatchObject({
      id: osId,
      numero: '1/2026',
      situacao: 'ativa',
      horasTotais: '150.000000',
      saldoHoras: '150.000000',
      valorTotal: '14000.00',
      contrato: {
        id: ids.c1,
        numero: '0001',
        vigenciaInicio: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        vigenciaFim: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      },
      esp: { id: ids.esp1, numero: 'ESP-001', saldoDisponivel: esp.saldo },
      unidade: { id: ids.un, nome: 'Gerência de Sistemas' },
      vigenciaInicio: '2026-02-01',
      vigenciaFim: '2026-12-31',
    });
    expect(res.body.itens).toHaveLength(2);
    const a = res.body.itens.find(
      (i: { perfil: string }) => i.perfil === 'Analista de Sistemas',
    );
    const d = res.body.itens.find(
      (i: { perfil: string }) => i.perfil === 'Desenvolvedor',
    );
    expect(a).toMatchObject({
      id: itemA,
      itemContratoId: ids['Analista de Sistemas'],
      horas: '100.000000',
      valorTotal: '10000.00',
      alocados: [{ pessoaId: ids.bruno, nome: 'Bruno Lima' }],
    });
    expect(d).toMatchObject({ valorTotal: '4000.00', alocados: [] });
  });

  it('uuid inexistente é 404 e malformado é 400', async () => {
    await http().get(`/api/ordens-servico/${INEXISTENTE}`).expect(404);
    await http().get('/api/ordens-servico/x').expect(400);
  });
});
