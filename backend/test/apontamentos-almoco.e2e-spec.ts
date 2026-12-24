import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { semearComOrdens } from '../src/database/seed.js';
import { criarApp } from './helpers/app.js';
import { comCookie, sessoesDasPessoas } from './helpers/apontamentos.js';
import { limparBanco } from './helpers/banco.js';

const DIA = '2026-12-10';
const JUSTIFICATIVA = 'Horário conferido no registro de acesso.';

/** RN-34 e DN-24: o almoço é do dia, e não de cada lançamento. */
describe('Almoço do dia (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let ana: string;
  let carla: string;
  let bruno: string;
  let analista: string;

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
    await ds.query('DELETE FROM apontamentos');
    const pessoa = (nome: string) =>
      um('SELECT id FROM pessoas WHERE nome = $1', [nome]);
    const [a, c, b] = await Promise.all(
      ['Ana Souza', 'Carla Dias', 'Bruno Lima'].map(pessoa),
    );
    const cookies = await sessoesDasPessoas(ds, {
      [a]: 'gestor',
      [c]: 'ate',
      [b]: 'ate',
    });
    [ana, carla, bruno] = [cookies[a], cookies[c], cookies[b]];
    analista = await um(
      `SELECT io.id FROM itens_os io
         JOIN ordens_servico o ON o.id = io.os_id
         JOIN itens_contrato ic ON ic.id = io.item_contrato_id
        WHERE o.numero = '2/2026' AND ic.perfil = 'Analista de Sistemas'`,
    );
  });

  async function um(sql: string, params: unknown[] = []): Promise<string> {
    const linhas: { id: string }[] = await ds.query(sql, params);
    return linhas[0].id;
  }
  const corpo = (entrada: string, saida: string, extra: object = {}) => ({
    itemOsId: analista,
    data: DIA,
    entrada,
    saida,
    atividade: 'Atividade de teste',
    ...extra,
  });
  const lancar = (entrada: string, saida: string, data = DIA): request.Test =>
    comCookie(app, carla)
      .post('/api/apontamentos')
      .send(corpo(entrada, saida, { data }));
  const lancado = async (...h: [string, string, string?]): Promise<string> =>
    (await lancar(...h).expect(201)).body.id;
  const editar = (id: string, mudanca: object): request.Test =>
    comCookie(app, ana)
      .put(`/api/aprovacao/${id}`)
      .send({ versao: 0, justificativa: JUSTIFICATIVA, ...mudanca });
  const recusar = (id: string, versao = 0): request.Test =>
    comCookie(app, ana)
      .post(`/api/aprovacao/${id}/recusar`)
      .send({ motivo: 'Dia errado.', versao });
  /** [entrada, minutos, almoço] de cada lançamento que ocupa o dia. */
  const dia = async (data = DIA) => {
    const { body } = await comCookie(app, carla)
      .get('/api/apontamentos')
      .query({ mes: data.slice(0, 7) })
      .expect(200);
    return body.lancamentos
      .filter(
        (l: { data: string; situacao: string }) =>
          l.data === data && l.situacao !== 'recusado',
      )
      .map((l: { entrada: string; minutos: number; almoco: number }) => [
        l.entrada,
        l.minutos,
        l.almoco,
      ])
      .sort();
  };

  it('8h às 12h e 12h às 17h dão 8 h', async () => {
    await lancado('08:00', '12:00');
    await lancado('12:00', '17:00');
    expect(await dia()).toEqual([
      ['08:00', 240, 0],
      ['12:00', 240, 60],
    ]);
  });

  it('o gestor corrige a saída para o dia seguinte, e o almoço entra', async () => {
    const id = await lancado('18:00', '23:00');
    await editar(
      id,
      corpo('18:00', '03:00', { saidaNoDiaSeguinte: true }),
    ).expect(200);
    expect(await dia()).toEqual([['18:00', 480, 60]]);
  });

  it('8h às 12h e 13h às 17h também dão 8 h, sem descontar de novo', async () => {
    await lancado('08:00', '12:00');
    await lancado('13:00', '17:00');
    expect(await dia()).toEqual([
      ['08:00', 240, 0],
      ['13:00', 240, 0],
    ]);
  });

  it('num bloco só, como antes, e o próximo não desconta outra vez', async () => {
    await lancado('08:00', '17:00');
    await lancado('17:00', '19:00');
    expect(await dia()).toEqual([
      ['08:00', 480, 60],
      ['17:00', 120, 0],
    ]);
  });

  it('o lançamento que ficaria sem horas é recusado, com o motivo', async () => {
    await lancado('08:00', '12:00');
    await lancado('13:00', '17:00');
    const res = await lancar('12:00', '13:00').expect(422);
    expect(res.body.codigo).toBe('AP_SO_ALMOCO');
    expect(res.body.mensagem).toContain('1 hora de almoço');
  });

  it('o recusado não conta, e recusar devolve o que foi descontado por causa dele', async () => {
    const manha = await lancado('08:00', '12:00');
    const tarde = await lancado('12:00', '17:00');
    await recusar(manha).expect(200);
    expect(await dia()).toEqual([['12:00', 300, 0]]);
    expect(
      await ds.query(
        `SELECT justificativa, (antes->>'minutos')::int AS antes, (depois->>'minutos')::int AS depois
           FROM apontamentos_alteracoes WHERE apontamento_id = $1`,
        [tarde],
      ),
    ).toEqual([
      {
        justificativa:
          'Acerto do almoço: outro lançamento do dia foi recusado.',
        antes: 240,
        depois: 300,
      },
    ]);
    // Quem tinha a tela aberta com 4:00 h não aprova 5:00 h sem ver.
    expect(
      (
        await comCookie(app, ana)
          .post('/api/aprovacao/aprovar')
          .send({ lancamentos: [{ id: tarde, versao: 0 }] })
      ).body.codigo,
    ).toBe('AP_ALTERADO_AGORA');
  });

  it('recusar quem fazia o intervalo faz o desconto aparecer nos que ficam', async () => {
    const cedo = await lancado('07:00', '08:00');
    await lancado('09:00', '13:00');
    await lancado('13:00', '16:30');
    expect(await dia()).toEqual([
      ['07:00', 60, 0],
      ['09:00', 240, 0],
      ['13:00', 210, 0],
    ]);
    await recusar(cedo).expect(200);
    expect(await dia()).toEqual([
      ['09:00', 180, 60],
      ['13:00', 210, 0],
    ]);
  });

  it('editar para abrir 1 h de intervalo tira o desconto, inclusive do outro lançamento', async () => {
    const manha = await lancado('08:00', '12:00');
    await lancado('12:00', '17:00');
    await editar(manha, corpo('07:00', '11:00')).expect(200);
    expect(await dia()).toEqual([
      ['07:00', 240, 0],
      ['12:00', 300, 0],
    ]);
  });

  it('mudar o dia do lançamento acerta os dois dias', async () => {
    const outro = '2026-12-11';
    const manha = await lancado('08:00', '12:00');
    await lancado('12:00', '17:00');
    await lancado('12:00', '17:00', outro);
    await editar(manha, corpo('08:00', '12:00', { data: outro })).expect(200);
    expect(await dia()).toEqual([['12:00', 300, 0]]);
    expect(await dia(outro)).toEqual([
      ['08:00', 180, 60],
      ['12:00', 300, 0],
    ]);
  });

  it('o que está num período já fechado para a OS não é acertado', async () => {
    const manha = await lancado('08:00', '12:00');
    const tarde = await lancado('12:00', '17:00');
    const { osId, periodoId } = (
      await ds.query(
        `SELECT o.id AS "osId", p.id AS "periodoId"
           FROM ordens_servico o, periodos p
          WHERE o.numero = '3/2026' AND $1::date BETWEEN p.inicio AND p.fim`,
        [DIA],
      )
    )[0];
    // A tarde passa a ser da 3/2026, que já fechou.
    await ds.query(
      `UPDATE apontamentos SET item_os_id = (SELECT id FROM itens_os WHERE os_id = $2 LIMIT 1)
        WHERE id = $1`,
      [tarde, osId],
    );
    await ds.query(
      `INSERT INTO fechamentos (periodo_id, os_id, fechado_por, minutos, valor)
       SELECT $1, $2, id, 240, 0 FROM pessoas WHERE nome = 'Ana Souza'`,
      [periodoId, osId],
    );
    await recusar(manha).expect(200);
    expect(await dia()).toEqual([['12:00', 240, 60]]);
  });

  it('devolver o almoço não passa do saldo do item', async () => {
    const manha = await lancado('08:00', '12:00');
    await lancado('12:00', '17:00');
    // Cabem só mais 30 min no item: 4:00 h da tarde, num total de 4:30 h.
    await ds.query('UPDATE itens_os SET horas = 4.5 WHERE id = $1', [analista]);
    await recusar(manha).expect(200);
    expect(await dia()).toEqual([['12:00', 270, 30]]);
  });

  it('dois lançamentos ao mesmo tempo descontam uma vez só', async () => {
    const respostas = await Promise.all([
      lancar('08:00', '12:00'),
      lancar('12:00', '17:00'),
    ]);
    expect(respostas.map((r) => r.status)).toEqual([201, 201]);
    const linhas: [string, number, number][] = await dia();
    expect(linhas.reduce((soma, l) => soma + l[1], 0)).toBe(480);
  });

  it('a tela recebe os horários do dia; na edição, sem o próprio', async () => {
    const manha = await lancado('08:00', '12:00');
    await lancado('12:00', '17:00');
    const [bManha, bTarde] = [
      { entrada: '08:00', saida: '12:00', almoco: 0 },
      { entrada: '12:00', saida: '17:00', almoco: 60 },
    ];
    const pedir = (rota: string, quem: string) =>
      comCookie(app, quem).get(rota).query({ data: DIA });
    expect((await pedir('/api/apontamentos/dia', carla)).body).toEqual([
      bManha,
      bTarde,
    ]);
    expect((await pedir('/api/apontamentos/dia', bruno)).body).toEqual([]);
    expect((await pedir(`/api/aprovacao/${manha}/dia`, ana)).body).toEqual([
      bTarde,
    ]);
    await pedir(`/api/aprovacao/${manha}/dia`, carla).expect(403);
    await comCookie(app, carla).get('/api/apontamentos/dia').expect(400);
  });
});
