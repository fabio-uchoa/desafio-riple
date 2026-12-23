import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { semear } from '../src/database/seed.js';
import { abrirSessaoDoAdmin, comoAdmin } from './helpers/acesso.js';
import { criarApp } from './helpers/app.js';
import {
  comCookie,
  inserirApontamento,
  sessoesDasPessoas,
} from './helpers/apontamentos.js';
import { limparBanco } from './helpers/banco.js';

type Ids = Record<string, string>;
const INEXISTENTE = '00000000-0000-4000-8000-000000000000';

const JUSTIFICATIVA = 'Horário conferido no registro de acesso.';

describe('O gestor edita e o ATE exclui (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let ids: Ids;
  let osId: string;
  let itemA: string;
  let itemD: string;
  let carla: string;
  let ana: string;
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
    ana = ids['Ana Souza'];
    cookies = await sessoesDasPessoas(ds, {
      [carla]: 'ate',
      [ids['Bruno Lima']]: 'ate',
      [ana]: 'gestor',
      [ids['Diego Alves']]: 'gestor',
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
        { itemContratoId: ids['Desenvolvedor'], horas: 7.25 },
      ],
    };
  }

  // As chamadas de OS vão como administrador; as de horas, com a conta da pessoa.
  const http = () => comoAdmin(app);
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
  // Quem edita é o gestor, com a justificativa e a versão que ele viu: 0 é o nunca alterado.
  const editar = (id: string, corpo: object, pessoa = ana) =>
    comoPessoa(pessoa)
      .put(`/api/aprovacao/${id}`)
      .send({ versao: 0, justificativa: JUSTIFICATIVA, ...corpo });
  const excluir = (id: string, pessoa = carla) =>
    comoPessoa(pessoa).delete(`/api/apontamentos/${id}`);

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

  async function lancado(extra: object = {}): Promise<string> {
    const res = await lancar(entrada(extra)).expect(201);
    return res.body.id;
  }

  const situacaoDaOs = (situacao: string) =>
    http()
      .patch(`/api/ordens-servico/${osId}/situacao`)
      .send({ situacao })
      .expect(200);

  async function decidir(id: string, situacao: 'aprovado' | 'recusado') {
    await ds.query(
      `UPDATE apontamentos
          SET situacao = $2,
              motivo_recusa = CASE WHEN $2 = 'recusado' THEN 'Falta detalhar.' END,
              decidido_por = $3, decidido_em = now()
        WHERE id = $1`,
      [id, situacao, ids['Ana Souza']],
    );
  }

  const linha = async (id: string) =>
    (await ds.query('SELECT * FROM apontamentos WHERE id = $1', [id]))[0];

  const consumoMinutos = async (item: string): Promise<number> =>
    (
      await ds.query(
        'SELECT minutos::int AS m FROM consumo_itens_os WHERE item_os_id = $1',
        [item],
      )
    )[0].m;

  const alteracoes = (id: string) =>
    ds.query(
      `SELECT alterado_por, justificativa, antes, depois,
              alterado_em > now() - interval '1 minute' AS agora
         FROM apontamentos_alteracoes WHERE apontamento_id = $1
        ORDER BY alterado_em`,
      [id],
    );

  it('edita horas e atividade do pendente', async () => {
    const id = await lancado();
    const res = await editar(
      id,
      entrada({
        entrada: '08:00',
        saida: '10:00',
        atividade: 'Revisão do levantamento',
      }),
    ).expect(200);
    expect(res.body).toEqual({ id });
    const l = await linha(id);
    expect(l.minutos).toBe(120);
    expect(l.atividade).toBe('Revisão do levantamento');
    expect(l.situacao).toBe('pendente');
  });

  it('editar sem mudar as horas num item que está cheio é aceito', async () => {
    const id = await lancado({
      itemOsId: itemD,
      entrada: '08:00',
      saida: '16:15',
    });
    expect(await consumoMinutos(itemD)).toBe(435);
    await editar(
      id,
      entrada({
        itemOsId: itemD,
        entrada: '08:00',
        saida: '16:15',
        atividade: 'Outra descrição',
      }),
    ).expect(200);
    // Passar do saldo continua recusado.
    const res = await editar(
      id,
      entrada({
        itemOsId: itemD,
        entrada: '08:00',
        saida: '16:16',
        versao: 1,
      }),
    );
    expect(res.status).toBe(422);
    expect(res.body.codigo).toBe('AP_SEM_SALDO');
    // O tamanho exato do saldo cabe.
    await editar(
      id,
      entrada({
        itemOsId: itemD,
        entrada: '08:00',
        saida: '16:15',
        versao: 1,
      }),
    ).expect(200);
  });

  it('mover para o outro item em que a pessoa está alocada', async () => {
    const id = await lancado({ entrada: '08:00', saida: '09:00' });
    await editar(
      id,
      entrada({ itemOsId: itemD, entrada: '08:00', saida: '09:00' }),
    ).expect(200);
    expect((await linha(id)).item_os_id).toBe(itemD);
    expect(await consumoMinutos(itemD)).toBe(60);
    expect(await consumoMinutos(itemA)).toBe(0);
  });

  it('mover para item de outra OS em que a pessoa está alocada', async () => {
    const outraOs = await criarOs({ ...base(), numero: '2/2026' });
    const itemOutra = await itemOs(outraOs, ids['Analista de Sistemas']);
    await alocar(outraOs, itemOutra, carla);
    const id = await lancado({ entrada: '08:00', saida: '09:00' });
    expect(await consumoMinutos(itemA)).toBe(60);
    await editar(
      id,
      entrada({ itemOsId: itemOutra, entrada: '08:00', saida: '09:00' }),
    ).expect(200);
    expect((await linha(id)).item_os_id).toBe(itemOutra);
    expect(await consumoMinutos(itemOutra)).toBe(60);
    expect(await consumoMinutos(itemA)).toBe(0);
  });

  it('editar que passa de 1200 minutos no dia responde AP_LIMITE_DO_DIA', async () => {
    await lancado({ entrada: '00:00', saida: '11:00' });
    const id = await lancado({ entrada: '11:00', saida: '21:00' });
    const res = await editar(
      id,
      entrada({ entrada: '11:00', saida: '21:01' }),
    ).expect(422);
    expect(res.body.codigo).toBe('AP_LIMITE_DO_DIA');
    expect((await linha(id)).minutos).toBe(600);
    // O dia já tem 1200 contando o próprio lançamento: manter 600 é aceito.
    await editar(
      id,
      entrada({
        entrada: '11:00',
        saida: '21:00',
        atividade: 'Outra descrição',
      }),
    ).expect(200);
  });

  it('editar não conta o próprio horário, mas recusa o de outro lançamento', async () => {
    await lancado({ entrada: '08:00', saida: '10:00' });
    const id = await lancado({ entrada: '10:00', saida: '12:00' });
    await editar(id, entrada({ entrada: '10:30', saida: '12:30' })).expect(200);
    const res = await editar(
      id,
      entrada({ versao: 1, entrada: '09:59', saida: '12:00' }),
    ).expect(422);
    expect(res.body.codigo).toBe('AP_HORARIO_SOBREPOSTO');
    expect(await linha(id)).toMatchObject({
      hora_entrada: '10:30:00',
      hora_saida: '12:30:00',
      minutos: 120,
    });
  });

  it('editar um lançamento antigo grava o horário', async () => {
    const id = await inserirApontamento(ds, {
      pessoaId: carla,
      itemOsId: itemA,
      data: '2026-12-01',
      minutos: 60,
    });
    await editar(id, entrada({ entrada: '08:00', saida: '17:00' })).expect(200);
    expect(await linha(id)).toMatchObject({
      hora_entrada: '08:00:00',
      hora_saida: '17:00:00',
      minutos: 480,
    });
  });

  it('corrige um aprovado: a situação e a decisão ficam, e o consumo acompanha', async () => {
    const id = await lancado();
    await decidir(id, 'aprovado');
    const antes = await linha(id);
    expect(await consumoMinutos(itemA)).toBe(450);
    await editar(id, entrada({ entrada: '08:00', saida: '12:00' })).expect(200);
    expect(await linha(id)).toMatchObject({
      situacao: 'aprovado',
      minutos: 240,
      decidido_por: ana,
      decidido_em: antes.decidido_em,
    });
    expect(await consumoMinutos(itemA)).toBe(240);
  });

  it('corrige o aprovado de quem já saiu do item, mas não leva outro lançamento dela para lá', async () => {
    const id = await lancado();
    await decidir(id, 'aprovado');
    const noOutroItem = await lancado({
      itemOsId: itemD,
      data: '2026-12-02',
      saida: '09:00',
    });
    await http()
      .delete(`/api/ordens-servico/${osId}/itens/${itemA}/alocacoes/${carla}`)
      .expect(204);
    await editar(id, entrada({ saida: '12:00' })).expect(200);
    expect(await consumoMinutos(itemA)).toBe(240);
    const res = await editar(
      noOutroItem,
      entrada({ data: '2026-12-02', saida: '09:00' }),
    ).expect(422);
    expect(res.body.codigo).toBe('AP_SEM_ALOCACAO');
  });

  it('recusado responde AP_NAO_EDITAVEL, mesmo com a OS suspensa', async () => {
    const id = await lancado();
    await decidir(id, 'recusado');
    await situacaoDaOs('suspensa');
    const res = await editar(
      id,
      entrada({ entrada: '08:00', saida: '08:30' }),
    ).expect(422);
    expect(res.body.codigo).toBe('AP_NAO_EDITAVEL');
    expect((await linha(id)).minutos).toBe(450);
  });

  it('id inexistente responde 404 e malformado, 400', async () => {
    await editar(INEXISTENTE, entrada()).expect(404);
    await editar('abc', entrada()).expect(400);
  });

  describe('quem edita', () => {
    it('o ATE não edita: a rota dele não existe mais e a do gestor responde 403', async () => {
      const id = await lancado();
      const corpo = {
        ...entrada({ saida: '09:00' }),
        justificativa: JUSTIFICATIVA,
      };
      await comoPessoa(carla)
        .put(`/api/apontamentos/${id}`)
        .send(corpo)
        .expect(404);
      const res = await editar(id, corpo, carla).expect(403);
      expect(res.body.codigo).toBe('ERRO_HTTP_403');
      expect((await linha(id)).minutos).toBe(450);
      expect(await alteracoes(id)).toHaveLength(0);
    });

    it('administrador recebe 403 e sem login, 401', async () => {
      const id = await lancado();
      const corpo = { ...entrada(), justificativa: JUSTIFICATIVA };
      await http().put(`/api/aprovacao/${id}`).send(corpo).expect(403);
      await http().get(`/api/aprovacao/${id}/itens`).expect(403);
      await request(app.getHttpServer())
        .put(`/api/aprovacao/${id}`)
        .send(corpo)
        .expect(401);
    });

    it('gestor de outra unidade responde AP_FORA_DA_UNIDADE', async () => {
      const id = await lancado();
      const diego = ids['Diego Alves'];
      const res = await editar(id, entrada({ saida: '09:00' }), diego);
      expect(res.status).toBe(422);
      expect(res.body.codigo).toBe('AP_FORA_DA_UNIDADE');
      const itens = await comoPessoa(diego).get(`/api/aprovacao/${id}/itens`);
      expect(itens.body.codigo).toBe('AP_FORA_DA_UNIDADE');
      expect((await linha(id)).minutos).toBe(450);
    });

    it('não move para item de OS fora das unidades do gestor', async () => {
      const id = await lancado({ entrada: '08:00', saida: '09:00' });
      const outraOs = await criarOs({ ...base(), numero: '2/2026' });
      const itemOutra = await itemOs(outraOs, ids['Analista de Sistemas']);
      await alocar(outraOs, itemOutra, carla);
      // A Carla continua alocada, mas a OS passa para a outra diretoria.
      await ds.query(
        'UPDATE ordens_servico SET unidade_id = $2 WHERE id = $1',
        [
          outraOs,
          await um(
            `SELECT id FROM unidades WHERE nome = 'Diretoria Administrativa'`,
          ),
        ],
      );
      const res = await editar(
        id,
        entrada({ itemOsId: itemOutra, entrada: '08:00', saida: '09:00' }),
      ).expect(422);
      expect(res.body.codigo).toBe('AP_FORA_DA_UNIDADE');
      expect((await linha(id)).item_os_id).toBe(itemA);
    });

    it('com os perfis ATE e gestor, ninguém edita os próprios lançamentos', async () => {
      const id = await lancado();
      await ds.query(`UPDATE pessoas SET unidade_id = $2 WHERE id = $1`, [
        carla,
        ids.un,
      ]);
      await ds.query(
        `INSERT INTO usuarios_perfis (usuario_id, perfil)
         SELECT id, 'gestor' FROM usuarios WHERE pessoa_id = $1`,
        [carla],
      );
      const res = await editar(id, entrada({ saida: '09:00' }), carla);
      expect(res.status).toBe(422);
      expect(res.body).toEqual({
        codigo: 'AP_PROPRIO_LANCAMENTO',
        mensagem: 'Ninguém altera os próprios lançamentos.',
      });
      expect((await linha(id)).minutos).toBe(450);
    });

    it('as conferências valem para a pessoa do lançamento, não para o gestor', async () => {
      const id = await lancado();
      await lancado({ data: '2026-12-02', entrada: '08:00', saida: '10:00' });
      const mover = await editar(
        id,
        entrada({ data: '2026-12-02', entrada: '09:00', saida: '11:00' }),
      ).expect(422);
      expect(mover.body).toEqual({
        codigo: 'AP_HORARIO_SOBREPOSTO',
        mensagem:
          'O horário se sobrepõe a outro lançamento da pessoa em 02/12/2026: 08:00 às 10:00.',
      });
      await ds.query('DELETE FROM alocacoes WHERE item_os_id = $1', [itemD]);
      const item = await editar(id, entrada({ itemOsId: itemD })).expect(422);
      expect(item.body.codigo).toBe('AP_SEM_ALOCACAO');
    });
  });

  describe('justificativa e registro da alteração', () => {
    it.each([
      ['vazia', ''],
      ['só espaços', ' '.repeat(30)],
      ['com 19 caracteres, sem contar as pontas', `  ${'a'.repeat(19)}  `],
    ])('%s responde AP_JUSTIFICATIVA_CURTA', async (_caso, justificativa) => {
      const id = await lancado();
      const res = await editar(id, {
        ...entrada({ saida: '09:00' }),
        justificativa,
      }).expect(422);
      expect(res.body).toEqual({
        codigo: 'AP_JUSTIFICATIVA_CURTA',
        mensagem: 'A justificativa precisa ter pelo menos 20 caracteres.',
      });
      expect((await linha(id)).minutos).toBe(450);
      expect(await alteracoes(id)).toHaveLength(0);
    });

    it('com 20 caracteres é aceita; ausente ou com 501 responde 400', async () => {
      const id = await lancado();
      for (const justificativa of [undefined, 'a'.repeat(501)]) {
        await editar(id, { ...entrada(), justificativa }).expect(400);
      }
      await editar(id, {
        ...entrada({ saida: '09:00' }),
        justificativa: 'a'.repeat(20),
      }).expect(200);
    });

    it('guarda quem, quando, antes e depois de cada alteração', async () => {
      const id = await lancado();
      await editar(
        id,
        entrada({
          itemOsId: itemD,
          data: '2026-12-02',
          entrada: '09:00',
          saida: '10:00',
          atividade: 'Codificação',
        }),
      ).expect(200);
      await editar(
        id,
        entrada({
          itemOsId: itemD,
          data: '2026-12-02',
          entrada: '09:00',
          saida: '11:00',
          atividade: 'Codificação',
          versao: 1,
          justificativa: 'A pessoa saiu uma hora mais tarde.',
        }),
      ).expect(200);
      const lista = await alteracoes(id);
      expect(lista).toHaveLength(2);
      const primeira = {
        itemOsId: itemA,
        os: '1/2026',
        perfil: 'Analista de Sistemas',
        data: '2026-12-01',
        entrada: '08:00',
        saida: '16:30',
        minutos: 450,
        atividade: 'Levantamento de requisitos',
      };
      const segunda = {
        itemOsId: itemD,
        os: '1/2026',
        perfil: 'Desenvolvedor',
        data: '2026-12-02',
        entrada: '09:00',
        saida: '10:00',
        minutos: 60,
        atividade: 'Codificação',
      };
      expect(lista[0]).toEqual({
        alterado_por: ana,
        justificativa: JUSTIFICATIVA,
        antes: primeira,
        depois: segunda,
        agora: true,
      });
      expect(lista[1]).toMatchObject({
        justificativa: 'A pessoa saiu uma hora mais tarde.',
        antes: segunda,
        depois: { ...segunda, saida: '11:00', minutos: 120 },
      });
    });

    it('sem mudar nada responde AP_SEM_ALTERACAO e nada é registrado', async () => {
      const id = await lancado();
      const res = await editar(id, entrada()).expect(422);
      expect(res.body.codigo).toBe('AP_SEM_ALTERACAO');
      expect(await alteracoes(id)).toHaveLength(0);
    });

    it('o ATE vê a última alteração no mês: quem, quando e o motivo', async () => {
      const id = await lancado();
      const doMes = async () =>
        (
          await comoPessoa(carla)
            .get('/api/apontamentos')
            .query({ mes: '2026-12' })
            .expect(200)
        ).body.lancamentos[0];
      expect((await doMes()).alteracao).toBeNull();
      await editar(id, entrada({ saida: '10:00' })).expect(200);
      await editar(
        id,
        entrada({
          saida: '11:00',
          versao: 1,
          justificativa: 'A pessoa saiu uma hora mais tarde.',
        }),
      ).expect(200);
      const [{ hoje }] = await ds.query(
        `SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date::text AS hoje`,
      );
      expect((await doMes()).alteracao).toEqual({
        por: 'Ana Souza',
        em: hoje,
        justificativa: 'A pessoa saiu uma hora mais tarde.',
      });
    });
  });

  it('os itens do gestor são os da pessoa do lançamento, só de OS das unidades dele', async () => {
    const id = await lancado();
    await alocar(osId, itemA, ids['Bruno Lima']);
    const foraOs = await criarOs({ ...base(), numero: '2/2026' });
    const itemFora = await itemOs(foraOs, ids['Analista de Sistemas']);
    await alocar(foraOs, itemFora, carla);
    await ds.query('UPDATE ordens_servico SET unidade_id = $2 WHERE id = $1', [
      foraOs,
      await um(
        `SELECT id FROM unidades WHERE nome = 'Diretoria Administrativa'`,
      ),
    ]);
    const res = await comoPessoa(ana)
      .get(`/api/aprovacao/${id}/itens`)
      .expect(200);
    expect(res.body.map((i: { itemOsId: string }) => i.itemOsId)).toEqual([
      itemA,
      itemD,
    ]);
    expect(res.body[0]).toMatchObject({
      os: { id: osId, numero: '1/2026' },
      perfil: 'Analista de Sistemas',
      saldoMinutos: 5550,
    });
    await comoPessoa(ana)
      .get(`/api/aprovacao/${INEXISTENTE}/itens`)
      .expect(404);
  });

  // Segura `tabela` até os pedidos estarem todos esperando no banco: assim eles se cruzam de fato.
  async function cruzar<T>(tabela: string, pedidos: () => Promise<T>[]) {
    const bloqueio = ds.createQueryRunner();
    await bloqueio.connect();
    await bloqueio.startTransaction();
    await bloqueio.query(`LOCK TABLE ${tabela} IN ACCESS EXCLUSIVE MODE`);
    const lista = pedidos();
    const todos = Promise.all(lista);
    try {
      for (let i = 0; ; i++) {
        const [{ n }] = await ds.query(
          `SELECT count(*)::int AS n FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        if (n >= lista.length) break;
        if (i > 100) throw new Error('Tempo esgotado esperando os pedidos.');
        await new Promise((ok) => setTimeout(ok, 20));
      }
    } finally {
      await bloqueio.commitTransaction();
      await bloqueio.release();
    }
    return todos;
  }

  /** Segura as linhas dadas, dispara o pedido, espera ele parar na trava, muda e solta. */
  async function mudarEnquantoEspera<T>(
    travar: string,
    mudar: string,
    params: unknown[],
    pedido: () => Promise<T>,
  ): Promise<T> {
    const outro = ds.createQueryRunner();
    await outro.connect();
    await outro.startTransaction();
    await outro.query(travar);
    const resposta = pedido();
    try {
      for (let i = 0; ; i++) {
        const [{ n }] = await ds.query(
          `SELECT count(*)::int AS n FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        if (n > 0) break;
        if (i > 100) throw new Error('Tempo esgotado esperando o pedido.');
        await new Promise((ok) => setTimeout(ok, 20));
      }
      await outro.query(mudar, params);
    } finally {
      await outro.commitTransaction();
      await outro.release();
    }
    return resposta;
  }

  it('aprovar e recusar esperam a troca de item em curso e valem para o lançamento novo', async () => {
    const decisoes = [
      {
        sufixo: '',
        corpo: { motivo: 'Falta detalhar', versao: 0 },
        situacao: 'recusado',
      },
      { sufixo: 'aprovar', corpo: {}, situacao: 'aprovado' },
    ];
    for (const [i, d] of decisoes.entries()) {
      const id = await lancado({ data: `2026-12-0${i + 1}`, saida: '09:00' });
      const res = await mudarEnquantoEspera(
        'SELECT 1 FROM apontamentos FOR UPDATE',
        'UPDATE apontamentos SET item_os_id = $2 WHERE id = $1',
        [id, itemD],
        () =>
          (d.sufixo === 'aprovar'
            ? comoPessoa(ana)
                .post('/api/aprovacao/aprovar')
                .send({ lancamentos: [{ id, versao: 0 }] })
            : comoPessoa(ana).post(`/api/aprovacao/${id}/recusar`).send(d.corpo)
          ).then((r) => r),
      );
      expect(res.body).not.toHaveProperty('codigo');
      expect(res.status).toBe(200);
      expect((await linha(id)).situacao).toBe(d.situacao);
    }
  });

  it('se outro gestor leva o lançamento para outra OS durante a espera, a edição pede para refazer', async () => {
    const outraOs = await criarOs({ ...base(), numero: '2/2026' });
    const itemOutra = await itemOs(outraOs, ids['Analista de Sistemas']);
    await alocar(outraOs, itemOutra, carla);
    const id = await lancado({ saida: '09:00' });
    const res = await mudarEnquantoEspera(
      'SELECT 1 FROM ordens_servico FOR UPDATE',
      'UPDATE apontamentos SET item_os_id = $2 WHERE id = $1',
      [id, itemOutra],
      () => editar(id, entrada({ saida: '10:00' })).then((r) => r),
    );
    expect(res.status).toBe(422);
    expect(res.body).toEqual({
      codigo: 'AP_ALTERADO_AGORA',
      mensagem:
        'Este lançamento foi alterado depois que você abriu a tela. Confira os valores novos e tente de novo.',
    });
    expect(await alteracoes(id)).toHaveLength(0);
  });

  it('quem editou a versão velha não grava por cima da edição do outro gestor', async () => {
    const id = await lancado({ saida: '09:00' });
    await editar(id, entrada({ saida: '10:00' })).expect(200);
    const res = await editar(id, entrada({ saida: '11:00' })).expect(422);
    expect(res.body.codigo).toBe('AP_ALTERADO_AGORA');
    expect((await linha(id)).minutos).toBe(120);
    expect(await alteracoes(id)).toHaveLength(1);
    await editar(id, entrada({ saida: '11:00', versao: 1 })).expect(200);
    await editar(id, entrada({ versao: undefined })).expect(400);
  });

  it('duas edições do mesmo lançamento ao mesmo tempo: só a primeira grava', async () => {
    const id = await lancado({ saida: '09:00' });
    const respostas = await cruzar('apontamentos', () =>
      ['10:00', '11:00'].map((saida) =>
        editar(id, entrada({ saida })).then((r) => r),
      ),
    );
    expect(respostas.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 422,
    ]);
    expect(respostas.find((r) => r.status === 422)!.body.codigo).toBe(
      'AP_ALTERADO_AGORA',
    );
    expect(await alteracoes(id)).toHaveLength(1);
  });

  it('aprovar que esperou uma edição em curso não aprova o valor novo sem o gestor ver', async () => {
    const id = await lancado({ saida: '09:00' });
    const res = await mudarEnquantoEspera(
      'SELECT 1 FROM apontamentos FOR UPDATE',
      `INSERT INTO apontamentos_alteracoes
         (apontamento_id, alterado_por, justificativa, antes, depois)
       VALUES ($1, $2, $3, '{}', '{}')`,
      [id, ana, JUSTIFICATIVA],
      () =>
        comoPessoa(ana)
          .post('/api/aprovacao/aprovar')
          .send({ lancamentos: [{ id, versao: 0 }] })
          .then((r) => r),
    );
    expect(res.body.codigo).toBe('AP_ALTERADO_AGORA');
    expect((await linha(id)).situacao).toBe('pendente');
  });

  it('emoji conta como um caractere na justificativa', async () => {
    const id = await lancado({ saida: '09:00' });
    const com = (justificativa: string) =>
      comoPessoa(ana)
        .put(`/api/aprovacao/${id}`)
        .send({ ...entrada({ saida: '10:00' }), versao: 0, justificativa });
    const res = await com(`${'x'.repeat(18)}\u{1F600}`).expect(422);
    expect(res.body.codigo).toBe('AP_JUSTIFICATIVA_CURTA');
    await com(`${'x'.repeat(19)}\u{1F600}`).expect(200);
  });

  it('duas edições ao mesmo tempo não passam juntas do saldo do item', async () => {
    const um = await lancado({ data: '2026-12-01', saida: '09:00' });
    const dois = await lancado({ data: '2026-12-02', saida: '09:00' });
    // O item D tem 7,25 h: cabe um lançamento de 4 h, não os dois.
    const para = (data: string) =>
      entrada({ itemOsId: itemD, data, entrada: '08:00', saida: '12:00' });
    const respostas = await cruzar('apontamentos', () => [
      editar(um, para('2026-12-01')).then((r) => r),
      editar(dois, para('2026-12-02')).then((r) => r),
    ]);
    expect(respostas.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 422,
    ]);
    expect(respostas.find((r) => r.status === 422)!.body.codigo).toBe(
      'AP_SEM_SALDO',
    );
    expect(await consumoMinutos(itemD)).toBe(240);
  });

  it('dois gestores que lançam, um editando o lançamento do outro, não se travam', async () => {
    const bruno = ids['Bruno Lima'];
    await ds.query('UPDATE pessoas SET unidade_id = $1 WHERE id = ANY($2)', [
      ids.un,
      [carla, bruno],
    ]);
    await ds.query(
      `INSERT INTO usuarios_perfis (usuario_id, perfil)
       SELECT id, 'gestor' FROM usuarios WHERE pessoa_id = ANY($1)`,
      [[carla, bruno]],
    );
    const outraOs = await criarOs({ ...base(), numero: '2/2026' });
    const itemOutra = await itemOs(outraOs, ids['Analista de Sistemas']);
    await alocar(outraOs, itemOutra, bruno);
    const daCarla = await lancado();
    const doBruno = (
      await lancar(entrada({ itemOsId: itemOutra }), bruno).expect(201)
    ).body.id;
    const respostas = await cruzar('apontamentos_alteracoes', () => [
      editar(daCarla, entrada({ saida: '10:00' }), bruno).then((r) => r),
      editar(
        doBruno,
        entrada({ itemOsId: itemOutra, saida: '10:00' }),
        carla,
      ).then((r) => r),
    ]);
    expect(respostas.map((r) => r.status)).toEqual([200, 200]);
  });

  it('editar com a OS suspensa responde AP_OS_NAO_ATIVA', async () => {
    const id = await lancado();
    await situacaoDaOs('suspensa');
    const res = await editar(
      id,
      entrada({ entrada: '08:00', saida: '08:30' }),
    ).expect(422);
    expect(res.body.codigo).toBe('AP_OS_NAO_ATIVA');
    expect((await linha(id)).minutos).toBe(450);
  });

  it('excluir pendente responde AP_NAO_EXCLUIVEL e o consumo fica', async () => {
    const id = await lancado({ entrada: '08:00', saida: '09:00' });
    const res = await excluir(id).expect(422);
    expect(res.body).toEqual({
      codigo: 'AP_NAO_EXCLUIVEL',
      mensagem:
        'O lançamento está pendente e não pode ser excluído: só o recusado.',
    });
    expect(await consumoMinutos(itemA)).toBe(60);
  });

  it('exclui o recusado que o gestor tinha alterado, e o histórico fica guardado', async () => {
    const id = await lancado();
    await editar(id, entrada({ saida: '09:00' })).expect(200);
    await decidir(id, 'recusado');
    await excluir(id, ids['Bruno Lima']).expect(404);
    expect((await linha(id)).excluido_em).toBeNull();
    await excluir(id).expect(204);
    expect(await linha(id)).toMatchObject({
      situacao: 'recusado',
      minutos: 60,
      motivo_recusa: 'Falta detalhar.',
      decidido_por: ana,
      excluido_em: expect.any(Date),
    });
    expect(await alteracoes(id)).toMatchObject([
      { alterado_por: ana, justificativa: JUSTIFICATIVA },
    ]);
  });

  it('o excluído some para a pessoa e para o gestor, como se não existisse', async () => {
    const id = await lancado({ saida: '09:00' });
    await decidir(id, 'recusado');
    const doMes = async () =>
      (
        await comoPessoa(carla)
          .get('/api/apontamentos')
          .query({ mes: '2026-12' })
          .expect(200)
      ).body;
    expect((await doMes()).totais.recusados).toBe(60);
    await excluir(id).expect(204);
    const mes = await doMes();
    expect(mes.lancamentos).toEqual([]);
    expect(mes.totais.recusados).toBe(0);

    await excluir(id).expect(404);
    const gestor = comoPessoa(ana);
    await gestor.get(`/api/aprovacao/${id}/itens`).expect(404);
    await editar(id, entrada({ saida: '10:00' })).expect(404);
    await gestor
      .post(`/api/aprovacao/${id}/recusar`)
      .send({ motivo: 'Outro motivo', versao: 0 })
      .expect(404);
    const res = await gestor
      .post('/api/aprovacao/aprovar')
      .send({ lancamentos: [{ id, versao: 0 }] })
      .expect(422);
    expect(res.body.codigo).toBe('AP_LANCAMENTO_INEXISTENTE');
    // O horário fica livre para lançar de novo.
    await lancado({ saida: '09:00' });
  });

  it('o excluído não prende a alocação nem a vigência, só o item na OS', async () => {
    const id = await lancado({ data: '2026-12-20' });
    await decidir(id, 'recusado');
    await excluir(id).expect(204);
    await http()
      .put(`/api/ordens-servico/${osId}`)
      .send({ ...base(), vigenciaFim: '2026-12-10' })
      .expect(200);
    await http()
      .delete(`/api/ordens-servico/${osId}/itens/${itemA}/alocacoes/${carla}`)
      .expect(204);
    const res = await http()
      .put(`/api/ordens-servico/${osId}`)
      .send({ ...base(), itens: [base().itens[1]] })
      .expect(422);
    expect(res.body).toEqual({
      codigo: 'OS_ITEM_COM_APONTAMENTOS',
      mensagem:
        'O item "Analista de Sistemas" tem lançamentos excluídos guardados no histórico e não pode sair da OS.',
    });
  });

  it('exclui recusado com a OS suspensa', async () => {
    const id = await lancado();
    await decidir(id, 'recusado');
    await situacaoDaOs('suspensa');
    await excluir(id).expect(204);
    expect((await linha(id)).excluido_em).not.toBeNull();
  });

  it('excluir aprovado responde AP_NAO_EXCLUIVEL', async () => {
    const id = await lancado();
    await decidir(id, 'aprovado');
    const res = await excluir(id).expect(422);
    expect(res.body.codigo).toBe('AP_NAO_EXCLUIVEL');
    expect(await linha(id)).toBeDefined();
  });
});
