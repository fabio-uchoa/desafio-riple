import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { semearComOrdens } from '../src/database/seed.js';
import { criarApp } from './helpers/app.js';
import { comCookie, sessoesDasPessoas } from './helpers/apontamentos.js';
import { limparBanco } from './helpers/banco.js';
import { fecharOs2 } from './helpers/fechamento.js';

const INEXISTENTE = '00000000-0000-4000-8000-000000000000';
const MOTIVO = 'A Carla esqueceu de lançar o dia 10.';
const DATA = expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/);

interface Cadastrado {
  id: string;
  nome: string;
  inicio: string;
  fim: string;
  terminou: boolean;
  fechamento: { id: string; por: string; em: string } | null;
  historico: object[];
  fechadas: number;
  semTermo: number;
  aFaturar: string[];
  usado: boolean;
}

describe('Períodos do administrador (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let chefe: string;
  let ana: string;
  let carla: string;
  let dezembro: string;
  let os2: string;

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
    const pessoa = (nome: string) =>
      um('SELECT id FROM pessoas WHERE nome = $1', [nome]);
    const [c, a, l] = await Promise.all([
      pessoa('Administrador de Teste'),
      pessoa('Ana Souza'),
      pessoa('Carla Dias'),
    ]);
    const cookies = await sessoesDasPessoas(ds, {
      [c]: 'administrador',
      [a]: 'gestor',
      [l]: 'ate',
    });
    [chefe, ana, carla] = [cookies[c], cookies[a], cookies[l]];
    dezembro = await um(`SELECT id FROM periodos WHERE fim = '2026-12-20'`);
    os2 = await um(`SELECT id FROM ordens_servico WHERE numero = '2/2026'`);
  });

  async function um(sql: string, params: unknown[] = []): Promise<string> {
    const linhas: { id: string }[] = await ds.query(sql, params);
    return linhas[0].id;
  }
  const http = (quem = chefe) => comCookie(app, quem);
  const listar = async (): Promise<Cadastrado[]> =>
    (await http().get('/api/periodos').expect(200)).body;
  const ver = async (id = dezembro) =>
    (await listar()).find((p) => p.id === id)!;
  const criar = (inicio: string, fim: string): request.Test =>
    http().post('/api/periodos').send({ inicio, fim });
  const editar = (id: string, inicio: string, fim: string): request.Test =>
    http().put(`/api/periodos/${id}`).send({ inicio, fim });
  const fecharPeriodo = (id = dezembro): request.Test =>
    http().post(`/api/periodos/${id}/fechar`);
  const reabrirPeriodo = (
    fechamentoId: string,
    justificativa = MOTIVO,
    id = dezembro,
  ): request.Test =>
    http()
      .post(`/api/periodos/${id}/reabrir`)
      .send({ fechamentoId, justificativa });
  const reabrirOs = (fechamentoId: string): request.Test =>
    http()
      .post(`/api/fechamento/${dezembro}/ordens/${os2}/reabrir`)
      .send({ fechamentoId, justificativa: MOTIVO });
  const lancar = async (data: string): Promise<request.Response> =>
    http(carla)
      .post('/api/apontamentos')
      .send({
        itemOsId: await um(
          `SELECT io.id FROM itens_os io JOIN itens_contrato ic ON ic.id = io.item_contrato_id
            WHERE io.os_id = $1 AND ic.perfil = 'Analista de Sistemas'`,
          [os2],
        ),
        data,
        entrada: '18:00',
        saida: '19:00',
        atividade: 'Atividade de teste',
      });
  const recusa = (res: request.Response) => [res.status, res.body.codigo];

  /** Deixa dezembro só com a 2/2026 com horas, e fecha a OS. Devolve o fechamento dela. */
  async function osFechada(): Promise<string> {
    await ds.query(
      `DELETE FROM apontamentos a USING itens_os io
        WHERE io.id = a.item_os_id AND io.os_id <> $1`,
      [os2],
    );
    return fecharOs2(app, { gestor: ana, periodo: dezembro, os: os2 });
  }

  /** Um período que ninguém usou, longe dos do exemplo. */
  const novo = async (): Promise<string> =>
    (await criar('2031-01-21', '2031-02-20').expect(201)).body.id;

  describe('cadastrar', () => {
    it('cria com datas livres, e o nome vem do mês em que termina', async () => {
      const id = (await criar('2031-01-10', '2031-03-05').expect(201)).body.id;
      expect(await ver(id)).toEqual({
        id,
        nome: 'março de 2031',
        inicio: '2031-01-10',
        fim: '2031-03-05',
        terminou: false,
        fechamento: null,
        historico: [],
        fechadas: 0,
        semTermo: 0,
        aFaturar: [],
        usado: false,
      });
      // Do mais recente ao mais antigo.
      expect((await listar())[0].id).toBe(id);
    });

    it('aceita um dia só e encostar no vizinho', async () => {
      await novo();
      await criar('2031-02-21', '2031-02-21').expect(201);
    });

    it('recusa fim antes do início, sobreposição e datas malformadas', async () => {
      expect(recusa(await criar('2031-02-20', '2031-01-21'))).toEqual([
        422,
        'PE_DATAS_INVERTIDAS',
      ]);
      const res = await criar('2026-12-20', '2027-01-05');
      expect(recusa(res)).toEqual([422, 'PE_SOBREPOSTO']);
      expect(res.body.mensagem).toContain('de 2026');
      await criar('20/01/2031', '2031-02-20').expect(400);
      await criar('2031-02-30', '2031-03-20').expect(400);
    });

    it('dois pedidos iguais ao mesmo tempo: só um entra', async () => {
      const respostas = await Promise.all([
        criar('2031-01-21', '2031-02-20'),
        criar('2031-01-21', '2031-02-20'),
      ]);
      const status = respostas.map((r) => r.status);
      expect(status.filter((s) => s === 201)).toHaveLength(1);
      expect(status.filter((s) => s === 422)).toHaveLength(1);
    });

    it('edita e exclui o que nunca teve fechamento', async () => {
      const id = await novo();
      // Encurtar por dentro das próprias datas não é sobreposição.
      await editar(id, '2031-01-25', '2031-02-15').expect(200);
      expect(await ver(id)).toMatchObject({
        inicio: '2031-01-25',
        fim: '2031-02-15',
      });
      expect(recusa(await editar(id, '2026-12-01', '2031-02-15'))).toEqual([
        422,
        'PE_SOBREPOSTO',
      ]);
      expect(recusa(await editar(id, '2031-02-15', '2031-02-01'))).toEqual([
        422,
        'PE_DATAS_INVERTIDAS',
      ]);
      await http().delete(`/api/periodos/${id}`).expect(204);
      expect(await ver(id)).toBeUndefined();
      await http().delete(`/api/periodos/${id}`).expect(404);
      await editar(id, '2031-01-25', '2031-02-15').expect(404);
    });

    it('com fechamento, mesmo reaberto, as datas não mudam e ele não sai', async () => {
      const f = await osFechada();
      await reabrirOs(f).expect(200);
      expect((await ver()).usado).toBe(true);
      expect(
        recusa(await editar(dezembro, '2026-11-21', '2026-12-19')),
      ).toEqual([422, 'PE_EM_USO']);
      expect(recusa(await http().delete(`/api/periodos/${dezembro}`))).toEqual([
        422,
        'PE_EM_USO',
      ]);
    });
  });

  describe('fechar o período', () => {
    it('com OS com horas em aberto é recusado e diz quais', async () => {
      const res = await fecharPeriodo();
      expect(recusa(res)).toEqual([422, 'PE_COM_OS_ABERTA']);
      expect(res.body.mensagem).toContain('2/2026, 3/2026, 6/2026');
      expect(await ver()).toMatchObject({
        fechamento: null,
        aFaturar: ['2/2026', '3/2026', '6/2026'],
      });
    });

    it('antes de terminar é recusado', async () => {
      expect(recusa(await fecharPeriodo(await novo()))).toEqual([
        422,
        'PE_NAO_TERMINOU',
      ]);
      await fecharPeriodo(INEXISTENTE).expect(404);
    });

    it('com tudo fechado, trava o período e avisa quantas OS estão sem termo', async () => {
      await osFechada();
      expect(await ver()).toMatchObject({
        fechadas: 1,
        semTermo: 1,
        aFaturar: [],
      });
      const { id } = (await fecharPeriodo().expect(200)).body;
      expect((await ver()).fechamento).toEqual({
        id,
        por: 'Administrador de Teste',
        em: DATA,
      });
      expect(recusa(await fecharPeriodo())).toEqual([422, 'PE_JA_FECHADO']);
      const { body } = await http(ana)
        .get('/api/fechamento')
        .query({ periodo: dezembro })
        .expect(200);
      expect(body.periodo.fechado).toBe(true);
    });

    it('trava também a OS que não teve horas: não lança nem fecha nela', async () => {
      await ds.query('DELETE FROM apontamentos');
      await fecharPeriodo().expect(200);
      expect(recusa(await lancar('2026-12-10'))).toEqual([
        422,
        'AP_PERIODO_FECHADO',
      ]);
      expect(
        recusa(
          await http(ana)
            .post(`/api/fechamento/${dezembro}/ordens/${os2}`)
            .send({ minutos: 0, valor: '0.00' }),
        ),
      ).toEqual([422, 'PE_FECHADO']);
      // Outro período segue aberto.
      expect((await lancar('2026-11-10')).status).toBe(201);
    });
  });

  describe('reabrir o período', () => {
    it('com o período fechado, nem o administrador reabre a OS; reaberto, reabre', async () => {
      const daOs = await osFechada();
      const { id } = (await fecharPeriodo().expect(200)).body;
      const res = await reabrirOs(daOs);
      expect(recusa(res)).toEqual([422, 'PE_FECHADO']);
      expect(res.body.mensagem).toContain(
        'reabra o período antes de reabrir a OS',
      );

      await reabrirPeriodo(id).expect(200);
      const depois = await ver();
      expect(depois.fechamento).toBeNull();
      expect(depois.historico).toEqual([
        {
          id,
          fechadoPor: 'Administrador de Teste',
          fechadoEm: DATA,
          reabertoPor: 'Administrador de Teste',
          reabertoEm: DATA,
          justificativa: MOTIVO,
        },
      ]);
      // A OS continua fechada até ser reaberta à parte.
      expect(depois.fechadas).toBe(1);
      expect(recusa(await lancar('2026-12-10'))).toEqual([
        422,
        'AP_PERIODO_FECHADO',
      ]);
      await reabrirOs(daOs).expect(200);
      expect((await lancar('2026-12-10')).status).toBe(201);
    });

    it('exige justificativa e o fechamento que a tela mostrou', async () => {
      await ds.query('DELETE FROM apontamentos');
      expect(recusa(await reabrirPeriodo(INEXISTENTE))).toEqual([
        422,
        'PE_NAO_FECHADO',
      ]);
      const { id } = (await fecharPeriodo().expect(200)).body;
      expect(recusa(await reabrirPeriodo(id, 'a'.repeat(19)))).toEqual([
        422,
        'PE_JUSTIFICATIVA_CURTA',
      ]);
      await reabrirPeriodo(id).expect(200);
      await fecharPeriodo().expect(200);
      expect(recusa(await reabrirPeriodo(id))).toEqual([
        422,
        'PE_ALTERADO_AGORA',
      ]);
    });
  });

  describe('dois pedidos ao mesmo tempo', () => {
    /** Segura o período, põe os pedidos na fila nessa ordem e solta. */
    async function emFila(...pedidos: (() => PromiseLike<request.Response>)[]) {
      const trava = ds.createQueryRunner();
      await trava.startTransaction();
      try {
        await trava.query('SELECT 1 FROM periodos WHERE id = $1 FOR UPDATE', [
          dezembro,
        ]);
        const respostas: Promise<request.Response>[] = [];
        for (const [i, pedido] of pedidos.entries()) {
          respostas.push(Promise.resolve(pedido()));
          await esperarNaFila(i + 1);
        }
        await trava.commitTransaction();
        return (await Promise.all(respostas)).map(recusa);
      } finally {
        if (trava.isTransactionActive) await trava.rollbackTransaction();
        await trava.release();
      }
    }
    async function esperarNaFila(n: number): Promise<void> {
      for (let tentativa = 0; tentativa < 200; tentativa++) {
        const [{ presos }] = await ds.query(
          `SELECT count(*)::int AS presos FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        if (presos >= n) return;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error(`${n} pedidos deviam estar esperando o período`);
    }

    it('fechar o período e lançar: quem chega depois é recusado, nas duas ordens', async () => {
      await ds.query('DELETE FROM apontamentos');
      const f = () => fecharPeriodo();
      const l = () => lancar('2026-12-10');
      expect(await emFila(l, f)).toEqual([
        [201, undefined],
        [422, 'PE_COM_OS_ABERTA'],
      ]);
      await ds.query('DELETE FROM apontamentos');
      expect(await emFila(f, l)).toEqual([
        [200, undefined],
        [422, 'AP_PERIODO_FECHADO'],
      ]);
    });

    it('fechar o período e reabrir a OS: quem chega depois é recusado', async () => {
      const daOs = await osFechada();
      expect(
        await emFila(
          () => fecharPeriodo(),
          () => reabrirOs(daOs),
        ),
      ).toEqual([
        [200, undefined],
        [422, 'PE_FECHADO'],
      ]);
    });

    it('fechar o período e mudar as datas: quem chega depois é recusado', async () => {
      await ds.query('DELETE FROM apontamentos');
      expect(
        await emFila(
          () => fecharPeriodo(),
          () => editar(dezembro, '2026-11-21', '2026-12-19'),
        ),
      ).toEqual([
        [200, undefined],
        [422, 'PE_EM_USO'],
      ]);
    });
  });
});
