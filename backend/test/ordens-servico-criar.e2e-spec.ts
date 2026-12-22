import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { semear } from '../src/database/seed.js';
import { abrirSessaoDoAdmin, comoAdmin } from './helpers/acesso.js';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';

type Ids = Record<string, string>;
const INEXISTENTE = '00000000-0000-4000-8000-000000000000';

describe('Criar OS (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let ids: Ids;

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

  const postar = (corpo: unknown) =>
    comoAdmin(app)
      .post('/api/ordens-servico')
      .send(corpo as object);

  async function nadaGravado(espId: string) {
    const movs = await ds.query(
      'SELECT 1 FROM esp_movimentacoes WHERE esp_id = $1',
      [espId],
    );
    expect(movs).toHaveLength(0);
    expect(await ds.query('SELECT 1 FROM ordens_servico')).toHaveLength(0);
    expect(await ds.query('SELECT 1 FROM itens_os')).toHaveLength(0);
    const [esp] = await ds.query(
      'SELECT valor_comprometido FROM esps WHERE id = $1',
      [espId],
    );
    expect(esp.valor_comprometido).toBe('0.00');
  }

  it('cria a OS e compromete a ESP', async () => {
    const res = await postar(base()).expect(201);
    expect(res.body).toEqual({ id: expect.any(String) });
    const [esp] = await ds.query(
      'SELECT valor_comprometido FROM esps WHERE id = $1',
      [ids.esp1],
    );
    expect(esp.valor_comprometido).toBe('14000.00');
    const movs = await ds.query(
      'SELECT * FROM esp_movimentacoes WHERE esp_id = $1',
      [ids.esp1],
    );
    expect(movs).toHaveLength(1);
    expect(movs[0]).toMatchObject({
      tipo: 'criacao_os',
      os_id: res.body.id,
      valor: '14000.00',
      saldo_anterior: '200000.00',
      saldo_novo: '186000.00',
    });
    const itens = await ds.query(
      'SELECT valor_unitario FROM itens_os WHERE os_id = $1 ORDER BY valor_unitario',
      [res.body.id],
    );
    expect(
      itens.map((i: { valor_unitario: string }) => i.valor_unitario),
    ).toEqual(['80.00', '100.00']);
  });

  const erros: [string, () => Record<string, unknown>, () => string][] = [
    ['OS_NUMERO_INVALIDO', () => base({ numero: '1-2026' }), () => ids.esp1],
    [
      'OS_SEI_INVALIDO',
      () => base({ processoSei: '123.00000001/2026-01' }),
      () => ids.esp1,
    ],
    ['OS_SEM_ITENS', () => base({ itens: [] }), () => ids.esp1],
    [
      'OS_ITEM_REPETIDO',
      () =>
        base({
          itens: [
            { itemContratoId: ids['Desenvolvedor'], horas: 1 },
            { itemContratoId: ids['Desenvolvedor'], horas: 2 },
          ],
        }),
      () => ids.esp1,
    ],
    [
      'OS_VIGENCIA_FORA_DO_CONTRATO',
      () => base({ vigenciaFim: '2028-01-01' }),
      () => ids.esp1,
    ],
    [
      'OS_FORNECEDOR_INATIVO',
      () =>
        base({
          contratoId: ids.c2,
          itens: [{ itemContratoId: ids['Suporte'], horas: 10 }],
        }),
      () => ids.esp1,
    ],
    [
      'OS_CONTRATO_INEXISTENTE',
      () => base({ contratoId: INEXISTENTE }),
      () => ids.esp1,
    ],
    [
      'OS_UNIDADE_INEXISTENTE',
      () => base({ unidadeId: INEXISTENTE }),
      () => ids.esp1,
    ],
    [
      'OS_ITEM_DE_OUTRO_CONTRATO',
      () => base({ itens: [{ itemContratoId: ids['Suporte'], horas: 10 }] }),
      () => ids.esp1,
    ],
    [
      'OS_ITEM_SEM_SALDO',
      () =>
        base({
          itens: [{ itemContratoId: ids['Gerente de Projetos'], horas: 501 }],
        }),
      () => ids.esp1,
    ],
    [
      'OS_ESP_SEM_SALDO',
      () =>
        base({
          espId: ids.esp2,
          itens: [{ itemContratoId: ids['Desenvolvedor'], horas: 700 }],
        }),
      () => ids.esp2,
    ],
  ];

  it.each(erros)(
    'responde 422 %s sem mexer na ESP',
    async (codigo, corpo, esp) => {
      const res = await postar(corpo()).expect(422);
      expect(res.body).toEqual({ codigo, mensagem: expect.any(String) });
      await nadaGravado(esp());
    },
  );

  it('OS_NUMERO_DUPLICADO ao criar duas vezes', async () => {
    await postar(base()).expect(201);
    const res = await postar(
      base({ itens: [{ itemContratoId: ids['Desenvolvedor'], horas: 1 }] }),
    ).expect(422);
    expect(res.body.codigo).toBe('OS_NUMERO_DUPLICADO');
    const movs = await ds.query(
      'SELECT 1 FROM esp_movimentacoes WHERE esp_id = $1',
      [ids.esp1],
    );
    expect(movs).toHaveLength(1);
  });

  it('OS_ESP_FORA_DO_PROJETO com ESP de outro projeto', async () => {
    const cliente = await um('SELECT id FROM clientes LIMIT 1');
    const outra = await um(
      `INSERT INTO esps (numero, cliente_id, valor_total) VALUES ('ESP-999', $1, '1000000.00') RETURNING id`,
      [cliente],
    );
    const res = await postar(base({ espId: outra })).expect(422);
    expect(res.body.codigo).toBe('OS_ESP_FORA_DO_PROJETO');
    await nadaGravado(outra);
  });

  it('número duplicado vence OS_SEM_ITENS', async () => {
    await postar(base()).expect(201);
    const res = await postar(base({ itens: [] })).expect(422);
    expect(res.body.codigo).toBe('OS_NUMERO_DUPLICADO');
  });

  it.each([1e-7, 1.0000001])(
    'horas %s responde 400 sem gravar',
    async (horas) => {
      await postar(
        base({ itens: [{ itemContratoId: ids['Desenvolvedor'], horas }] }),
      ).expect(400);
      await nadaGravado(ids.esp1);
    },
  );

  it('entrada malformada responde 400', async () => {
    await postar({ numero: 1 }).expect(400);
    await postar(
      base({ itens: [{ itemContratoId: ids['Desenvolvedor'], horas: 0 }] }),
    ).expect(400);
  });

  it('horas fracionadas', async () => {
    await postar(
      base({
        itens: [{ itemContratoId: ids['Analista de Sistemas'], horas: 7.25 }],
      }),
    ).expect(201);
    const [esp] = await ds.query(
      'SELECT valor_comprometido FROM esps WHERE id = $1',
      [ids.esp1],
    );
    expect(esp.valor_comprometido).toBe('725.00');
  });

  it('OS cancelada libera horas do item', async () => {
    const itens = [{ itemContratoId: ids['Gerente de Projetos'], horas: 500 }];
    const primeira = await postar(base({ itens })).expect(201);
    await ds.query(
      `UPDATE ordens_servico SET situacao = 'cancelada' WHERE id = $1`,
      [primeira.body.id],
    );
    await postar(base({ numero: '2/2026', itens })).expect(201);
  });

  it('concorrência na ESP: só uma de duas OS passa', async () => {
    const itens = [{ itemContratoId: ids['Desenvolvedor'], horas: 400 }];
    // Segura a linha da ESP numa conexão à parte para as duas requisições
    // ficarem bloqueadas ao mesmo tempo e disputarem o saldo de verdade.
    const trava = ds.createQueryRunner();
    let pa: Promise<request.Response> | undefined;
    let pb: Promise<request.Response> | undefined;
    try {
      await trava.connect();
      await trava.startTransaction();
      await trava.query(
        `SELECT 1 FROM esps WHERE numero = 'ESP-002' FOR UPDATE`,
      );
      pa = postar(base({ numero: '1/2026', espId: ids.esp2, itens })).then(
        (r) => r,
      );
      pb = postar(base({ numero: '2/2026', espId: ids.esp2, itens })).then(
        (r) => r,
      );
      await new Promise((resolve) => setTimeout(resolve, 200));
      await trava.commitTransaction();
    } finally {
      if (trava.isTransactionActive) await trava.rollbackTransaction();
      await trava.release();
    }
    const [a, b] = await Promise.all([pa!, pb!]);
    expect([a.status, b.status].sort((x, y) => x - y)).toEqual([201, 422]);
    const falha = a.status === 422 ? a : b;
    expect(falha.body.codigo).toBe('OS_ESP_SEM_SALDO');
    const [esp] = await ds.query(
      'SELECT valor_comprometido FROM esps WHERE id = $1',
      [ids.esp2],
    );
    expect(esp.valor_comprometido).toBe('32000.00');
  });
});
