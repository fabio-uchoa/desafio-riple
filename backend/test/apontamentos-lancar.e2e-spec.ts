import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { semear } from '../src/database/seed.js';
import {
  abrirSessao,
  abrirSessaoDoAdmin,
  comoAdmin,
} from './helpers/acesso.js';
import { criarApp } from './helpers/app.js';
import {
  comCookie,
  inserirApontamento,
  sessoesDasPessoas,
} from './helpers/apontamentos.js';
import { limparBanco } from './helpers/banco.js';

type Ids = Record<string, string>;
const INEXISTENTE = '00000000-0000-4000-8000-000000000000';
const SQL_HOJE = `(now() AT TIME ZONE 'America/Sao_Paulo')::date`;

describe('Lançar horas e consultar o mês (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let ids: Ids;
  let osId: string;
  let itemA: string;
  let itemD: string;
  let carla: string;
  let cookies: Record<string, string>;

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
    carla = ids['Carla Dias'];
    cookies = await sessoesDasPessoas(ds, {
      [carla]: 'ate',
      [ids['Bruno Lima']]: 'ate',
      [ids['Ana Souza']]: 'gestor',
    });
    osId = await criarOs(base());
    itemA = await itemOs(osId, ids['Analista de Sistemas']);
    itemD = await itemOs(osId, ids['Desenvolvedor']);
    await alocar(osId, itemA, carla);
    await alocar(osId, itemD, carla);
  });

  afterAll(async () => {
    await app.close();
  });

  async function um(sql: string, params: unknown[] = []): Promise<string> {
    const rows: { id: string }[] = await ds.query(sql, params);
    return rows[0].id;
  }

  const itemOs = (os: string, itemContratoId: string) =>
    um('SELECT id FROM itens_os WHERE os_id = $1 AND item_contrato_id = $2', [
      os,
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
    for (const nome of ['Ana Souza', 'Bruno Lima', 'Carla Dias']) {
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
        { itemContratoId: ids['Desenvolvedor'], horas: 7.25 },
      ],
    };
  }

  // As chamadas de OS vão como administrador; as de horas, com a conta da pessoa.
  const http = () => comoAdmin(app);
  const semLogin = () => request(app.getHttpServer());
  const comoPessoa = (pessoa: string) => comCookie(app, cookies[pessoa]);

  async function criarOs(corpo: ReturnType<typeof base>): Promise<string> {
    const res = await http()
      .post('/api/ordens-servico')
      .send(corpo)
      .expect(201);
    return res.body.id;
  }

  async function alocar(os: string, item: string, pessoaId: string) {
    await http()
      .post(`/api/ordens-servico/${os}/itens/${item}/alocacoes`)
      .send({ pessoaId })
      .expect(201);
  }

  const lancar = (corpo: object, pessoa = carla) =>
    comoPessoa(pessoa).post('/api/apontamentos').send(corpo);
  const doMes = (mes: string, pessoa = carla) =>
    comoPessoa(pessoa).get('/api/apontamentos').query({ mes });
  const itens = (pessoa = carla) =>
    comoPessoa(pessoa).get('/api/apontamentos/itens');

  function entrada(extra: object = {}) {
    return {
      itemOsId: itemA,
      data: '2026-12-01',
      entrada: '08:00',
      saida: '16:30',
      atividade: 'Levantamento de requisitos',
      ...extra,
    };
  }

  // Foto dos lançamentos e das OS, para conferir que um erro não muda nada.
  async function foto(): Promise<unknown> {
    const [r] = await ds.query(
      `SELECT (SELECT json_agg(a ORDER BY a.id) FROM apontamentos a) AS apontamentos,
              (SELECT json_agg(o ORDER BY o.id) FROM ordens_servico o) AS ordens`,
    );
    return r;
  }

  async function esperarErro(
    corpo: object,
    codigo: string,
    pessoa = carla,
  ): Promise<string> {
    const antes = await foto();
    const res = await lancar(corpo, pessoa).expect(422);
    expect(res.body).toEqual({ codigo, mensagem: expect.any(String) });
    expect(await foto()).toEqual(antes);
    return res.body.mensagem;
  }

  async function datas(): Promise<{
    hoje: string;
    amanha: string;
    inicio: string;
    fim: string;
  }> {
    const [r] = await ds.query(
      `SELECT (${SQL_HOJE})::text AS hoje,
              (${SQL_HOJE} + 1)::text AS amanha,
              (${SQL_HOJE} - 30)::text AS inicio,
              (${SQL_HOJE} + 30)::text AS fim`,
    );
    return r;
  }

  async function esperarAte(condicao: () => Promise<boolean>): Promise<void> {
    for (let i = 0; i < 100; i++) {
      if (await condicao()) return;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error('Tempo esgotado esperando a condição.');
  }

  // OS com vigência de hoje − 30 a hoje + 30, para o teste não vencer com o calendário.
  async function osEmTornoDeHoje(): Promise<string> {
    await ds.query(`UPDATE contratos SET vigencia_fim = '2099-12-31'`);
    const d = await datas();
    const os = await criarOs({
      ...base(),
      numero: '2/2026',
      processoSei: '359.00000002/2026-02',
      vigenciaInicio: d.inicio,
      vigenciaFim: d.fim,
      itens: [{ itemContratoId: ids['Analista de Sistemas'], horas: 10 }],
    });
    const item = await itemOs(os, ids['Analista de Sistemas']);
    await alocar(os, item, carla);
    return item;
  }

  it('08:00 às 16:30 grava 450 minutos, já sem o almoço', async () => {
    const res = await lancar(entrada()).expect(201);
    expect(res.body).toEqual({ id: expect.any(String) });

    const mes = await doMes('2026-12').expect(200);
    expect(mes.body).toEqual({
      mes: '2026-12',
      totais: { minutos: 450, aprovados: 0, pendentes: 450, recusados: 0 },
      lancamentos: [
        {
          id: res.body.id,
          data: '2026-12-01',
          entrada: '08:00',
          saida: '16:30',
          minutos: 450,
          almoco: 60,
          atividade: 'Levantamento de requisitos',
          situacao: 'pendente',
          motivoRecusa: null,
          alteracao: null,
          lancadoPor: null,
          itemOsId: itemA,
          os: { id: osId, numero: '1/2026', situacao: 'ativa' },
          perfil: 'Analista de Sistemas',
          periodoFechado: false,
        },
      ],
    });

    const lista = await itens().expect(200);
    expect(lista.body).toEqual([
      {
        itemOsId: itemA,
        os: { id: osId, numero: '1/2026' },
        perfil: 'Analista de Sistemas',
        vigenciaInicio: '2026-02-01',
        vigenciaFim: '2026-12-31',
        horas: '100.000000',
        horasConsumidas: '7.500000',
        saldoHoras: '92.500000',
        saldoMinutos: 5550,
      },
      {
        itemOsId: itemD,
        os: { id: osId, numero: '1/2026' },
        perfil: 'Desenvolvedor',
        vigenciaInicio: '2026-02-01',
        vigenciaFim: '2026-12-31',
        horas: '7.250000',
        horasConsumidas: '0.000000',
        saldoHoras: '7.250000',
        saldoMinutos: 435,
      },
    ]);
  });

  it('horários que se encostam no mesmo dia são aceitos', async () => {
    await lancar(entrada({ entrada: '08:00', saida: '12:00' })).expect(201);
    await lancar(
      entrada({ entrada: '12:00', saida: '14:00', itemOsId: itemD }),
    ).expect(201);
    const mes = await doMes('2026-12').expect(200);
    expect(mes.body.lancamentos).toHaveLength(2);
    expect(mes.body.totais.minutos).toBe(360);
  });

  it('o mês traz só os da própria pessoa e só do mês pedido', async () => {
    const bruno = ids['Bruno Lima'];
    await alocar(osId, itemA, bruno);
    await lancar(
      entrada({ data: '2026-11-30', entrada: '08:00', saida: '09:00' }),
    ).expect(201);
    await lancar(
      entrada({ data: '2026-12-01', entrada: '08:00', saida: '09:30' }),
    ).expect(201);
    await lancar(
      entrada({ data: '2026-12-03', entrada: '08:00', saida: '08:30' }),
    ).expect(201);
    await lancar(
      entrada({ data: '2026-12-02', entrada: '08:00', saida: '08:45' }),
      bruno,
    ).expect(201);

    const dez = await doMes('2026-12').expect(200);
    expect(dez.body.lancamentos.map((l: { data: string }) => l.data)).toEqual([
      '2026-12-03',
      '2026-12-01',
    ]);
    expect(dez.body.totais.minutos).toBe(120);

    const nov = await doMes('2026-11').expect(200);
    expect(nov.body.lancamentos).toHaveLength(1);
    expect(nov.body.totais.minutos).toBe(60);
  });

  it('quem saiu da OS continua vendo as horas dela', async () => {
    const { body } = await lancar(entrada()).expect(201);
    await ds.query(
      `UPDATE apontamentos SET situacao = 'aprovado', decidido_por = $2, decidido_em = now()
        WHERE id = $1`,
      [body.id, ids['Ana Souza']],
    );
    for (const item of [itemA, itemD]) {
      await http()
        .delete(`/api/ordens-servico/${osId}/itens/${item}/alocacoes/${carla}`)
        .expect(204);
    }
    const dez = await doMes('2026-12').expect(200);
    expect(dez.body.lancamentos).toMatchObject([
      { id: body.id, os: { numero: '1/2026' } },
    ]);
  });

  it('/itens não traz item de OS suspensa nem item sem alocação', async () => {
    const outra = await criarOs({
      ...base(),
      numero: '3/2026',
      processoSei: '359.00000003/2026-03',
    });
    const outraA = await itemOs(outra, ids['Analista de Sistemas']);
    await alocar(outra, outraA, carla);
    // O "Desenvolvedor" da outra OS fica sem a Carla.
    await http()
      .patch(`/api/ordens-servico/${osId}/situacao`)
      .send({ situacao: 'suspensa' })
      .expect(200);

    const lista = await itens().expect(200);
    expect(lista.body.map((i: { itemOsId: string }) => i.itemOsId)).toEqual([
      outraA,
    ]);
  });

  const NEGADO = { codigo: 'ERRO_HTTP_403', mensagem: 'Acesso negado.' };

  // As rotas de lançamento, com o cliente dado.
  const rotas = (cliente: () => ReturnType<typeof semLogin>) => [
    cliente().post('/api/apontamentos').send(entrada()),
    cliente().get('/api/apontamentos/itens'),
    cliente().get('/api/apontamentos?mes=2026-12'),
    cliente().delete(`/api/apontamentos/${INEXISTENTE}`),
  ];

  it('sem login recebe 401', async () => {
    for (const r of rotas(semLogin)) {
      const res = await r.expect(401);
      expect(res.body).toEqual({
        codigo: 'ERRO_HTTP_401',
        mensagem: 'Não autenticado.',
      });
    }
  });

  const contar = async (): Promise<number> =>
    Number((await ds.query('SELECT count(*) AS n FROM apontamentos'))[0].n);

  it('conta inativa recebe 401 ao lançar', async () => {
    await ds.query('UPDATE usuarios SET ativo = false');
    const antes = await contar();
    await lancar(entrada()).expect(401);
    expect(await contar()).toBe(antes);
  });

  it('depois de sair, o cookie recebe 401 ao lançar', async () => {
    const antes = await contar();
    await comoPessoa(carla).post('/api/auth/sair').expect(204);
    await lancar(entrada()).expect(401);
    expect(await contar()).toBe(antes);
  });

  it('gestor (Ana) recebe 403', async () => {
    const antes = await contar();
    for (const r of rotas(() => comoPessoa(ids['Ana Souza']))) {
      expect((await r.expect(403)).body).toEqual(NEGADO);
    }
    expect(await contar()).toBe(antes);
  });

  it('administrador recebe 403: não tem pessoa nem unidade', async () => {
    const antes = await contar();
    for (const r of rotas(http)) {
      expect((await r.expect(403)).body).toEqual(NEGADO);
    }
    expect(await contar()).toBe(antes);
  });

  describe('o administrador, por outra pessoa (DN-47)', () => {
    let chefe: string;
    beforeEach(async () => {
      const pessoaId = await um(
        `SELECT id FROM pessoas WHERE nome = 'Administrador de Teste'`,
      );
      chefe = (await abrirSessao(ds, ['administrador'], { pessoaId })).cookie;
    });
    const admin = () => comCookie(app, chefe);

    it('escolhe entre quem está alocado ou já lançou', async () => {
      const nomes = async () =>
        (await admin().get('/api/apontamentos/pessoas').expect(200)).body.map(
          (p: { nome: string }) => p.nome,
        );
      expect(await nomes()).toEqual(['Carla Dias']);
      await inserirApontamento(ds, {
        pessoaId: ids['Bruno Lima'],
        itemOsId: itemA,
        data: '2026-12-01',
        minutos: 60,
      });
      expect(await nomes()).toEqual(['Bruno Lima', 'Carla Dias']);
    });

    it('vê e lança as horas da pessoa, com as regras dela, e fica escrito quem lançou', async () => {
      const pessoa = carla;
      const meus = (await itens().expect(200)).body;
      const { body: dela } = await admin()
        .get('/api/apontamentos/itens')
        .query({ pessoa })
        .expect(200);
      expect(dela).toEqual(meus);

      await lancar(entrada({ entrada: '08:00', saida: '10:00' })).expect(201);
      const dia = await admin()
        .get('/api/apontamentos/dia')
        .query({ pessoa, data: '2026-12-01' })
        .expect(200);
      expect(dia.body).toHaveLength(1);
      const porEla = (corpo: object) =>
        admin().post('/api/apontamentos').query({ pessoa }).send(corpo);
      const sobreposto = await porEla(
        entrada({ entrada: '09:00', saida: '11:00' }),
      ).expect(422);
      expect(sobreposto.body.codigo).toBe('AP_HORARIO_SOBREPOSTO');
      await porEla(entrada({ entrada: '10:00', saida: '12:00' })).expect(201);

      const { body: mes } = await doMes('2026-12').expect(200);
      expect(
        mes.lancamentos.map((l: { entrada: string; lancadoPor: string }) => [
          l.entrada,
          l.lancadoPor,
        ]),
      ).toEqual([
        ['10:00', 'Administrador de Teste'],
        ['08:00', null],
      ]);
      const doChefe = await admin()
        .get('/api/apontamentos')
        .query({ mes: '2026-12', pessoa })
        .expect(200);
      expect(doChefe.body).toEqual(mes);
    });

    it('exclui só o recusado, e fica escrito quem excluiu', async () => {
      const base = { pessoaId: carla, itemOsId: itemA, minutos: 60 };
      const pendente = await inserirApontamento(ds, {
        ...base,
        data: '2026-12-01',
      });
      const recusado = await inserirApontamento(ds, {
        ...base,
        data: '2026-12-02',
        situacao: 'recusado',
        decididoPor: ids['Ana Souza'],
      });
      const excluir = (id: string, pessoa?: string) =>
        admin()
          .delete(`/api/apontamentos/${id}`)
          .query(pessoa ? { pessoa } : {});
      await excluir(recusado).expect(404);
      await excluir(recusado, ids['Bruno Lima']).expect(404);
      const res = await excluir(pendente, carla).expect(422);
      expect(res.body.codigo).toBe('AP_NAO_EXCLUIVEL');
      await excluir(recusado, carla).expect(204);
      expect(
        await ds.query(
          `SELECT p.nome FROM apontamentos a JOIN pessoas p ON p.id = a.excluido_por`,
        ),
      ).toEqual([{ nome: 'Administrador de Teste' }]);
    });

    it('pessoa que não existe responde 404, e fora do formato, 400', async () => {
      const pedir = (pessoa: string) =>
        admin().get('/api/apontamentos/itens').query({ pessoa });
      await pedir(INEXISTENTE).expect(404);
      await pedir('abc').expect(400);
    });

    it('o ATE não vê nem age por outra pessoa; o próprio id vale', async () => {
      const bruno = () => comoPessoa(ids['Bruno Lima']);
      await bruno().get('/api/apontamentos/pessoas').expect(403);
      const pessoa = carla;
      const antes = await contar();
      for (const r of [
        bruno().get('/api/apontamentos/itens').query({ pessoa }),
        bruno()
          .get('/api/apontamentos/dia')
          .query({ pessoa, data: '2026-12-01' }),
        bruno().get('/api/apontamentos').query({ pessoa, mes: '2026-12' }),
        bruno().post('/api/apontamentos').query({ pessoa }).send(entrada()),
        bruno().delete(`/api/apontamentos/${INEXISTENTE}`).query({ pessoa }),
      ]) {
        expect((await r.expect(403)).body).toEqual(NEGADO);
      }
      expect(await contar()).toBe(antes);
      await comoPessoa(carla)
        .get('/api/apontamentos/itens')
        .query({ pessoa })
        .expect(200);
    });
  });

  it('conta ATE sem pessoa ligada recebe 403', async () => {
    const { cookie } = await abrirSessao(ds, ['ate']);
    const antes = await contar();
    for (const r of rotas(() => comCookie(app, cookie))) {
      expect((await r.expect(403)).body).toEqual(NEGADO);
    }
    expect(await contar()).toBe(antes);
  });

  it('400 para hora fora de HH:MM ou ausente, atividade "   ", data "2026-13-01" e mes "2026-1"', async () => {
    for (const extra of [
      { entrada: '8:00' },
      { entrada: '24:00' },
      { saida: '16:60' },
      { saida: '16:30:15' },
      { saida: undefined },
      { entrada: undefined, saida: undefined, minutos: 450 },
      { atividade: '   ' },
      { data: '2026-13-01' },
    ]) {
      const res = await lancar(entrada(extra)).expect(400);
      expect(res.body.codigo).toBe('ENTRADA_INVALIDA');
    }
    const res = await doMes('2026-1').expect(400);
    expect(res.body.codigo).toBe('ENTRADA_INVALIDA');
    expect(await ds.query('SELECT 1 FROM apontamentos')).toHaveLength(0);
  });

  it('AP_ITEM_INEXISTENTE', async () => {
    await esperarErro(
      entrada({ itemOsId: INEXISTENTE }),
      'AP_ITEM_INEXISTENTE',
    );
  });

  it('AP_SEM_ALOCACAO', async () => {
    await esperarErro(entrada(), 'AP_SEM_ALOCACAO', ids['Bruno Lima']);
  });

  it('AP_OS_NAO_ATIVA', async () => {
    await http()
      .patch(`/api/ordens-servico/${osId}/situacao`)
      .send({ situacao: 'suspensa' })
      .expect(200);
    await esperarErro(entrada(), 'AP_OS_NAO_ATIVA');
  });

  it('AP_DATA_FUTURA', async () => {
    const item = await osEmTornoDeHoje();
    const { amanha } = await datas();
    await esperarErro(
      entrada({
        itemOsId: item,
        data: amanha,
        entrada: '08:00',
        saida: '09:00',
      }),
      'AP_DATA_FUTURA',
    );
  });

  it('hoje em São Paulo é aceito', async () => {
    const item = await osEmTornoDeHoje();
    const { hoje } = await datas();
    await lancar(
      entrada({ itemOsId: item, data: hoje, entrada: '00:00', saida: '00:01' }),
    ).expect(201);
  });

  it('AP_DATA_FORA_DA_VIGENCIA', async () => {
    const mensagem = await esperarErro(
      entrada({ data: '2026-01-31' }),
      'AP_DATA_FORA_DA_VIGENCIA',
    );
    expect(mensagem).toBe(
      'A data fica fora da vigência da OS (01/02/2026 a 31/12/2026).',
    );
  });

  it('AP_LIMITE_DO_DIA', async () => {
    const primeiro = await lancar(
      entrada({ entrada: '00:00', saida: '13:00' }),
    ).expect(201);
    const mensagem = await esperarErro(
      entrada({
        entrada: '13:00',
        saida: '23:00',
        itemOsId: itemD,
        atividade: 'Codificação',
      }),
      'AP_LIMITE_DO_DIA',
    );
    expect(mensagem).toBe(
      'Com este lançamento, o dia 01/12/2026 passa de 20:00 h. Já lançadas no dia: 12:00 h.',
    );

    // Recusado não conta na soma do dia nem ocupa o horário.
    await ds.query(
      `UPDATE apontamentos
          SET situacao = 'recusado', motivo_recusa = 'Falta detalhar.',
              decidido_por = $2, decidido_em = now()
        WHERE id = $1`,
      [primeiro.body.id, ids['Ana Souza']],
    );
    await lancar(entrada({ entrada: '00:00', saida: '10:00' })).expect(201);
  });

  it('AP_SEM_SALDO', async () => {
    await lancar(
      entrada({ itemOsId: itemD, entrada: '08:00', saida: '16:00' }),
    ).expect(201);
    const mensagem = await esperarErro(
      entrada({
        itemOsId: itemD,
        entrada: '08:00',
        saida: '08:30',
        data: '2026-12-02',
      }),
      'AP_SEM_SALDO',
    );
    expect(mensagem).toBe(
      'O lançamento passa do saldo do item. Cabem 0:15 h neste item.',
    );
  });

  // Uma transação do teste segura a tabela de lançamentos até todas as requisições
  // estarem esperando no banco. Assim elas se cruzam de fato, e só as travas do
  // serviço fazem a segunda conferir depois de a primeira gravar.
  async function aoMesmoTempo(corpos: object[]) {
    const bloqueio = ds.createQueryRunner();
    await bloqueio.connect();
    await bloqueio.startTransaction();
    await bloqueio.query('LOCK TABLE apontamentos IN ACCESS EXCLUSIVE MODE');
    const pedidos = Promise.all(corpos.map((c) => lancar(c)));
    try {
      await esperarAte(async () => {
        const [{ n }] = await ds.query(
          `SELECT count(*)::int AS n FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        return n >= corpos.length;
      });
    } finally {
      await bloqueio.commitTransaction();
      await bloqueio.release();
    }
    return pedidos;
  }

  const minutosDe = async (id: string): Promise<number> =>
    (await ds.query('SELECT minutos FROM apontamentos WHERE id = $1', [id]))[0]
      .minutos;

  it.each([
    ['08:00', '17:00', 480],
    ['08:00', '14:00', 360],
    ['08:00', '14:01', 301],
  ])('%s às %s grava %i minutos', async (de, ate, minutos) => {
    const res = await lancar(entrada({ entrada: de, saida: ate })).expect(201);
    expect(await minutosDe(res.body.id)).toBe(minutos);
  });

  it.each([
    ['09:00', '09:00'],
    ['22:00', '02:00'],
  ])('AP_SAIDA_ANTES_DA_ENTRADA: %s às %s', async (de, ate) => {
    const mensagem = await esperarErro(
      entrada({ entrada: de, saida: ate }),
      'AP_SAIDA_ANTES_DA_ENTRADA',
    );
    expect(mensagem).toBe(
      'A saída precisa ser depois da entrada. Se foi depois da meia-noite, marque "Saída no dia seguinte".',
    );
  });

  describe('saída no dia seguinte (DN-25)', () => {
    const noite = (extra: object = {}) =>
      entrada({
        entrada: '22:00',
        saida: '02:00',
        saidaNoDiaSeguinte: true,
        ...extra,
      });

    it.each([
      ['22:00', '02:00', 240],
      ['18:00', '00:00', 360],
      ['20:00', '05:00', 480],
    ])('%s às %s grava %i minutos no dia da entrada', async (de, ate, min) => {
      const { body } = await lancar(noite({ entrada: de, saida: ate })).expect(
        201,
      );
      expect(await minutosDe(body.id)).toBe(min);
      const mes = await doMes('2026-12').expect(200);
      expect(mes.body.lancamentos).toMatchObject([
        { data: '2026-12-01', entrada: de, saida: ate, minutos: min },
      ]);
    });

    it.each(['22:00', '23:00'])(
      'AP_MAIS_DE_24H: entrada 22:00 e saída %s',
      async (saida) => {
        await esperarErro(noite({ saida }), 'AP_MAIS_DE_24H');
      },
    );

    it('a madrugada fica ocupada no dia seguinte, e a véspera também conta', async () => {
      await lancar(noite()).expect(201);
      const mensagem = await esperarErro(
        entrada({ data: '2026-12-02', entrada: '01:00', saida: '03:00' }),
        'AP_HORARIO_SOBREPOSTO',
      );
      expect(mensagem).toBe(
        'O horário se sobrepõe a outro lançamento seu em 01/12/2026: 22:00 às 02:00 do dia seguinte.',
      );
      await esperarErro(
        entrada({ entrada: '23:00', saida: '23:30' }),
        'AP_HORARIO_SOBREPOSTO',
      );
      // Encostar pode, dos dois lados.
      await lancar(
        entrada({ data: '2026-12-02', entrada: '02:00', saida: '03:00' }),
      ).expect(201);
      await lancar(entrada({ entrada: '21:00', saida: '22:00' })).expect(201);
    });

    it('o que já está na madrugada seguinte impede a virada', async () => {
      await lancar(
        entrada({ data: '2026-12-02', entrada: '01:00', saida: '03:00' }),
      ).expect(201);
      await esperarErro(noite(), 'AP_HORARIO_SOBREPOSTO');
      await lancar(noite({ saida: '01:00' })).expect(201);
    });

    it('AP_SAIDA_FUTURA: hoje, com a saída amanhã', async () => {
      const [{ hoje }] = await ds.query(
        `SELECT to_char((now() AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM-DD') AS hoje`,
      );
      await ds.query(
        `UPDATE ordens_servico SET vigencia_fim = '2099-12-31' WHERE id = $1`,
        [osId],
      );
      await esperarErro(
        noite({ data: hoje, entrada: '00:02', saida: '00:01' }),
        'AP_SAIDA_FUTURA',
      );
    });

    it('400 quando não é verdadeiro ou falso', async () => {
      await lancar(noite({ saidaNoDiaSeguinte: 'sim' })).expect(400);
    });
  });

  describe('AP_HORARIO_SOBREPOSTO', () => {
    beforeEach(async () => {
      await lancar(entrada({ entrada: '09:00', saida: '12:00' })).expect(201);
    });

    it.each([
      ['o mesmo horário', '09:00', '12:00'],
      ['começa dentro', '11:59', '13:00'],
      ['termina dentro', '08:00', '09:01'],
      ['fica dentro', '10:00', '11:00'],
      ['cobre o outro', '08:00', '13:00'],
    ])('%s, mesmo em outro item', async (_caso, de, ate) => {
      const mensagem = await esperarErro(
        entrada({ entrada: de, saida: ate, itemOsId: itemD }),
        'AP_HORARIO_SOBREPOSTO',
      );
      expect(mensagem).toBe(
        'O horário se sobrepõe a outro lançamento seu em 01/12/2026: 09:00 às 12:00.',
      );
    });

    it('encostar antes e depois é aceito', async () => {
      await lancar(entrada({ entrada: '08:00', saida: '09:00' })).expect(201);
      await lancar(entrada({ entrada: '12:00', saida: '13:00' })).expect(201);
    });

    it('outro dia e outra pessoa não contam', async () => {
      const mesmo = { entrada: '09:00', saida: '12:00' };
      await lancar(entrada({ ...mesmo, data: '2026-12-02' })).expect(201);
      const bruno = ids['Bruno Lima'];
      await alocar(osId, itemA, bruno);
      await lancar(entrada(mesmo), bruno).expect(201);
    });
  });

  it('lançamento antigo, sem horário, aparece com null e não bloqueia o horário', async () => {
    await inserirApontamento(ds, {
      pessoaId: carla,
      itemOsId: itemA,
      data: '2026-12-01',
      minutos: 60,
    });
    const mes = await doMes('2026-12').expect(200);
    expect(mes.body.lancamentos[0]).toMatchObject({
      entrada: null,
      saida: null,
      minutos: 60,
    });
    await lancar(entrada()).expect(201);
  });

  it('dois pedidos ao mesmo tempo no mesmo horário: só um entra', async () => {
    const respostas = await aoMesmoTempo([
      entrada({ entrada: '08:00', saida: '10:00' }),
      entrada({ entrada: '09:00', saida: '11:00' }),
    ]);
    const recusadas = respostas.filter((r) => r.status === 422);
    expect(respostas.filter((r) => r.status === 201)).toHaveLength(1);
    expect(recusadas.map((r) => r.body.codigo)).toEqual([
      'AP_HORARIO_SOBREPOSTO',
    ]);
  });

  it('AP_SAIDA_FUTURA: hoje, a saída não passa de agora', async () => {
    const item = await osEmTornoDeHoje();
    const [{ hoje, agora, depois }] = await ds.query(
      `SELECT to_char(t, 'YYYY-MM-DD') AS hoje, to_char(t, 'HH24:MI') AS agora,
              to_char(t + interval '2 minutes', 'HH24:MI') AS depois
         FROM (SELECT now() AT TIME ZONE 'America/Sao_Paulo' AS t) x`,
    );
    // Nos dois últimos minutos do dia não há saída futura no mesmo dia.
    if (depois > agora) {
      const mensagem = await esperarErro(
        entrada({
          itemOsId: item,
          data: hoje,
          entrada: '00:00',
          saida: depois,
        }),
        'AP_SAIDA_FUTURA',
      );
      expect(mensagem).toBe('A saída não pode ser depois de agora.');
    }
    // O lançamento de até 20 h cabe em qualquer hora do dia: usa o último minuto.
    if (agora > '00:00') {
      const [{ antes }] = await ds.query(
        `SELECT to_char($1::time - interval '1 minute', 'HH24:MI') AS antes`,
        [agora],
      );
      await lancar(
        entrada({ itemOsId: item, data: hoje, entrada: antes, saida: agora }),
      ).expect(201);
    }
  });

  it('concorrência no saldo', async () => {
    const os = await criarOs({
      ...base(),
      numero: '4/2026',
      processoSei: '359.00000004/2026-04',
      itens: [{ itemContratoId: ids['Analista de Sistemas'], horas: 10 }],
    });
    const item = await itemOs(os, ids['Analista de Sistemas']);
    await alocar(os, item, carla);

    const respostas = await aoMesmoTempo([
      entrada({
        itemOsId: item,
        entrada: '08:00',
        saida: '14:00',
        data: '2026-12-01',
      }),
      entrada({
        itemOsId: item,
        entrada: '08:00',
        saida: '14:00',
        data: '2026-12-02',
      }),
    ]);
    const status = respostas.map((r) => r.status).sort((a, b) => a - b);
    expect(status).toEqual([201, 422]);
    const recusada = respostas.find((r) => r.status === 422)!;
    expect(recusada.body.codigo).toBe('AP_SEM_SALDO');

    const [{ consumo }] = await ds.query(
      `SELECT (minutos / 60.0)::numeric(15,6)::text AS consumo
         FROM consumo_itens_os WHERE item_os_id = $1`,
      [item],
    );
    expect(consumo).toBe('6.000000');
  });
});
