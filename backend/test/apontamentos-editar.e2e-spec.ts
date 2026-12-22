import { INestApplication } from '@nestjs/common';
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

describe('Editar e excluir lançamento (e2e)', () => {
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
  const editar = (id: string, corpo: object, pessoa = carla) =>
    comoPessoa(pessoa).put(`/api/apontamentos/${id}`).send(corpo);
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
      entrada({ itemOsId: itemD, entrada: '08:00', saida: '16:16' }),
    );
    expect(res.status).toBe(422);
    expect(res.body.codigo).toBe('AP_SEM_SALDO');
    // O limite do dia também não conta o próprio lançamento: 1200 no dia cabe.
    await editar(
      id,
      entrada({ itemOsId: itemD, entrada: '08:00', saida: '16:15' }),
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
    const id = await lancado({ entrada: '11:00', saida: '22:00' });
    const res = await editar(
      id,
      entrada({ entrada: '11:00', saida: '22:01' }),
    ).expect(422);
    expect(res.body.codigo).toBe('AP_LIMITE_DO_DIA');
    expect((await linha(id)).minutos).toBe(600);
    // O dia já tem 1200 contando o próprio lançamento: manter 600 é aceito.
    await editar(id, entrada({ entrada: '11:00', saida: '22:00' })).expect(200);
  });

  it('editar não conta o próprio horário, mas recusa o de outro lançamento', async () => {
    await lancado({ entrada: '08:00', saida: '10:00' });
    const id = await lancado({ entrada: '10:00', saida: '12:00' });
    await editar(id, entrada({ entrada: '10:30', saida: '12:30' })).expect(200);
    const res = await editar(
      id,
      entrada({ entrada: '09:59', saida: '12:00' }),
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

  it('editar aprovado ou recusado responde AP_NAO_EDITAVEL', async () => {
    const aprovado = await lancado({ data: '2026-12-01' });
    const recusado = await lancado({ data: '2026-12-02' });
    await decidir(aprovado, 'aprovado');
    await decidir(recusado, 'recusado');
    // Vale também com a OS suspensa: a situação do lançamento vem antes.
    await situacaoDaOs('suspensa');
    for (const id of [aprovado, recusado]) {
      const res = await editar(
        id,
        entrada({ entrada: '08:00', saida: '08:30' }),
      ).expect(422);
      expect(res.body.codigo).toBe('AP_NAO_EDITAVEL');
    }
    expect((await linha(aprovado)).minutos).toBe(450);
  });

  it('editar lançamento de outra pessoa responde 404', async () => {
    const id = await lancado();
    await alocar(osId, itemA, ids['Bruno Lima']);
    const res = await editar(id, entrada(), ids['Bruno Lima']).expect(404);
    expect(res.body.codigo).toBe('NAO_ENCONTRADO');
    await editar(INEXISTENTE, entrada()).expect(404);
    await editar('abc', entrada()).expect(400);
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

  it('exclui pendente e o consumo cai', async () => {
    const id = await lancado({ entrada: '08:00', saida: '09:00' });
    expect(await consumoMinutos(itemA)).toBe(60);
    await excluir(id).expect(204);
    expect(await consumoMinutos(itemA)).toBe(0);
    expect(await linha(id)).toBeUndefined();
    await excluir(id).expect(404);
  });

  it('exclui recusado com a OS suspensa', async () => {
    const id = await lancado();
    await decidir(id, 'recusado');
    await situacaoDaOs('suspensa');
    await excluir(id).expect(204);
    expect(await linha(id)).toBeUndefined();
  });

  it('excluir aprovado responde AP_NAO_EXCLUIVEL', async () => {
    const id = await lancado();
    await decidir(id, 'aprovado');
    const res = await excluir(id).expect(422);
    expect(res.body.codigo).toBe('AP_NAO_EXCLUIVEL');
    expect(await linha(id)).toBeDefined();
  });

  it('excluir pendente com a OS suspensa responde AP_OS_NAO_ATIVA', async () => {
    const id = await lancado();
    await situacaoDaOs('suspensa');
    const res = await excluir(id).expect(422);
    expect(res.body.codigo).toBe('AP_OS_NAO_ATIVA');
    expect(await linha(id)).toBeDefined();
  });
});
