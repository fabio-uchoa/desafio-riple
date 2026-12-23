import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { semearComOrdens } from '../src/database/seed.js';
import { abrirSessao } from './helpers/acesso.js';
import { criarApp } from './helpers/app.js';
import { comCookie } from './helpers/apontamentos.js';
import { limparBanco } from './helpers/banco.js';

const INEXISTENTE = '00000000-0000-4000-8000-000000000000';
const MOTIVO = 'A Carla esqueceu de lançar o dia 10.';
const DATA = expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/);

describe('Períodos do fornecedor (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let ana: string;
  let alfa: string;
  let gama: string;
  let dezembro: string;
  let os2: string;
  let os3: string;

  beforeAll(async () => {
    app = await criarApp();
    ds = app.get(DataSource);
  });
  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await limparBanco(ds);
    await semearComOrdens(ds);
    const pessoaId = await um(
      `SELECT id FROM pessoas WHERE nome = 'Ana Souza'`,
    );
    ana = (await abrirSessao(ds, ['gestor'], { pessoaId })).cookie;
    alfa = await contaDo('Alfa Sistemas Ltda');
    gama = await contaDo('Gama Tecnologia Ltda');
    dezembro = await um(`SELECT id FROM periodos WHERE fim = '2026-12-20'`);
    os2 = await osDe('2/2026');
    os3 = await osDe('3/2026');
  });

  async function um(sql: string, params: unknown[] = []): Promise<string> {
    const linhas: { id: string }[] = await ds.query(sql, params);
    return linhas[0].id;
  }
  const osDe = (numero: string) =>
    um('SELECT id FROM ordens_servico WHERE numero = $1', [numero]);
  async function contaDo(razaoSocial: string): Promise<string> {
    const fornecedorId = await um(
      'SELECT id FROM fornecedores WHERE razao_social = $1',
      [razaoSocial],
    );
    return (await abrirSessao(ds, ['gestor_fornecedor'], { fornecedorId }))
      .cookie;
  }

  const painel = async (quem = alfa, periodo?: string) =>
    (
      await comCookie(app, quem)
        .get('/api/fornecedor/periodos')
        .query(periodo ? { periodo } : {})
        .expect(200)
    ).body;
  const rota = (os: string, periodo = dezembro) =>
    `/api/fornecedor/periodos/${periodo}/ordens/${os}`;
  const detalhe = (os: string, quem = alfa): request.Test =>
    comCookie(app, quem).get(rota(os));

  /** A Ana aprova o que falta e fecha a 2/2026 em dezembro; devolve o id do fechamento. */
  async function fechar(): Promise<string> {
    const gestora = comCookie(app, ana);
    const { body } = await gestora
      .get('/api/aprovacao')
      .query({ situacao: 'pendente', os: '2/2026' })
      .expect(200);
    const lancamentos = body.lancamentos.map(
      ({ id, versao }: { id: string; versao: number }) => ({ id, versao }),
    );
    await gestora
      .post('/api/aprovacao/aprovar')
      .send({ lancamentos })
      .expect(200);
    const fechamento = await gestora
      .post(`/api/fechamento/${dezembro}/ordens/${os2}`)
      .send({ minutos: 5760, valor: '9600.00' })
      .expect(201);
    return fechamento.body.id;
  }

  it('abre no último período que terminou, só com as OS dos contratos do fornecedor', async () => {
    const { fornecedor, periodo, ordens, total } = await painel();
    expect(fornecedor).toBe('Alfa Sistemas Ltda');
    expect(periodo).toMatchObject({ id: dezembro, nome: 'dezembro de 2026' });
    expect(ordens.map((o: { os: { numero: string } }) => o.os.numero)).toEqual([
      '2/2026',
      '5/2026',
    ]);
    expect(total).toEqual({
      ordens: 2,
      fechadas: 0,
      minutos: 0,
      valor: '0.00',
      emAberto: { minutos: 4800, pendentes: 2 },
    });

    const daGama = await painel(gama);
    expect(daGama.fornecedor).toBe('Gama Tecnologia Ltda');
    expect(
      daGama.ordens.map((o: { os: { numero: string } }) => o.os.numero),
    ).toEqual(['3/2026', '6/2026']);
  });

  it('com a OS aberta, mostra as horas e os pendentes, sem valor nenhum', async () => {
    const { ordens } = await painel();
    // Igualdade exata: campo novo na consulta do gestor não pode vazar para cá.
    expect(ordens[0]).toEqual({
      os: { id: os2, numero: '2/2026', situacao: 'ativa' },
      projeto: 'PRJ-001 Portal de Serviços',
      pendentes: 2,
      minutos: 4800,
      valor: null,
      fechadaEm: null,
      reabertaEm: null,
    });
    const { body } = await detalhe(os2).expect(200);
    expect(body).toEqual({
      itens: [
        {
          itemOsId: expect.any(String),
          perfil: 'Analista de Sistemas',
          minutos: 4800,
          valorUnitario: null,
          valor: null,
          pessoas: [
            { id: expect.any(String), nome: 'Carla Dias', minutos: 4800 },
          ],
        },
      ],
    });
  });

  it('fechada, mostra o valor e o dia; o preço é o do fechamento', async () => {
    await fechar();
    const { ordens, total } = await painel();
    expect(ordens[0]).toMatchObject({
      pendentes: 0,
      minutos: 5760,
      valor: '9600.00',
      fechadaEm: DATA,
    });
    expect(total).toMatchObject({
      fechadas: 1,
      minutos: 5760,
      valor: '9600.00',
      emAberto: { minutos: 0, pendentes: 0 },
    });
    await ds.query('UPDATE itens_os SET valor_unitario = 1 WHERE os_id = $1', [
      os2,
    ]);
    const { body } = await detalhe(os2).expect(200);
    expect(body.itens[0]).toMatchObject({
      minutos: 5760,
      valorUnitario: '100.00',
      valor: '9600.00',
    });
  });

  it('reaberta, o valor some e aparece o dia, sem quem reabriu nem a justificativa', async () => {
    const fechamentoId = await fechar();
    await comCookie(app, ana)
      .post(`/api/fechamento/${dezembro}/ordens/${os2}/reabrir`)
      .send({ fechamentoId, justificativa: MOTIVO })
      .expect(200);
    const resposta = await painel();
    expect(resposta.ordens[0]).toMatchObject({
      valor: null,
      fechadaEm: null,
      reabertaEm: DATA,
    });
    const { body } = await detalhe(os2).expect(200);
    const tudo = JSON.stringify([resposta, body]);
    expect(tudo).not.toContain(MOTIVO);
    expect(tudo).not.toContain('Ana Souza');
  });

  it('a OS de outro fornecedor responde como se não existisse', async () => {
    const alheia = (await detalhe(os3).expect(404)).body;
    const nenhuma = (await detalhe(INEXISTENTE).expect(404)).body;
    expect(alheia).toEqual(nenhuma);
    await detalhe(os3, gama).expect(200);
  });

  it('período que não começou não aparece, e o que não existe responde 404', async () => {
    const { periodos } = await painel();
    expect(periodos.every((p: { futuro: boolean }) => !p.futuro)).toBe(true);
    const futuro = await um(
      `INSERT INTO periodos (inicio, fim) VALUES ('2099-01-21', '2099-02-20') RETURNING id`,
    );
    const pedir = (periodo: string) =>
      comCookie(app, alfa).get('/api/fornecedor/periodos').query({ periodo });
    await pedir(futuro).expect(404);
    await pedir(INEXISTENTE).expect(404);
    await pedir('abc').expect(400);
    await comCookie(app, alfa).get(rota('abc')).expect(400);
  });

  it('só entra o gestor do fornecedor ligado a um fornecedor, e ele não fecha nem reabre', async () => {
    const semFornecedor = (await abrirSessao(ds, ['gestor_fornecedor'])).cookie;
    const outros = [
      ana,
      semFornecedor,
      (await abrirSessao(ds, ['administrador'])).cookie,
      (await abrirSessao(ds, ['ate'])).cookie,
    ];
    for (const caminho of ['/api/fornecedor/periodos', rota(os2)]) {
      await request(app.getHttpServer()).get(caminho).expect(401);
      for (const quem of outros) {
        await comCookie(app, quem).get(caminho).expect(403);
      }
    }
    const fornecedor = comCookie(app, alfa);
    const doGestor = `/api/fechamento/${dezembro}/ordens/${os2}`;
    await fornecedor.get('/api/fechamento').expect(403);
    await fornecedor.get(doGestor).expect(403);
    await fornecedor
      .post(doGestor)
      .send({ minutos: 4800, valor: '8000.00' })
      .expect(403);
    await fornecedor
      .post(`${doGestor}/reabrir`)
      .send({ fechamentoId: INEXISTENTE, justificativa: MOTIVO })
      .expect(403);
  });
});
