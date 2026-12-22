import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { semear } from '../src/database/seed.js';
import { abrirSessaoDoAdmin, comoAdmin } from './helpers/acesso.js';
import { criarApp } from './helpers/app.js';
import { inserirApontamento } from './helpers/apontamentos.js';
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

  const http = () => comoAdmin(app);

  it('lista a OS com vigência, horas e valor somados em SQL', async () => {
    const res = await http().get('/api/ordens-servico').expect(200);
    expect(res.body).toHaveLength(1);
    // A vigência é a da OS (fev a dez/2026), não a do contrato (jan/2026 a dez/2027).
    expect(res.body[0]).toEqual({
      id: osId,
      numero: '1/2026',
      processoSei: '359.00000001/2026-01',
      projeto: { codigo: 'PRJ-001', nome: expect.any(String) },
      fornecedor: { razaoSocial: expect.any(String) },
      situacao: 'ativa',
      vigenciaInicio: '2026-02-01',
      vigenciaFim: '2026-12-31',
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
      `SELECT (e.valor_total - e.valor_comprometido)::text AS saldo, cl.nome AS cliente
         FROM esps e JOIN clientes cl ON cl.id = e.cliente_id
        WHERE e.id = $1`,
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
      esp: {
        id: ids.esp1,
        numero: 'ESP-001',
        cliente: esp.cliente,
        saldoDisponivel: esp.saldo,
      },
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

  interface NoContrato {
    horasTotais: string;
    horasDestaOs: string;
    horasOutrasOs: string;
    horasLivres: string;
  }

  interface Detalhe {
    situacao: string;
    esp: {
      valorTotal: string;
      saldoDisponivel: string;
      valorDestaOs: string;
      valorOutrasOs: string;
    };
    itens: {
      perfil: string;
      horas: string;
      horasConsumidas: string;
      noContrato: NoContrato;
    }[];
  }

  async function detalhe(id: string): Promise<Detalhe> {
    const res = await http().get(`/api/ordens-servico/${id}`).expect(200);
    return res.body as Detalhe;
  }

  function noContrato(os: Detalhe, perfil: string): NoContrato | undefined {
    return os.itens.find((i) => i.perfil === perfil)?.noContrato;
  }

  async function mudarSituacao(
    id: string,
    situacao: 'suspensa' | 'concluida' | 'cancelada',
  ): Promise<void> {
    await http()
      .patch(`/api/ordens-servico/${id}/situacao`)
      .send({ situacao })
      .expect(200);
  }

  const cancelar = (id: string) => mudarSituacao(id, 'cancelada');

  async function comprometidoEsp1(): Promise<string> {
    const [{ comprometido }]: { comprometido: string }[] = await ds.query(
      'SELECT valor_comprometido::text AS comprometido FROM esps WHERE id = $1',
      [ids.esp1],
    );
    return comprometido;
  }

  // Texto decimal de escala fixa vira inteiro, sem ponto flutuante: '7.250000' -> 7250000n.
  function inteiro(texto: string): bigint {
    return BigInt(texto.replace('.', ''));
  }

  const HORAS = /^-?\d+\.\d{6}$/;
  const VALOR = /^-?\d+\.\d{2}$/;

  it('no detalhe, horasDestaOs + horasOutrasOs + horasLivres = horasTotais em cada item', async () => {
    const id2 = await criarOs('2/2026', [
      { itemContratoId: ids['Analista de Sistemas'], horas: 0.333333 },
      { itemContratoId: ids['Desenvolvedor'], horas: 7.25 },
    ]);
    for (const id of [osId, id2]) {
      const os = await detalhe(id);
      expect(os.itens).toHaveLength(2);
      for (const item of os.itens) {
        const n = item.noContrato;
        for (const h of Object.values(n)) expect(h).toMatch(HORAS);
        expect(
          inteiro(n.horasDestaOs) +
            inteiro(n.horasOutrasOs) +
            inteiro(n.horasLivres),
        ).toBe(inteiro(n.horasTotais));
        // OS ativa toma todas as horas do item. Sem apontamentos, o consumo é 0 (RN-20).
        expect(n.horasDestaOs).toBe(item.horas);
        expect(item.horasConsumidas).toBe('0.000000');
      }
    }
    // Itens do contrato 0001: Analista de Sistemas 1000 h, Desenvolvedor 2000 h.
    const os1 = await detalhe(osId);
    expect(noContrato(os1, 'Analista de Sistemas')).toEqual({
      horasTotais: '1000.000000',
      horasDestaOs: '100.000000',
      horasOutrasOs: '0.333333',
      horasLivres: '899.666667',
    });
    expect(noContrato(os1, 'Desenvolvedor')).toEqual({
      horasTotais: '2000.000000',
      horasDestaOs: '50.000000',
      horasOutrasOs: '7.250000',
      horasLivres: '1942.750000',
    });
  });

  it('horasOutrasOs conta outra OS ativa no mesmo item de contrato e ignora a cancelada', async () => {
    await criarOs('2/2026', [
      { itemContratoId: ids['Analista de Sistemas'], horas: 30 },
    ]);
    const id3 = await criarOs('3/2026', [
      { itemContratoId: ids['Analista de Sistemas'], horas: 200 },
      { itemContratoId: ids['Desenvolvedor'], horas: 10 },
    ]);
    await cancelar(id3);

    const os1 = await detalhe(osId);
    expect(noContrato(os1, 'Analista de Sistemas')).toEqual({
      horasTotais: '1000.000000',
      horasDestaOs: '100.000000',
      horasOutrasOs: '30.000000',
      horasLivres: '870.000000',
    });
    expect(noContrato(os1, 'Desenvolvedor')).toEqual({
      horasTotais: '2000.000000',
      horasDestaOs: '50.000000',
      horasOutrasOs: '0.000000',
      horasLivres: '1950.000000',
    });
  });

  it('horasOutrasOs conta OS suspensa e OS concluída no mesmo item de contrato', async () => {
    // Só a cancelada devolve as horas ao contrato (RN-15): suspensa e concluída seguem tomando.
    const id2 = await criarOs('2/2026', [
      { itemContratoId: ids['Analista de Sistemas'], horas: 30 },
    ]);
    const id3 = await criarOs('3/2026', [
      { itemContratoId: ids['Analista de Sistemas'], horas: 20 },
      { itemContratoId: ids['Desenvolvedor'], horas: 10 },
    ]);
    await mudarSituacao(id2, 'suspensa');
    await mudarSituacao(id3, 'concluida');
    expect((await detalhe(id2)).situacao).toBe('suspensa');
    expect((await detalhe(id3)).situacao).toBe('concluida');

    const os1 = await detalhe(osId);
    // Analista: 30 h da suspensa + 20 h da concluída.
    expect(noContrato(os1, 'Analista de Sistemas')).toEqual({
      horasTotais: '1000.000000',
      horasDestaOs: '100.000000',
      horasOutrasOs: '50.000000',
      horasLivres: '850.000000',
    });
    // Desenvolvedor: só a concluída tem o item.
    expect(noContrato(os1, 'Desenvolvedor')).toEqual({
      horasTotais: '2000.000000',
      horasDestaOs: '50.000000',
      horasOutrasOs: '10.000000',
      horasLivres: '1940.000000',
    });
    // Do lado da suspensa, a ativa (100 h) e a concluída (20 h) são as outras.
    expect(noContrato(await detalhe(id2), 'Analista de Sistemas')).toEqual({
      horasTotais: '1000.000000',
      horasDestaOs: '30.000000',
      horasOutrasOs: '120.000000',
      horasLivres: '850.000000',
    });
  });

  it('OS concluída tem horasDestaOs e valorDestaOs iguais aos dela: concluir não libera (RN-17)', async () => {
    // 30 h x R$ 100,00 = R$ 3.000,00 na 2/2026; a 1/2026 vale R$ 14.000,00.
    await criarOs('2/2026', [
      { itemContratoId: ids['Analista de Sistemas'], horas: 30 },
    ]);
    expect(await comprometidoEsp1()).toBe('17000.00');
    await mudarSituacao(osId, 'concluida');
    // Concluir não move a ESP: só o cancelamento devolve o valor.
    expect(await comprometidoEsp1()).toBe('17000.00');

    const os = await detalhe(osId);
    expect(os.situacao).toBe('concluida');
    expect(os.esp).toMatchObject({
      valorTotal: '200000.00',
      saldoDisponivel: '183000.00',
      valorDestaOs: '14000.00',
      valorOutrasOs: '3000.00',
    });
    for (const item of os.itens) {
      expect(item.noContrato.horasDestaOs).toBe(item.horas);
    }
    expect(noContrato(os, 'Analista de Sistemas')).toEqual({
      horasTotais: '1000.000000',
      horasDestaOs: '100.000000',
      horasOutrasOs: '30.000000',
      horasLivres: '870.000000',
    });
    expect(noContrato(os, 'Desenvolvedor')).toEqual({
      horasTotais: '2000.000000',
      horasDestaOs: '50.000000',
      horasOutrasOs: '0.000000',
      horasLivres: '1950.000000',
    });
  });

  it('OS cancelada tem horasDestaOs 0 e valorDestaOs 0.00', async () => {
    await criarOs('2/2026', [
      { itemContratoId: ids['Analista de Sistemas'], horas: 30 },
    ]);
    await cancelar(osId);

    const os = await detalhe(osId);
    expect(os.situacao).toBe('cancelada');
    // RN-17: cancelar libera o valor. A ESP fica só com os R$ 3.000,00 da 2/2026.
    expect(os.esp).toMatchObject({
      valorTotal: '200000.00',
      saldoDisponivel: '197000.00',
      valorDestaOs: '0.00',
      valorOutrasOs: '3000.00',
    });
    // As horas continuam gravadas no item, mas a cancelada não toma nada do contrato.
    const analista = os.itens.find((i) => i.perfil === 'Analista de Sistemas');
    expect(analista?.horas).toBe('100.000000');
    expect(analista?.noContrato).toEqual({
      horasTotais: '1000.000000',
      horasDestaOs: '0.000000',
      horasOutrasOs: '30.000000',
      horasLivres: '970.000000',
    });
    expect(noContrato(os, 'Desenvolvedor')).toEqual({
      horasTotais: '2000.000000',
      horasDestaOs: '0.000000',
      horasOutrasOs: '0.000000',
      horasLivres: '2000.000000',
    });
  });

  it('valorDestaOs + valorOutrasOs é o comprometido da ESP (valorTotal - saldoDisponivel)', async () => {
    // 7,25 h x R$ 80,00 = R$ 580,00; a 3/2026 (R$ 1.000,00) é cancelada e não entra.
    const id2 = await criarOs('2/2026', [
      { itemContratoId: ids['Desenvolvedor'], horas: 7.25 },
    ]);
    const id3 = await criarOs('3/2026', [
      { itemContratoId: ids['Analista de Sistemas'], horas: 10 },
    ]);
    await cancelar(id3);
    const comprometido = await comprometidoEsp1();
    expect(comprometido).toBe('14580.00');

    const esperado: Record<string, [string, string]> = {
      [osId]: ['14000.00', '580.00'],
      [id2]: ['580.00', '14000.00'],
      [id3]: ['0.00', '14580.00'],
    };
    for (const [id, [desta, outras]] of Object.entries(esperado)) {
      const { esp } = await detalhe(id);
      for (const v of [
        esp.valorTotal,
        esp.saldoDisponivel,
        esp.valorDestaOs,
        esp.valorOutrasOs,
      ])
        expect(v).toMatch(VALOR);
      expect(esp).toMatchObject({
        valorTotal: '200000.00',
        saldoDisponivel: '185420.00',
        valorDestaOs: desta,
        valorOutrasOs: outras,
      });
      expect(inteiro(esp.valorDestaOs) + inteiro(esp.valorOutrasOs)).toBe(
        inteiro(esp.valorTotal) - inteiro(esp.saldoDisponivel),
      );
      expect(inteiro(esp.valorDestaOs) + inteiro(esp.valorOutrasOs)).toBe(
        inteiro(comprometido),
      );
    }
  });

  it('horasLivres é o que a regra de saldo do item ainda aceita', async () => {
    const livres = noContrato(
      await detalhe(osId),
      'Analista de Sistemas',
    )?.horasLivres;
    expect(livres).toBe('900.000000');

    const res = await http()
      .post('/api/ordens-servico')
      .send({
        ...base('2/2026'),
        itens: [
          { itemContratoId: ids['Analista de Sistemas'], horas: 900.000001 },
        ],
      })
      .expect(422);
    expect(res.body.codigo).toBe('OS_ITEM_SEM_SALDO');
    await criarOs('2/2026', [
      { itemContratoId: ids['Analista de Sistemas'], horas: 900 },
    ]);

    expect(noContrato(await detalhe(osId), 'Analista de Sistemas')).toEqual({
      horasTotais: '1000.000000',
      horasDestaOs: '100.000000',
      horasOutrasOs: '900.000000',
      horasLivres: '0.000000',
    });
  });

  it('lista e detalhe somam pendente e aprovado e ignoram recusado', async () => {
    const itemOsId = await um(
      'SELECT id FROM itens_os WHERE os_id = $1 AND item_contrato_id = $2',
      [osId, ids['Analista de Sistemas']],
    );
    const lancar = (
      minutos: number,
      situacao: 'pendente' | 'aprovado' | 'recusado',
    ) =>
      inserirApontamento(ds, {
        pessoaId: ids.carla,
        itemOsId,
        data: '2026-03-02',
        minutos,
        situacao,
        decididoPor: situacao === 'pendente' ? undefined : ids.ana,
      });
    await lancar(450, 'pendente');
    await lancar(60, 'aprovado');
    await lancar(480, 'recusado');

    const lista = await http().get('/api/ordens-servico').expect(200);
    expect(lista.body[0]).toMatchObject({
      horasTotais: '150.000000',
      horasConsumidas: '8.500000',
      saldoHoras: '141.500000',
    });
    const os = await detalhe(osId);
    const item = os.itens.find((i) => i.perfil === 'Analista de Sistemas');
    expect(item?.horasConsumidas).toBe('8.500000');
    const outro = os.itens.find((i) => i.perfil === 'Desenvolvedor');
    expect(outro?.horasConsumidas).toBe('0.000000');
    const bruto = (await http().get(`/api/ordens-servico/${osId}`)).body;
    expect(bruto.horasConsumidas).toBe('8.500000');
    expect(bruto.saldoHoras).toBe('141.500000');
  });

  it('OS sem lançamento continua com 0.000000', async () => {
    const lista = await http().get('/api/ordens-servico').expect(200);
    expect(lista.body[0]).toMatchObject({
      horasConsumidas: '0.000000',
      saldoHoras: '150.000000',
    });
    const bruto = (await http().get(`/api/ordens-servico/${osId}`)).body;
    expect(bruto.horasConsumidas).toBe('0.000000');
    expect(bruto.saldoHoras).toBe('150.000000');
  });

  it('uuid inexistente é 404 e malformado é 400', async () => {
    await http().get(`/api/ordens-servico/${INEXISTENTE}`).expect(404);
    await http().get('/api/ordens-servico/x').expect(400);
  });
});
