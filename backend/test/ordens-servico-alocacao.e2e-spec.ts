import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { semear } from '../src/database/seed.js';
import { abrirSessaoDoAdmin, comoAdmin } from './helpers/acesso.js';
import { criarApp } from './helpers/app.js';
import { inserirApontamento } from './helpers/apontamentos.js';
import { limparBanco } from './helpers/banco.js';

type Ids = Record<string, string>;
const INEXISTENTE = '00000000-0000-4000-8000-000000000000';

describe('Alocação de pessoas na OS (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let ids: Ids;
  let osId: string;
  let itemA: string;
  let itemD: string;

  beforeAll(async () => {
    app = await criarApp();
    ds = app.get(DataSource);
  });

  beforeEach(async () => {
    await limparBanco(ds);
    await semear(ds);
    // O seed limpa as contas junto com as pessoas.
    await abrirSessaoDoAdmin(ds);
    ids = await carregarIds();
    const res = await comoAdmin(app)
      .post('/api/ordens-servico')
      .send(base())
      .expect(201);
    osId = res.body.id;
    itemA = await itemOs(ids['Analista de Sistemas']);
    itemD = await itemOs(ids['Desenvolvedor']);
  });

  afterAll(async () => {
    await app.close();
  });

  async function um(sql: string, params: unknown[] = []): Promise<string> {
    const rows: { id: string }[] = await ds.query(sql, params);
    return rows[0].id;
  }

  const itemOs = (itemContratoId: string) =>
    um('SELECT id FROM itens_os WHERE os_id = $1 AND item_contrato_id = $2', [
      osId,
      itemContratoId,
    ]);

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
    for (const nome of [
      'Ana Souza',
      'Bruno Lima',
      'Carla Dias',
      'Diego Alves',
    ]) {
      r[nome] = await um('SELECT id FROM pessoas WHERE nome = $1', [nome]);
    }
    return r;
  }

  function base() {
    return {
      numero: '1/2026',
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

  const http = () => comoAdmin(app);
  const alocar = (item: string, pessoaId: string, os = osId) =>
    http()
      .post(`/api/ordens-servico/${os}/itens/${item}/alocacoes`)
      .send({ pessoaId });
  const remover = (item: string, pessoaId: string, os = osId) =>
    http().delete(
      `/api/ordens-servico/${os}/itens/${item}/alocacoes/${pessoaId}`,
    );
  const total = async () =>
    (await ds.query('SELECT 1 FROM alocacoes')).length as number;

  it('pessoas elegíveis: a unidade da OS e as de baixo, por nome', async () => {
    const res = await http()
      .get(`/api/ordens-servico/${osId}/pessoas-elegiveis`)
      .expect(200);
    expect(res.body).toEqual([
      { id: ids['Bruno Lima'], nome: 'Bruno Lima', unidadeId: ids.un },
      {
        id: ids['Carla Dias'],
        nome: 'Carla Dias',
        unidadeId: await um(
          `SELECT id FROM unidades WHERE nome = 'Coordenadoria de Apoio'`,
        ),
      },
    ]);
  });

  it('pessoas elegíveis: OS inexistente é 404 e id malformado é 400', async () => {
    await http()
      .get(`/api/ordens-servico/${INEXISTENTE}/pessoas-elegiveis`)
      .expect(404);
    await http().get('/api/ordens-servico/x/pessoas-elegiveis').expect(400);
  });

  it('aloca pessoa da unidade de baixo', async () => {
    await alocar(itemA, ids['Carla Dias']).expect(201);
    const rows = await ds.query('SELECT item_os_id, pessoa_id FROM alocacoes');
    expect(rows).toEqual([{ item_os_id: itemA, pessoa_id: ids['Carla Dias'] }]);
  });

  it('recusa pessoa de cima (e de outra diretoria)', async () => {
    for (const nome of ['Ana Souza', 'Diego Alves']) {
      const res = await alocar(itemA, ids[nome]).expect(422);
      expect(res.body).toEqual({
        codigo: 'OS_PESSOA_FORA_DA_UNIDADE',
        mensagem: expect.any(String),
      });
    }
    expect(await total()).toBe(0);
  });

  it('gestor da unidade da OS não é elegível nem pode ser alocado', async () => {
    await ds.query(`UPDATE pessoas SET papel = 'gestor' WHERE id = $1`, [
      ids['Bruno Lima'],
    ]);
    const lista = await http()
      .get(`/api/ordens-servico/${osId}/pessoas-elegiveis`)
      .expect(200);
    expect(lista.body.map((p: { nome: string }) => p.nome)).toEqual([
      'Carla Dias',
    ]);
    const res = await alocar(itemA, ids['Bruno Lima']).expect(422);
    expect(res.body).toEqual({
      codigo: 'OS_PESSOA_NAO_ALOCAVEL',
      mensagem:
        'Só pessoas alocadas recebem horas: gestores não são alocados em itens de OS.',
    });
    expect(await total()).toBe(0);
  });

  it('recusa repetida no mesmo item; no outro item da OS é aceita', async () => {
    await alocar(itemA, ids['Bruno Lima']).expect(201);
    const res = await alocar(itemA, ids['Bruno Lima']).expect(422);
    expect(res.body.codigo).toBe('OS_PESSOA_JA_ALOCADA');
    expect(await total()).toBe(1);
    await alocar(itemD, ids['Bruno Lima']).expect(201);
    expect(await total()).toBe(2);
  });

  it('recusa em OS cancelada ou concluída, e aceita em suspensa', async () => {
    await http()
      .patch(`/api/ordens-servico/${osId}/situacao`)
      .send({ situacao: 'suspensa' })
      .expect(200);
    await alocar(itemA, ids['Bruno Lima']).expect(201);
    await ds.query(
      `UPDATE ordens_servico SET situacao = 'concluida' WHERE id = $1`,
      [osId],
    );
    const res = await alocar(itemA, ids['Carla Dias']).expect(422);
    expect(res.body.codigo).toBe('OS_NAO_EDITAVEL');
    expect(await total()).toBe(1);

    await ds.query(
      `UPDATE ordens_servico SET situacao = 'cancelada' WHERE id = $1`,
      [osId],
    );
    const res2 = await alocar(itemD, ids['Carla Dias']).expect(422);
    expect(res2.body.codigo).toBe('OS_NAO_EDITAVEL');
    expect(await total()).toBe(1);
  });

  it('404 para OS ou item inexistente na rota, e para item de outra OS', async () => {
    await alocar(itemA, ids['Bruno Lima'], INEXISTENTE).expect(404);
    await alocar(INEXISTENTE, ids['Bruno Lima']).expect(404);

    const outra = await http()
      .post('/api/ordens-servico')
      .send({
        ...base(),
        numero: '2/2026',
        itens: [{ itemContratoId: ids['Analista de Sistemas'], horas: 10 }],
      })
      .expect(201);
    await alocar(itemA, ids['Bruno Lima'], outra.body.id).expect(404);
    expect(await total()).toBe(0);
  });

  it('pessoa inexistente no corpo responde 422 OS_PESSOA_INEXISTENTE', async () => {
    const res = await alocar(itemA, INEXISTENTE).expect(422);
    expect(res.body).toEqual({
      codigo: 'OS_PESSOA_INEXISTENTE',
      mensagem: expect.any(String),
    });
    expect(await total()).toBe(0);
  });

  it('400 para corpo ou id malformado', async () => {
    await http()
      .post(`/api/ordens-servico/${osId}/itens/${itemA}/alocacoes`)
      .send({ pessoaId: 'x' })
      .expect(400);
    await http()
      .post(`/api/ordens-servico/${osId}/itens/x/alocacoes`)
      .send({ pessoaId: ids['Bruno Lima'] })
      .expect(400);
    expect(await total()).toBe(0);
  });

  it('remove alocação (204) e a pessoa pode ser alocada de novo', async () => {
    await alocar(itemA, ids['Carla Dias']).expect(201);
    await remover(itemA, ids['Carla Dias']).expect(204);
    expect(await total()).toBe(0);
    await alocar(itemA, ids['Carla Dias']).expect(201);
    expect(await total()).toBe(1);
  });

  it('remover alocação que não existe é 404', async () => {
    await remover(itemA, ids['Carla Dias']).expect(404);
    await alocar(itemA, ids['Bruno Lima']).expect(201);
    await remover(itemD, ids['Bruno Lima']).expect(404);
    await remover(itemA, ids['Bruno Lima'], INEXISTENTE).expect(404);
    expect(await total()).toBe(1);
  });

  it('não remove alocação de OS cancelada', async () => {
    await alocar(itemA, ids['Bruno Lima']).expect(201);
    await http()
      .patch(`/api/ordens-servico/${osId}/situacao`)
      .send({ situacao: 'cancelada' })
      .expect(200);
    const res = await remover(itemA, ids['Bruno Lima']).expect(422);
    expect(res.body.codigo).toBe('OS_NAO_EDITAVEL');
    expect(await total()).toBe(1);
  });

  it('duas alocações simultâneas da mesma pessoa: uma passa, a outra é JA_ALOCADA', async () => {
    const [a, b] = await Promise.all([
      alocar(itemA, ids['Bruno Lima']),
      alocar(itemA, ids['Bruno Lima']),
    ]);
    expect([a.status, b.status].sort((x, y) => x - y)).toEqual([201, 422]);
    const falha = a.status === 422 ? a : b;
    expect(falha.body.codigo).toBe('OS_PESSOA_JA_ALOCADA');
    expect(await total()).toBe(1);
  });

  describe('desalocar quem já lançou horas (DN-41)', () => {
    const lancamento = (
      situacao: 'pendente' | 'aprovado' | 'recusado',
      extra: Partial<Parameters<typeof inserirApontamento>[1]> = {},
    ) =>
      inserirApontamento(ds, {
        pessoaId: ids['Carla Dias'],
        itemOsId: itemA,
        data: '2026-03-02',
        minutos: 60,
        situacao,
        decididoPor: situacao === 'pendente' ? undefined : ids['Ana Souza'],
        ...extra,
      });

    beforeEach(async () => {
      await alocar(itemA, ids['Carla Dias']).expect(201);
    });

    it.each([
      ['1 lançamento pendente', 1],
      ['2 lançamentos pendentes', 2],
    ])(
      'com %s responde OS_PESSOA_COM_PENDENTES e diz quantos são',
      async (texto, quantos) => {
        for (let i = 0; i < quantos; i++) await lancamento('pendente');
        await lancamento('aprovado');
        const res = await remover(itemA, ids['Carla Dias']).expect(422);
        expect(res.body).toEqual({
          codigo: 'OS_PESSOA_COM_PENDENTES',
          mensagem: `A pessoa tem ${texto} neste item: aprove ou recuse antes de desalocar.`,
        });
        expect(await total()).toBe(1);
      },
    );

    it('com tudo aprovado ou recusado, a pessoa sai e as horas aprovadas ficam na OS', async () => {
      await lancamento('aprovado');
      await lancamento('recusado', { data: '2026-03-03' });
      await remover(itemA, ids['Carla Dias']).expect(204);
      const { body } = await http()
        .get(`/api/ordens-servico/${osId}`)
        .expect(200);
      expect(
        body.itens.find((i: { id: string }) => i.id === itemA),
      ).toMatchObject({ alocados: [], horasConsumidas: '1.000000' });
    });

    it('o pendente dela em outro item, ou o de outra pessoa neste, não trava', async () => {
      await alocar(itemD, ids['Carla Dias']).expect(201);
      await alocar(itemA, ids['Bruno Lima']).expect(201);
      await lancamento('pendente', { itemOsId: itemD });
      await lancamento('pendente', { pessoaId: ids['Bruno Lima'] });
      await remover(itemA, ids['Carla Dias']).expect(204);
      expect(await total()).toBe(2);
    });
  });
});
