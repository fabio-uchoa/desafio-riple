import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { semearComOrdens } from '../src/database/seed.js';
import { abrirSessao } from './helpers/acesso.js';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';

const INEXISTENTE = '00000000-0000-4000-8000-000000000000';

describe('A OS para quem está alocado nela (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let carla: string;
  let bruno: string;
  let semPessoa: string;

  beforeAll(async () => {
    app = await criarApp();
    ds = app.get(DataSource);
    await limparBanco(ds);
    await semearComOrdens(ds);
    const entrar = async (nome: string) => {
      const [{ id }] = await ds.query(
        'SELECT id FROM pessoas WHERE nome = $1',
        [nome],
      );
      return (await abrirSessao(ds, ['ate'], { pessoaId: id })).cookie;
    };
    carla = await entrar('Carla Dias');
    bruno = await entrar('Bruno Lima');
    semPessoa = (await abrirSessao(ds, ['ate'])).cookie;
  });
  afterAll(async () => {
    await app.close();
  });

  const idDa = async (numero: string): Promise<string> =>
    (
      await ds.query('SELECT id FROM ordens_servico WHERE numero = $1', [
        numero,
      ])
    )[0].id;
  const abrir = (id: string, cookie: string) =>
    request(app.getHttpServer())
      .get(`/api/ordens-servico/${id}/alocada`)
      .set('Cookie', cookie);

  it('traz número, situação, projeto, vigência e só os itens da pessoa', async () => {
    const id = await idDa('2/2026');
    const doBanco: { id: string; perfil: string; horas: string }[] =
      await ds.query(
        `SELECT io.id, ic.perfil, io.horas::numeric(15,6)::text AS horas
           FROM itens_os io
           JOIN itens_contrato ic ON ic.id = io.item_contrato_id
           JOIN alocacoes a ON a.item_os_id = io.id
           JOIN pessoas p ON p.id = a.pessoa_id
          WHERE io.os_id = $1 AND p.nome = 'Carla Dias'
          ORDER BY ic.perfil, io.id`,
        [id],
      );
    const [{ total }] = await ds.query(
      'SELECT count(*)::int AS total FROM itens_os WHERE os_id = $1',
      [id],
    );
    // Sem um item alheio na OS, o teste não provaria o recorte.
    expect(doBanco.length).toBeGreaterThan(0);
    expect(total).toBeGreaterThan(doBanco.length);

    const { body } = await abrir(id, carla).expect(200);
    // toEqual no corpo inteiro: um campo novo (valor, ESP, contrato, pessoas) falha aqui.
    expect(body).toEqual({
      id,
      numero: '2/2026',
      situacao: 'ativa',
      projeto: { codigo: 'PRJ-001', nome: 'Portal de Serviços' },
      vigenciaInicio: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      vigenciaFim: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      itens: doBanco.map((i) => ({
        ...i,
        horasConsumidas: expect.stringMatching(/^\d+\.\d{6}$/),
        saldoHoras: expect.stringMatching(/^-?\d+\.\d{6}$/),
      })),
    });
    for (const i of body.itens) {
      expect(Number(i.horasConsumidas) + Number(i.saldoHoras)).toBeCloseTo(
        Number(i.horas),
        6,
      );
    }
    expect(
      body.itens.reduce(
        (s: number, i: { horasConsumidas: string }) =>
          s + Number(i.horasConsumidas),
        0,
      ),
    ).toBeGreaterThan(0);
  });

  it('OS alheia, inexistente ou conta sem pessoa: a mesma resposta 404', async () => {
    const alheia = await abrir(await idDa('3/2026'), carla).expect(404);
    const inexistente = await abrir(INEXISTENTE, carla).expect(404);
    expect(alheia.body).toEqual(inexistente.body);
    expect(alheia.body.mensagem).toBe('Ordem de serviço não encontrada.');
    await abrir(await idDa('2/2026'), semPessoa).expect(404);
    await abrir(await idDa('3/2026'), bruno).expect(200);
  });

  it('id malformado responde 400', async () => {
    await abrir('abc', carla).expect(400);
  });
});
