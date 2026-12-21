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
    for (const perfil of [
      'Analista de Sistemas',
      'Desenvolvedor',
      'Gerente de Projetos',
    ]) {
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
    r.carla = await um(`SELECT id FROM pessoas WHERE nome = 'Carla Dias'`);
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
      projeto: { id: ids.prj, codigo: 'PRJ-001', nome: expect.any(String) },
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

  async function criarOs(
    numero: string,
    itens: { itemContratoId: string; horas: number }[],
  ): Promise<string> {
    const res = await http()
      .post('/api/ordens-servico')
      .send({ ...base(numero), itens })
      .expect(201);
    return res.body.id;
  }

  it('horas 0,5 e 7,25 somam 7,75 h e R$ 630,00', async () => {
    // 0,5 h x R$ 100,00 = R$ 50,00; 7,25 h x R$ 80,00 = R$ 580,00.
    const id = await criarOs('2/2026', [
      { itemContratoId: ids['Analista de Sistemas'], horas: 0.5 },
      { itemContratoId: ids['Desenvolvedor'], horas: 7.25 },
    ]);
    const res = await http().get(`/api/ordens-servico/${id}`).expect(200);
    expect(res.body).toMatchObject({
      horasTotais: '7.750000',
      saldoHoras: '7.750000',
      valorTotal: '630.00',
    });
    const valores = res.body.itens
      .map((i: { horas: string; valorTotal: string }) => [
        i.horas,
        i.valorTotal,
      ])
      .sort();
    expect(valores).toEqual([
      ['0.500000', '50.00'],
      ['7.250000', '580.00'],
    ]);
    const lista = await http().get('/api/ordens-servico').expect(200);
    expect(lista.body.find((o: { id: string }) => o.id === id)).toMatchObject({
      horasTotais: '7.750000',
      valorTotal: '630.00',
    });
  });

  it('0,333333 h a R$ 150,00 arredonda o valor ao centavo', async () => {
    // 0,333333 x 150 = 49,99995 exatos, que arredondam para 50,00 (round(h*v, 2)).
    const id = await criarOs('2/2026', [
      { itemContratoId: ids['Gerente de Projetos'], horas: 0.333333 },
    ]);
    const res = await http().get(`/api/ordens-servico/${id}`).expect(200);
    expect(res.body).toMatchObject({
      horasTotais: '0.333333',
      valorTotal: '50.00',
    });
    expect(res.body.itens).toEqual([
      expect.objectContaining({
        horas: '0.333333',
        valorUnitario: '150.00',
        valorTotal: '50.00',
      }),
    ]);
    const [mov] = await ds.query(
      'SELECT valor FROM esp_movimentacoes WHERE os_id = $1',
      [id],
    );
    expect(mov.valor).toBe('50.00');
  });

  it('duas pessoas no mesmo item aparecem no detalhe', async () => {
    const itemA: string = await um(
      'SELECT id FROM itens_os WHERE os_id = $1 AND item_contrato_id = $2',
      [osId, ids['Analista de Sistemas']],
    );
    for (const pessoaId of [ids.carla, ids.bruno]) {
      await http()
        .post(`/api/ordens-servico/${osId}/itens/${itemA}/alocacoes`)
        .send({ pessoaId })
        .expect(201);
    }
    const res = await http().get(`/api/ordens-servico/${osId}`).expect(200);
    const a = res.body.itens.find((i: { id: string }) => i.id === itemA);
    expect(a.alocados).toEqual([
      { pessoaId: ids.bruno, nome: 'Bruno Lima' },
      { pessoaId: ids.carla, nome: 'Carla Dias' },
    ]);
  });

  it('uuid inexistente é 404 e malformado é 400', async () => {
    await http().get(`/api/ordens-servico/${INEXISTENTE}`).expect(404);
    await http().get('/api/ordens-servico/x').expect(400);
  });
});
