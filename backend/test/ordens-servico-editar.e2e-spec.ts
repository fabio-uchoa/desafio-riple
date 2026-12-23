import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { semear } from '../src/database/seed.js';
import { abrirSessaoDoAdmin, comoAdmin } from './helpers/acesso.js';
import { criarApp } from './helpers/app.js';
import { inserirApontamento } from './helpers/apontamentos.js';
import { limparBanco } from './helpers/banco.js';

type Ids = Record<string, string>;

describe('Editar OS e mudar situação (e2e)', () => {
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
    // O seed limpa as contas junto com as pessoas.
    await abrirSessaoDoAdmin(ds);
    ids = await carregarIds();
    const res = await comoAdmin(app)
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
    r.c2 = await um(`SELECT id FROM contratos WHERE numero = '0002'`);
    for (const perfil of [
      'Analista de Sistemas',
      'Desenvolvedor',
      'Gerente de Projetos',
      'Suporte',
    ]) {
      r[perfil] = await um(`SELECT id FROM itens_contrato WHERE perfil = $1`, [
        perfil,
      ]);
    }
    r.prj = await um(`SELECT id FROM projetos WHERE codigo = 'PRJ-001'`);
    r.esp1 = await um(`SELECT id FROM esps WHERE numero = 'ESP-001'`);
    r.esp2 = await um(`SELECT id FROM esps WHERE numero = 'ESP-002'`);
    r.un = await um(
      `SELECT id FROM unidades WHERE nome = 'Gerência de Sistemas'`,
    );
    r.pessoa = await um(`SELECT id FROM pessoas LIMIT 1`);
    r.ana = await um(`SELECT id FROM pessoas WHERE nome = 'Ana Souza'`);
    return r;
  }

  function base(extra: Record<string, unknown> = {}) {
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
      ...extra,
    };
  }

  const itens = (analista: number, dev: number) => [
    { itemContratoId: ids['Analista de Sistemas'], horas: analista },
    { itemContratoId: ids['Desenvolvedor'], horas: dev },
  ];

  const put = (id: string, corpo: unknown) =>
    comoAdmin(app)
      .put(`/api/ordens-servico/${id}`)
      .send(corpo as object);
  const patch = (id: string, corpo: unknown) =>
    comoAdmin(app)
      .patch(`/api/ordens-servico/${id}/situacao`)
      .send(corpo as object);

  async function esp(id: string) {
    const [r] = await ds.query(
      'SELECT valor_comprometido FROM esps WHERE id = $1',
      [id],
    );
    return r.valor_comprometido as string;
  }

  async function movs(espId: string, tipo: string) {
    return ds.query(
      'SELECT * FROM esp_movimentacoes WHERE esp_id = $1 AND tipo = $2 ORDER BY criado_em',
      [espId, tipo],
    );
  }

  async function alocar(item: string) {
    await ds.query(
      `INSERT INTO alocacoes (item_os_id, pessoa_id)
       SELECT id, $2 FROM itens_os WHERE os_id = $1 AND item_contrato_id = $3`,
      [osId, ids.pessoa, item],
    );
  }

  async function estadoIntacto() {
    expect(await esp(ids.esp1)).toBe('14000.00');
    expect(await esp(ids.esp2)).toBe('0.00');
    expect(await ds.query('SELECT 1 FROM esp_movimentacoes')).toHaveLength(1);
    const its = await ds.query(
      'SELECT horas FROM itens_os WHERE os_id = $1 ORDER BY horas',
      [osId],
    );
    expect(its.map((i: { horas: string }) => i.horas)).toEqual([
      '50.000000',
      '100.000000',
    ]);
  }

  it('reduzir item devolve a diferença', async () => {
    const res = await put(osId, base({ itens: itens(100, 30) })).expect(200);
    expect(res.body).toEqual({ id: osId });
    expect(await esp(ids.esp1)).toBe('12400.00');
    const m = await movs(ids.esp1, 'edicao_os');
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({
      os_id: osId,
      valor: '-1600.00',
      saldo_anterior: '186000.00',
      saldo_novo: '187600.00',
    });
  });

  it('editar mantém o preço gravado dos itens existentes', async () => {
    await ds.query(
      `UPDATE itens_contrato SET valor_unitario = valor_unitario + 10`,
    );
    await put(osId, base()).expect(200);
    expect(await esp(ids.esp1)).toBe('14000.00');
    expect(await movs(ids.esp1, 'edicao_os')).toHaveLength(0);
    const its = await ds.query(
      'SELECT valor_unitario FROM itens_os WHERE os_id = $1 ORDER BY valor_unitario',
      [osId],
    );
    expect(
      its.map((i: { valor_unitario: string }) => i.valor_unitario),
    ).toEqual(['80.00', '100.00']);
    // item novo entra com o preço atual do contrato
    await put(
      osId,
      base({
        itens: [
          ...itens(100, 50),
          { itemContratoId: ids['Gerente de Projetos'], horas: 1 },
        ],
      }),
    ).expect(200);
    const [g] = await ds.query(
      `SELECT io.valor_unitario FROM itens_os io JOIN itens_contrato ic ON ic.id = io.item_contrato_id
        WHERE io.os_id = $1 AND ic.perfil = 'Gerente de Projetos'`,
      [osId],
    );
    const [c] = await ds.query(
      `SELECT valor_unitario FROM itens_contrato WHERE perfil = 'Gerente de Projetos'`,
    );
    expect(g.valor_unitario).toBe(c.valor_unitario);
  });

  it('aumentar item consome a diferença', async () => {
    await put(osId, base({ itens: itens(150, 50) })).expect(200);
    expect(await esp(ids.esp1)).toBe('19000.00');
    const m = await movs(ids.esp1, 'edicao_os');
    expect(m).toHaveLength(1);
    expect(m[0].valor).toBe('5000.00');
  });

  it('editar sem mudar valor não grava movimentação', async () => {
    await put(osId, base({ processoSei: '359.00000002/2026-02' })).expect(200);
    expect(await movs(ids.esp1, 'edicao_os')).toHaveLength(0);
    expect(await esp(ids.esp1)).toBe('14000.00');
    const [os] = await ds.query(
      'SELECT processo_sei FROM ordens_servico WHERE id = $1',
      [osId],
    );
    expect(os.processo_sei).toBe('359.00000002/2026-02');
  });

  it('manter o mesmo número não é duplicidade; número de outra OS é', async () => {
    await put(osId, base()).expect(200);
    await comoAdmin(app)
      .post('/api/ordens-servico')
      .send(
        base({
          numero: '2/2026',
          itens: [{ itemContratoId: ids['Desenvolvedor'], horas: 1 }],
        }),
      )
      .expect(201);
    const res = await put(osId, base({ numero: '2/2026' })).expect(422);
    expect(res.body.codigo).toBe('OS_NUMERO_DUPLICADO');
  });

  it('o saldo do item ignora a própria OS', async () => {
    // Gerente tem 500 h: a OS usa 500 e é editada para 500 de novo.
    const gerente = [
      { itemContratoId: ids['Gerente de Projetos'], horas: 500 },
    ];
    await put(osId, base({ itens: gerente })).expect(200);
    await put(osId, base({ itens: gerente })).expect(200);
    const res = await put(
      osId,
      base({
        itens: [{ itemContratoId: ids['Gerente de Projetos'], horas: 501 }],
      }),
    ).expect(422);
    expect(res.body.codigo).toBe('OS_ITEM_SEM_SALDO');
  });

  it('OS_ESP_SEM_SALDO no aumento não muda nada', async () => {
    await put(osId, base({ itens: itens(100, 100000) })).expect(422);
    await estadoIntacto();
  });

  it('remover item apaga as alocações dele', async () => {
    await alocar(ids['Desenvolvedor']);
    await put(
      osId,
      base({
        itens: [{ itemContratoId: ids['Analista de Sistemas'], horas: 100 }],
      }),
    ).expect(200);
    expect(await ds.query('SELECT 1 FROM alocacoes')).toHaveLength(0);
    expect(await esp(ids.esp1)).toBe('10000.00');
    expect((await movs(ids.esp1, 'edicao_os'))[0].valor).toBe('-4000.00');
  });

  it('item que continua mantém as alocações', async () => {
    await alocar(ids['Analista de Sistemas']);
    await put(osId, base({ itens: itens(120, 50) })).expect(200);
    expect(await ds.query('SELECT 1 FROM alocacoes')).toHaveLength(1);
  });

  it('com alocações, mudar a ESP responde OS_NAO_EDITAVEL', async () => {
    await alocar(ids['Desenvolvedor']);
    const res = await put(osId, base({ espId: ids.esp2 })).expect(422);
    expect(res.body.codigo).toBe('OS_NAO_EDITAVEL');
    await estadoIntacto();
  });

  it('sem alocações, mudar a ESP move o valor entre as duas', async () => {
    await put(osId, base({ espId: ids.esp2 })).expect(200);
    expect(await esp(ids.esp1)).toBe('0.00');
    expect(await esp(ids.esp2)).toBe('14000.00');
    const antiga = await movs(ids.esp1, 'edicao_os');
    expect(antiga).toHaveLength(1);
    expect(antiga[0]).toMatchObject({ valor: '-14000.00', os_id: osId });
    const nova = await movs(ids.esp2, 'edicao_os');
    expect(nova).toHaveLength(1);
    expect(nova[0]).toMatchObject({
      valor: '14000.00',
      saldo_anterior: '50000.00',
      saldo_novo: '36000.00',
    });
    const [os] = await ds.query(
      'SELECT esp_id FROM ordens_servico WHERE id = $1',
      [osId],
    );
    expect(os.esp_id).toBe(ids.esp2);
  });

  it('mudar para ESP sem saldo não muda nada', async () => {
    await put(osId, base({ espId: ids.esp2, itens: itens(100, 700) })).expect(
      422,
    );
    await estadoIntacto();
  });

  it('cancelar libera a ESP', async () => {
    const res = await patch(osId, { situacao: 'cancelada' }).expect(200);
    expect(res.body).toEqual({ id: osId, situacao: 'cancelada' });
    expect(await esp(ids.esp1)).toBe('0.00');
    const m = await movs(ids.esp1, 'cancelamento_os');
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({
      os_id: osId,
      valor: '-14000.00',
      saldo_anterior: '186000.00',
      saldo_novo: '200000.00',
    });
  });

  it('cancelar duas vezes responde OS_TRANSICAO_INVALIDA e a ESP não muda', async () => {
    await patch(osId, { situacao: 'cancelada' }).expect(200);
    const res = await patch(osId, { situacao: 'cancelada' }).expect(422);
    expect(res.body).toEqual({
      codigo: 'OS_TRANSICAO_INVALIDA',
      mensagem: 'Não é possível mudar a OS de Cancelada para Cancelada.',
    });
    expect(await esp(ids.esp1)).toBe('0.00');
    expect(await movs(ids.esp1, 'cancelamento_os')).toHaveLength(1);
  });

  it('editar OS cancelada responde OS_NAO_EDITAVEL sem mexer na ESP', async () => {
    await patch(osId, { situacao: 'cancelada' }).expect(200);
    const res = await put(osId, base({ itens: itens(150, 50) })).expect(422);
    expect(res.body.codigo).toBe('OS_NAO_EDITAVEL');
    expect(await esp(ids.esp1)).toBe('0.00');
    expect(await movs(ids.esp1, 'edicao_os')).toHaveLength(0);
  });

  it('editar OS concluída responde OS_NAO_EDITAVEL', async () => {
    await patch(osId, { situacao: 'concluida' }).expect(200);
    const res = await put(osId, base()).expect(422);
    expect(res.body.codigo).toBe('OS_NAO_EDITAVEL');
  });

  it('suspensa volta a ativa; concluida para ativa é inválido', async () => {
    await patch(osId, { situacao: 'suspensa' }).expect(200);
    const volta = await patch(osId, { situacao: 'ativa' }).expect(200);
    expect(volta.body).toEqual({ id: osId, situacao: 'ativa' });
    await patch(osId, { situacao: 'concluida' }).expect(200);
    const res = await patch(osId, { situacao: 'ativa' }).expect(422);
    expect(res.body).toEqual({
      codigo: 'OS_TRANSICAO_INVALIDA',
      mensagem: 'Não é possível mudar a OS de Concluída para Ativa.',
    });
    expect(await esp(ids.esp1)).toBe('14000.00');
  });

  it('OS suspensa pode ser editada', async () => {
    await patch(osId, { situacao: 'suspensa' }).expect(200);
    await put(osId, base({ itens: itens(100, 30) })).expect(200);
  });

  it('situação desconhecida responde 400', async () => {
    await patch(osId, { situacao: 'xyz' }).expect(400);
  });

  it('OS inexistente responde 404 em PUT e PATCH', async () => {
    const novo = '7b0d1f0e-3c1a-4b57-8f55-5d2a9a1c0e11';
    await put(novo, base()).expect(404);
    await patch(novo, { situacao: 'cancelada' }).expect(404);
  });

  it('DN-02: mudar a OS para contrato de fornecedor inativo responde OS_FORNECEDOR_INATIVO', async () => {
    const res = await put(
      osId,
      base({
        contratoId: ids.c2,
        itens: [{ itemContratoId: ids['Suporte'], horas: 10 }],
      }),
    ).expect(422);
    expect(res.body).toEqual({
      codigo: 'OS_FORNECEDOR_INATIVO',
      mensagem: expect.any(String),
    });
    await estadoIntacto();
    const [os] = await ds.query(
      'SELECT contrato_id FROM ordens_servico WHERE id = $1',
      [osId],
    );
    expect(os.contrato_id).toBe(ids.c1);
  });

  it('DN-02: OS que fica no próprio contrato segue editável com fornecedor inativo', async () => {
    await ds.query(
      `UPDATE fornecedores SET ativo = false WHERE cnpj = '11111111000111'`,
    );
    await put(osId, base({ itens: itens(100, 30) })).expect(200);
    expect(await esp(ids.esp1)).toBe('12400.00');
  });

  it.each([
    ['OS_CONTRATO_INEXISTENTE', 'contratoId'],
    ['OS_UNIDADE_INEXISTENTE', 'unidadeId'],
  ])(
    'id inexistente no corpo responde 422 %s sem mexer em nada',
    async (codigo, campo) => {
      const res = await put(
        osId,
        base({ [campo]: '00000000-0000-4000-8000-000000000000' }),
      ).expect(422);
      expect(res.body).toEqual({ codigo, mensagem: expect.any(String) });
      await estadoIntacto();
    },
  );

  const itemDaOs = (perfil: string) =>
    um('SELECT id FROM itens_os WHERE os_id = $1 AND item_contrato_id = $2', [
      osId,
      ids[perfil],
    ]);

  const lancamento = async (
    perfil: string,
    minutos: number,
    situacao: 'pendente' | 'aprovado' | 'recusado' = 'pendente',
    data = '2026-03-02',
  ) =>
    inserirApontamento(ds, {
      pessoaId: ids.pessoa,
      itemOsId: await itemDaOs(perfil),
      data,
      minutos,
      situacao,
      decididoPor: situacao === 'pendente' ? undefined : ids.ana,
    });

  it('reduzir item abaixo do consumo responde OS_ITEM_ABAIXO_DO_CONSUMO', async () => {
    await lancamento('Analista de Sistemas', 600, 'aprovado');
    await lancamento('Analista de Sistemas', 600, 'pendente');
    // consumo de 20 h: 19 h abaixo, 20 h pode
    const res = await put(osId, base({ itens: itens(19, 50) })).expect(422);
    expect(res.body.codigo).toBe('OS_ITEM_ABAIXO_DO_CONSUMO');
    await estadoIntacto();
    await put(osId, base({ itens: itens(20, 50) })).expect(200);
  });

  it('tirar item que só tem recusado responde OS_ITEM_COM_APONTAMENTOS', async () => {
    await lancamento('Desenvolvedor', 60, 'recusado');
    const res = await put(
      osId,
      base({
        itens: [{ itemContratoId: ids['Analista de Sistemas'], horas: 100 }],
      }),
    ).expect(422);
    expect(res.body).toEqual({
      codigo: 'OS_ITEM_COM_APONTAMENTOS',
      mensagem: expect.any(String),
    });
    await estadoIntacto();
    expect(await ds.query('SELECT 1 FROM apontamentos')).toHaveLength(1);
  });

  it('vigência que deixa lançamento de fora responde OS_VIGENCIA_DEIXA_APONTAMENTOS', async () => {
    await lancamento('Analista de Sistemas', 60, 'recusado', '2026-03-02');
    const res = await put(osId, base({ vigenciaInicio: '2026-03-03' })).expect(
      422,
    );
    expect(res.body.codigo).toBe('OS_VIGENCIA_DEIXA_APONTAMENTOS');
    await put(osId, base({ vigenciaFim: '2026-03-01' })).expect(422);
    await estadoIntacto();
    // a data na borda continua dentro
    await put(osId, base({ vigenciaInicio: '2026-03-02' })).expect(200);
  });

  it('com horas aprovadas e ninguém mais alocado, mudar a ESP continua OS_NAO_EDITAVEL', async () => {
    await lancamento('Desenvolvedor', 60, 'aprovado');
    const res = await put(osId, base({ espId: ids.esp2 })).expect(422);
    expect(res.body).toEqual({
      codigo: 'OS_NAO_EDITAVEL',
      mensagem:
        'Contrato, projeto e ESP não podem mudar em OS que já tem horas lançadas.',
    });
    await estadoIntacto();
  });

  it('fechada sem hora nenhuma, a OS só muda de contrato, projeto ou ESP depois de reaberta', async () => {
    await ds.query(
      `INSERT INTO fechamentos (os_id, periodo_id, minutos, valor, fechado_por)
       SELECT $1, id, 0, 0, $2 FROM periodos ORDER BY fim LIMIT 1`,
      [osId, ids.ana],
    );
    const res = await put(osId, base({ espId: ids.esp2 })).expect(422);
    expect(res.body).toEqual({
      codigo: 'OS_NAO_EDITAVEL',
      mensagem:
        'Contrato, projeto e ESP não podem mudar em OS que tem período fechado.',
    });
    await estadoIntacto();
    await ds.query(
      `UPDATE fechamentos SET reaberto_por = $1, reaberto_em = now(),
              justificativa_reabertura = 'A OS foi cadastrada no projeto errado.'`,
      [ids.ana],
    );
    await put(osId, base({ espId: ids.esp2 })).expect(200);
  });

  it('só com recusado e ninguém alocado, a ESP pode mudar', async () => {
    await lancamento('Desenvolvedor', 60, 'recusado');
    await put(osId, base({ espId: ids.esp2 })).expect(200);
    expect(await esp(ids.esp2)).toBe('14000.00');
  });

  it('concluir com pendente responde OS_COM_APONTAMENTOS_PENDENTES; depois de aprovar, conclui', async () => {
    const ap = await lancamento('Analista de Sistemas', 60);
    const res = await patch(osId, { situacao: 'concluida' }).expect(422);
    expect(res.body).toEqual({
      codigo: 'OS_COM_APONTAMENTOS_PENDENTES',
      mensagem:
        'Há lançamentos pendentes nesta OS: aprove ou recuse antes de concluir.',
    });
    await ds.query(
      `UPDATE apontamentos
          SET situacao = 'aprovado', decidido_por = $2, decidido_em = now()
        WHERE id = $1`,
      [ap, ids.ana],
    );
    await patch(osId, { situacao: 'concluida' }).expect(200);
  });

  it('cancelar com aprovado responde OS_COM_APONTAMENTOS e a ESP não muda', async () => {
    await lancamento('Analista de Sistemas', 60, 'aprovado');
    const res = await patch(osId, { situacao: 'cancelada' }).expect(422);
    expect(res.body).toEqual({
      codigo: 'OS_COM_APONTAMENTOS',
      mensagem:
        'A OS tem horas lançadas pendentes ou aprovadas e não pode ser cancelada.',
    });
    await estadoIntacto();
    const [{ situacao }] = await ds.query(
      'SELECT situacao FROM ordens_servico WHERE id = $1',
      [osId],
    );
    expect(situacao).toBe('ativa');
  });

  it('cancelar com pendente responde OS_COM_APONTAMENTOS', async () => {
    await lancamento('Analista de Sistemas', 60);
    const res = await patch(osId, { situacao: 'cancelada' }).expect(422);
    expect(res.body.codigo).toBe('OS_COM_APONTAMENTOS');
  });

  it('cancelar com só recusados é aceito', async () => {
    await lancamento('Analista de Sistemas', 60, 'recusado');
    await patch(osId, { situacao: 'cancelada' }).expect(200);
    expect(await esp(ids.esp1)).toBe('0.00');
  });

  it('suspender e reativar não olham os lançamentos', async () => {
    await lancamento('Analista de Sistemas', 60);
    await patch(osId, { situacao: 'suspensa' }).expect(200);
    await patch(osId, { situacao: 'ativa' }).expect(200);
  });

  it('erro de regra na edição não mexe em nada', async () => {
    const res = await put(osId, base({ numero: 'x' })).expect(422);
    expect(res.body.codigo).toBe('OS_NUMERO_INVALIDO');
    await estadoIntacto();
  });
});
