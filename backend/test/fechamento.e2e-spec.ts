import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { semearComOrdens } from '../src/database/seed.js';
import { abrirSessaoDoAdmin, comoAdmin } from './helpers/acesso.js';
import { criarApp } from './helpers/app.js';
import {
  comCookie,
  inserirApontamento,
  sessoesDasPessoas,
} from './helpers/apontamentos.js';
import { limparBanco } from './helpers/banco.js';

const INEXISTENTE = '00000000-0000-4000-8000-000000000000';
const JUSTIFICATIVA = 'Horário conferido no registro de acesso.';

const MOTIVO = 'A Carla esqueceu de lançar o dia 10.';

/** Os totais da OS 2/2026 em dezembro com tudo aprovado: 96 h a R$ 100,00. */
const CHEIO = { minutos: 5760, valor: '9600.00' };
const ZERO = { minutos: 0, valor: '0.00' };

interface LinhaOs {
  os: { id: string; numero: string; situacao: string };
  projeto: string;
  fornecedor: { id: string; razaoSocial: string };
  pendentes: number;
  minutos: number;
  valor: string;
  fechamento: { id: string; por: string; em: string } | null;
  reabertura: { por: string; em: string } | null;
}

interface Consolidado {
  ordens: number;
  fechadas: number;
  minutos: number;
  valor: string;
  emAberto: { minutos: number; valor: string; pendentes: number };
}

describe('Fechamento do período (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let ana: string;
  let bruno: string;
  let carla: string;
  let diego: string;
  let chefe: string;
  let dezembro: string;
  let novembro: string;
  let os2: string;
  let os3: string;
  let analista: string;
  let cookies: Record<string, string>;

  beforeAll(async () => {
    app = await criarApp();
    ds = app.get(DataSource);
  });

  beforeEach(async () => {
    await limparBanco(ds);
    await semearComOrdens(ds);
    // O seed limpa as contas junto com as pessoas.
    await abrirSessaoDoAdmin(ds);
    const pessoa = (nome: string) =>
      um('SELECT id FROM pessoas WHERE nome = $1', [nome]);
    [ana, bruno, carla, diego, chefe] = await Promise.all(
      [
        'Ana Souza',
        'Bruno Lima',
        'Carla Dias',
        'Diego Alves',
        'Administrador de Teste',
      ].map(pessoa),
    );
    cookies = await sessoesDasPessoas(ds, {
      [ana]: 'gestor',
      [bruno]: 'ate',
      [carla]: 'ate',
      [diego]: 'gestor',
      [chefe]: 'administrador',
    });
    dezembro = await um(`SELECT id FROM periodos WHERE fim = '2026-12-20'`);
    novembro = await um(`SELECT id FROM periodos WHERE fim = '2026-11-20'`);
    os2 = await osDe('2/2026');
    os3 = await osDe('3/2026');
    analista = await itemDe('2/2026', 'Analista de Sistemas');
  });

  afterAll(async () => {
    await app.close();
  });

  async function um(sql: string, params: unknown[] = []): Promise<string> {
    const linhas: { id: string }[] = await ds.query(sql, params);
    return linhas[0].id;
  }
  const osDe = (numero: string) =>
    um('SELECT id FROM ordens_servico WHERE numero = $1', [numero]);
  const projetoDe = (numero: string) =>
    um('SELECT projeto_id AS id FROM ordens_servico WHERE numero = $1', [
      numero,
    ]);
  const itemDe = (numero: string, perfil: string) =>
    um(
      `SELECT io.id FROM itens_os io
         JOIN ordens_servico o ON o.id = io.os_id
         JOIN itens_contrato ic ON ic.id = io.item_contrato_id
        WHERE o.numero = $1 AND ic.perfil = $2`,
      [numero, perfil],
    );

  const como = (pessoa: string) => comCookie(app, cookies[pessoa]);
  const rota = (os: string, periodo = dezembro) =>
    `/api/fechamento/${periodo}/ordens/${os}`;
  const fechar = (
    os: string,
    visto: { minutos: number; valor: string } = CHEIO,
    { quem = ana, periodo = dezembro } = {},
  ): request.Test => como(quem).post(rota(os, periodo)).send(visto);

  async function painel(periodo = dezembro, quem = ana) {
    const { body } = await como(quem)
      .get('/api/fechamento')
      .query({ periodo })
      .expect(200);
    return body as {
      periodo: { id: string; nome: string; inicio: string; fim: string };
      periodos: { id: string; nome: string; futuro: boolean }[];
      ordens: LinhaOs[];
      consolidado: {
        fornecedores: (Consolidado & {
          fornecedor: { id: string; razaoSocial: string };
        })[];
        total: Consolidado;
      };
    };
  }
  const linha = async (numero: string, periodo = dezembro) =>
    (await painel(periodo)).ordens.find((l) => l.os.numero === numero)!;

  async function aprovarPendentes(os: string): Promise<void> {
    const { body } = await como(ana)
      .get('/api/aprovacao')
      .query({ situacao: 'pendente', os })
      .expect(200);
    await como(ana)
      .post('/api/aprovacao/aprovar')
      .send({
        lancamentos: body.lancamentos.map(
          (l: { id: string; versao: number }) => ({
            id: l.id,
            versao: l.versao,
          }),
        ),
      })
      .expect(200);
  }

  /** Fecha a 2/2026 em dezembro e devolve o id do fechamento. */
  async function fechada(): Promise<string> {
    await aprovarPendentes('2/2026');
    const { body } = await fechar(os2).expect(201);
    return body.id;
  }

  const reabrir = (
    fechamentoId: string,
    { justificativa = MOTIVO, quem = chefe, os = os2 } = {},
  ): request.Test =>
    como(quem)
      .post(`${rota(os)}/reabrir`)
      .send({ fechamentoId, justificativa });

  const lancar = (data: string, itemOsId = analista, quem = carla) =>
    como(quem).post('/api/apontamentos').send({
      itemOsId,
      data,
      entrada: '18:00',
      saida: '19:00',
      atividade: 'Atividade de teste',
    });
  const editar = (id: string, mudanca: Record<string, unknown>) =>
    como(ana)
      .put(`/api/aprovacao/${id}`)
      .send({
        itemOsId: analista,
        data: '2026-12-10',
        entrada: '08:00',
        saida: '17:00',
        atividade: 'Atividade corrigida',
        justificativa: JUSTIFICATIVA,
        versao: 0,
        ...mudanca,
      });
  const daCarlaEm = (data: string) =>
    um('SELECT id FROM apontamentos WHERE pessoa_id = $1 AND data = $2', [
      carla,
      data,
    ]);
  const consolidado = (
    ordens: number,
    fechadas: number,
    resto: Partial<Consolidado> = {},
  ): Consolidado => ({
    ordens,
    fechadas,
    ...ZERO,
    emAberto: { ...ZERO, pendentes: 0 },
    ...resto,
  });
  const recusa = (res: request.Response) => [res.status, res.body.codigo];
  const quantos = async (tabela: string): Promise<number> =>
    (await ds.query(`SELECT count(*)::int AS n FROM ${tabela}`))[0].n;

  describe('fechar', () => {
    it('com pendentes é recusado e diz quantos são', async () => {
      const res = await fechar(os2, { minutos: 4800, valor: '8000.00' });
      expect(recusa(res)).toEqual([422, 'FE_COM_PENDENTES']);
      expect(res.body.mensagem).toContain('2 lançamentos pendentes');
      expect(await quantos('fechamentos')).toBe(0);
      expect(await linha('2/2026')).toMatchObject({
        pendentes: 2,
        minutos: 4800,
        valor: '8000.00',
        fechamento: null,
      });
    });

    it('com um pendente só, a mensagem fica no singular', async () => {
      await ds.query(
        `UPDATE apontamentos SET situacao = 'aprovado', decidido_por = $1, decidido_em = now()
          WHERE id = $2`,
        [ana, await daCarlaEm('2026-12-14')],
      );
      const res = await fechar(os2);
      expect(res.body.mensagem).toContain('1 lançamento pendente ');
    });

    it('aprovados os pendentes, a OS fecha com 96 h e guarda a fotografia', async () => {
      await fechada();
      const l = await linha('2/2026');
      expect(l).toMatchObject({ pendentes: 0, ...CHEIO });
      expect(l.fechamento?.por).toBe('Ana Souza');
      expect(l.fechamento?.em).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(
        await ds.query(
          'SELECT perfil, valor_unitario AS preco, minutos, valor FROM fechamentos_itens',
        ),
      ).toEqual([
        {
          perfil: 'Analista de Sistemas',
          preco: '100.00',
          minutos: 5760,
          valor: '9600.00',
        },
      ]);
      // O recusado do período não entra nem ganha vínculo.
      const [vinculos] = await ds.query(
        `SELECT count(fechamento_id)::int AS com,
                count(*) FILTER (WHERE fechamento_id IS NULL)::int AS sem
           FROM apontamentos WHERE pessoa_id = $1`,
        [carla],
      );
      expect(vinculos).toEqual({ com: 12, sem: 1 });
    });

    it('as horas aprovadas de quem saiu da OS continuam no fechamento', async () => {
      await aprovarPendentes('2/2026');
      await comoAdmin(app)
        .delete(
          `/api/ordens-servico/${os2}/itens/${analista}/alocacoes/${carla}`,
        )
        .expect(204);
      await fechar(os2, CHEIO).expect(201);
    });

    it('conta os dois dias da ponta e deixa de fora os vizinhos', async () => {
      await aprovarPendentes('2/2026');
      const base = { pessoaId: carla, itemOsId: analista, minutos: 60 };
      for (const data of [
        '2026-11-20',
        '2026-11-21',
        '2026-12-20',
        '2026-12-21',
      ]) {
        await inserirApontamento(ds, {
          ...base,
          data,
          situacao: 'aprovado',
          decididoPor: ana,
        });
      }
      // Pendente de outro período não segura este.
      await inserirApontamento(ds, { ...base, data: '2026-11-19' });
      await fechar(os2, { minutos: 5880, valor: '9800.00' }).expect(201);
      const soltos: { dia: string }[] = await ds.query(
        `SELECT to_char(data, 'YYYY-MM-DD') AS dia FROM apontamentos
          WHERE pessoa_id = $1 AND situacao = 'aprovado' AND fechamento_id IS NULL
          ORDER BY data`,
        [carla],
      );
      expect(soltos.map((s) => s.dia)).toEqual(['2026-11-20', '2026-12-21']);
    });

    it('arredonda o valor ao centavo por item, com meio centavo para cima', async () => {
      const dev = await itemDe('2/2026', 'Desenvolvedor');
      await ds.query(
        'UPDATE itens_os SET valor_unitario = 0.90 WHERE id = $1',
        [dev],
      );
      const aprovado = { data: '2026-10-22', situacao: 'aprovado' as const };
      for (const pessoaId of [carla, bruno]) {
        await inserirApontamento(ds, {
          ...aprovado,
          pessoaId,
          itemOsId: analista,
          minutos: 25,
          decididoPor: ana,
        });
      }
      await inserirApontamento(ds, {
        ...aprovado,
        pessoaId: carla,
        itemOsId: dev,
        minutos: 1,
        decididoPor: ana,
      });
      // 50 min a R$ 100,00 dão 83,33; 1 min a R$ 0,90 dá 0,015, que sobe para 0,02.
      const visto = { minutos: 51, valor: '83.35' };
      expect(await linha('2/2026', novembro)).toMatchObject(visto);
      await fechar(os2, visto, { periodo: novembro }).expect(201);
      expect(await linha('2/2026', novembro)).toMatchObject(visto);
    });

    it('sem nenhuma hora também fecha, e trava o período', async () => {
      await fechar(os2, ZERO, { periodo: novembro }).expect(201);
      expect(recusa(await lancar('2026-11-18'))).toEqual([
        422,
        'AP_PERIODO_FECHADO',
      ]);
    });

    it('só vale para os totais que o gestor viu', async () => {
      await aprovarPendentes('2/2026');
      for (const visto of [
        { ...CHEIO, minutos: 5759 },
        { ...CHEIO, valor: '9600.01' },
      ]) {
        expect(recusa(await fechar(os2, visto))).toEqual([
          422,
          'FE_ALTERADO_AGORA',
        ]);
      }
      expect(await quantos('fechamentos')).toBe(0);
    });

    it('não fecha duas vezes a mesma OS, mas fecha outro período dela', async () => {
      await fechada();
      expect(recusa(await fechar(os2))).toEqual([422, 'FE_JA_FECHADO']);
      await fechar(os2, ZERO, { periodo: novembro }).expect(201);
    });

    it('recusa gestor de outra unidade', async () => {
      const res = await fechar(os2, CHEIO, { quem: diego });
      expect(recusa(res)).toEqual([422, 'FE_FORA_DA_UNIDADE']);
    });

    it('recusa período que ainda não começou', async () => {
      const futuro = await um(
        `INSERT INTO periodos (inicio, fim) VALUES ('2099-01-01', '2099-01-31') RETURNING id`,
      );
      const res = await fechar(os2, ZERO, { periodo: futuro });
      expect(recusa(res)).toEqual([422, 'FE_PERIODO_FUTURO']);
    });

    it('recusa OS cancelada e OS cuja vigência não toca o período', async () => {
      const cancelada = await fechar(await osDe('1/2026'), ZERO);
      expect(recusa(cancelada)).toEqual([422, 'FE_OS_CANCELADA']);
      const fora = await fechar(await osDe('4/2026'), ZERO);
      expect(recusa(fora)).toEqual([422, 'FE_OS_FORA_DO_PERIODO']);
    });

    it('período ou OS que não existe responde 404, e corpo malformado, 400', async () => {
      await fechar(INEXISTENTE).expect(404);
      await fechar(os2, CHEIO, { periodo: INEXISTENTE }).expect(404);
      await fechar(os2, { minutos: 1.5, valor: '1.00' }).expect(400);
      await fechar(os2, { minutos: 1, valor: '1,00' }).expect(400);
    });
  });

  describe('depois de fechado', () => {
    beforeEach(fechada);

    it('não lança no período, e diz qual é', async () => {
      const res = await lancar('2026-12-10');
      expect(recusa(res)).toEqual([422, 'AP_PERIODO_FECHADO']);
      expect(res.body.mensagem).toContain('dezembro de 2026');
      expect(res.body.mensagem).toContain('21/11/2026 a 20/12/2026');
      expect(res.body.mensagem).toContain('2/2026');
    });

    it('lança na mesma OS fora do período, e no período em outra OS', async () => {
      await lancar('2026-12-21').expect(201);
      const dev3 = await itemDe('3/2026', 'Desenvolvedor');
      await lancar('2026-12-10', dev3, bruno).expect(201);
    });

    it('não edita o que está no período, nem para tirar de lá', async () => {
      const id = await daCarlaEm('2026-12-10');
      for (const mudanca of [{}, { data: '2026-12-21' }]) {
        expect(recusa(await editar(id, mudanca))).toEqual([
          422,
          'AP_PERIODO_FECHADO',
        ]);
      }
    });

    it('não leva para dentro do período um lançamento de fora', async () => {
      const { body } = await lancar('2026-12-21').expect(201);
      const horario = { entrada: '18:00', saida: '19:00' };
      const res = await editar(body.id, { ...horario, data: '2026-12-11' });
      expect(recusa(res)).toEqual([422, 'AP_PERIODO_FECHADO']);
      await editar(body.id, { ...horario, data: '2026-12-21' }).expect(200);
    });

    it('não exclui o recusado do período', async () => {
      const id = await daCarlaEm('2026-12-16');
      const res = await como(carla).delete(`/api/apontamentos/${id}`);
      expect(recusa(res)).toEqual([422, 'AP_PERIODO_FECHADO']);
    });

    it('as telas de lançamento sabem o que está fechado', async () => {
      const { body } = await lancar('2026-12-21').expect(201);
      const mes = await como(carla)
        .get('/api/apontamentos')
        .query({ mes: '2026-12' })
        .expect(200);
      const fechados = mes.body.lancamentos.filter(
        (l: { periodoFechado: boolean }) => l.periodoFechado,
      );
      expect(fechados).toHaveLength(12);
      expect(
        mes.body.lancamentos.find((l: { id: string }) => l.id === body.id)
          .periodoFechado,
      ).toBe(false);
      const fila = await como(ana)
        .get('/api/aprovacao')
        .query({ situacao: 'aprovado' })
        .expect(200);
      for (const l of fila.body.lancamentos) {
        expect(l.periodoFechado).toBe(l.os.numero === '2/2026');
      }
    });

    it('a fotografia não acompanha mudança de preço nem de nome do perfil', async () => {
      await ds.query('UPDATE itens_os SET valor_unitario = 999');
      await ds.query(`UPDATE itens_contrato SET perfil = 'Outro nome'`);
      expect(await linha('2/2026')).toMatchObject(CHEIO);
      const { body } = await como(ana).get(rota(os2)).expect(200);
      expect(body.itens[0]).toMatchObject({
        perfil: 'Analista de Sistemas',
        valorUnitario: '100.00',
        valor: '9600.00',
      });
    });
  });

  describe('reabrir', () => {
    it('volta a aceitar lançar, editar e excluir, e solta os lançamentos', async () => {
      const id = await fechada();
      await lancar('2026-12-10').expect(422);
      expect((await reabrir(id).expect(200)).body).toEqual({ id });

      const [{ presos }] = await ds.query(
        `SELECT count(*)::int AS presos FROM apontamentos WHERE fechamento_id IS NOT NULL`,
      );
      expect(presos).toBe(0);
      const mes = await como(carla)
        .get('/api/apontamentos')
        .query({ mes: '2026-12' })
        .expect(200);
      const recusado = mes.body.lancamentos.find(
        (l: { situacao: string }) => l.situacao === 'recusado',
      );
      expect(recusado.periodoFechado).toBe(false);
      await como(carla).delete(`/api/apontamentos/${recusado.id}`).expect(204);
      await editar(await daCarlaEm('2026-12-10'), { saida: '16:00' }).expect(
        200,
      );
      await lancar('2026-12-10').expect(201);
    });

    it('a OS volta a ficar aberta, dizendo quem reabriu, e sai do valor fechado', async () => {
      const id = await fechada();
      expect(await linha('2/2026')).toMatchObject({
        fechamento: { id, por: 'Ana Souza' },
        reabertura: null,
      });
      await reabrir(id).expect(200);
      const { ordens, consolidado } = await painel();
      expect(ordens[0]).toMatchObject({
        ...CHEIO,
        fechamento: null,
        reabertura: {
          por: 'Administrador de Teste',
          em: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        },
      });
      expect(consolidado.total).toMatchObject({ fechadas: 0, ...ZERO });
    });

    it('fecha de novo, e o histórico guarda cada fechamento com o motivo da reabertura', async () => {
      const id = await fechada();
      const historico = async () =>
        (await como(ana).get(rota(os2)).expect(200)).body.historico;
      expect(await historico()).toEqual([]);
      await reabrir(id, { justificativa: `  ${MOTIVO}  ` }).expect(200);
      await editar(await daCarlaEm('2026-12-10'), { saida: '16:00' }).expect(
        200,
      );
      const menos = { minutos: 5700, valor: '9500.00' };
      const segundo = (await fechar(os2, menos).expect(201)).body.id;
      const data = expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/);
      const primeira = {
        id,
        ...CHEIO,
        fechadoPor: 'Ana Souza',
        fechadoEm: data,
        reabertoPor: 'Administrador de Teste',
        reabertoEm: data,
        justificativa: MOTIVO,
        documentos: {
          etapa: 'horas_a_disponibilizar',
          relatorio: null,
          rst: null,
          termo: null,
        },
      };
      expect(await historico()).toEqual([primeira]);
      expect(await linha('2/2026')).toMatchObject({
        ...menos,
        fechamento: { id: segundo },
      });

      await reabrir(segundo).expect(200);
      expect(await historico()).toEqual([
        { ...primeira, id: segundo, ...menos },
        primeira,
      ]);
      // A fotografia dos dois continua no banco.
      expect(await quantos('fechamentos_itens')).toBe(2);
    });

    it('reabre só o período escolhido', async () => {
      const id = await fechada();
      await fechar(os2, ZERO, { periodo: novembro }).expect(201);
      await reabrir(id).expect(200);
      expect((await linha('2/2026', novembro)).fechamento).not.toBeNull();
      expect(recusa(await lancar('2026-11-10'))).toEqual([
        422,
        'AP_PERIODO_FECHADO',
      ]);
    });

    it('exige justificativa de 20 caracteres, sem contar os espaços das pontas', async () => {
      const id = await fechada();
      for (const justificativa of [
        '',
        'a'.repeat(19),
        `${'a'.repeat(19)}   `,
      ]) {
        expect(recusa(await reabrir(id, { justificativa }))).toEqual([
          422,
          'FE_JUSTIFICATIVA_CURTA',
        ]);
      }
      await reabrir(id, { justificativa: 'a'.repeat(501) }).expect(400);
      expect((await linha('2/2026')).fechamento).not.toBeNull();
      await reabrir(id, { justificativa: 'a'.repeat(20) }).expect(200);
    });

    it('recusa o que não está fechado e o fechamento que já não é o que vale', async () => {
      expect(recusa(await reabrir(INEXISTENTE))).toEqual([
        422,
        'FE_NAO_FECHADO',
      ]);
      const primeiro = await fechada();
      await reabrir(primeiro).expect(200);
      await fechar(os2).expect(201);
      expect(recusa(await reabrir(primeiro))).toEqual([
        422,
        'FE_ALTERADO_AGORA',
      ]);
      expect((await linha('2/2026')).fechamento).not.toBeNull();
    });

    it('só o administrador reabre; o gestor da OS recebe 403', async () => {
      const id = await fechada();
      for (const quem of [ana, diego, carla]) {
        await reabrir(id, { quem }).expect(403);
      }
      expect((await linha('2/2026')).fechamento).not.toBeNull();
    });

    it('recusa OS que não existe e corpo malformado', async () => {
      const id = await fechada();
      await reabrir(id, { os: INEXISTENTE }).expect(404);
      await reabrir('abc').expect(400);
    });
  });

  describe('dois pedidos ao mesmo tempo', () => {
    /** Segura a OS, põe os pedidos na fila nessa ordem e solta: o resultado não depende de sorte. */
    async function emFila(...pedidos: (() => request.Test)[]) {
      const trava = ds.createQueryRunner();
      await trava.startTransaction();
      try {
        await trava.query(
          'SELECT 1 FROM ordens_servico WHERE id = $1 FOR UPDATE',
          [os2],
        );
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
      throw new Error(`${n} pedidos deviam estar esperando a OS`);
    }

    beforeEach(() => aprovarPendentes('2/2026'));

    it('dois fechamentos: só o primeiro vale', async () => {
      const f = () => fechar(os2);
      expect(await emFila(f, f)).toEqual([
        [201, undefined],
        [422, 'FE_JA_FECHADO'],
      ]);
      expect(await quantos('fechamentos')).toBe(1);
    });

    it('duas reaberturas: só a primeira vale', async () => {
      const { id } = (await fechar(os2).expect(201)).body;
      const r = () => reabrir(id);
      expect(await emFila(r, r)).toEqual([
        [200, undefined],
        [422, 'FE_NAO_FECHADO'],
      ]);
    });

    it('reabrir e lançar: quem lança depois já encontra o período aberto', async () => {
      const { id } = (await fechar(os2).expect(201)).body;
      const l = () => lancar('2026-12-10');
      expect(await emFila(l, () => reabrir(id), l)).toEqual([
        [422, 'AP_PERIODO_FECHADO'],
        [200, undefined],
        [201, undefined],
      ]);
    });

    it('fechar e lançar: quem chega depois é recusado, nas duas ordens', async () => {
      const f = () => fechar(os2);
      const l = () => lancar('2026-12-10');
      expect(await emFila(l, f)).toEqual([
        [201, undefined],
        [422, 'FE_COM_PENDENTES'],
      ]);
      await aprovarPendentes('2/2026');
      const visto = { minutos: 5820, valor: '9700.00' };
      expect(
        await emFila(
          () => fechar(os2, visto),
          () => lancar('2026-12-11'),
        ),
      ).toEqual([
        [201, undefined],
        [422, 'AP_PERIODO_FECHADO'],
      ]);
    });

    it('fechar e editar: quem chega depois é recusado, nas duas ordens', async () => {
      const id = await daCarlaEm('2026-12-10');
      expect(
        await emFila(
          () => editar(id, { saida: '16:00' }),
          () => fechar(os2),
        ),
      ).toEqual([
        [200, undefined],
        [422, 'FE_ALTERADO_AGORA'],
      ]);
      const visto = { minutos: 5700, valor: '9500.00' };
      expect(
        await emFila(
          () => fechar(os2, visto),
          () => editar(id, { versao: 1 }),
        ),
      ).toEqual([
        [201, undefined],
        [422, 'AP_PERIODO_FECHADO'],
      ]);
    });
  });

  describe('consultar', () => {
    it('lista as OS que o período alcança, em ordem, com os totais de cada uma', async () => {
      const p = await painel();
      expect(p.periodo).toMatchObject({
        id: dezembro,
        nome: 'dezembro de 2026',
        inicio: '2026-11-21',
        fim: '2026-12-20',
      });
      // A 1/2026 está cancelada e a 4/2026 terminou em outubro.
      expect(
        p.ordens.map((l) => [l.os.numero, l.pendentes, l.minutos, l.valor]),
      ).toEqual([
        ['2/2026', 2, 4800, '8000.00'],
        ['3/2026', 2, 480, '680.00'],
        ['5/2026', 0, 0, '0.00'],
        ['6/2026', 1, 0, '0.00'],
      ]);
      expect(p.ordens[0].projeto).toBe('PRJ-001 Portal de Serviços');
      expect(p.ordens.map((l) => l.fornecedor.razaoSocial)).toEqual([
        'Alfa Sistemas Ltda',
        'Gama Tecnologia Ltda',
        'Alfa Sistemas Ltda',
        'Gama Tecnologia Ltda',
      ]);
    });

    it('o gestor de outra unidade não vê nenhuma OS, e o administrador vê todas', async () => {
      expect((await painel(dezembro, diego)).ordens).toEqual([]);
      const { ordens } = await painel(dezembro, chefe);
      expect(ordens.map((l) => l.os.numero)).toEqual([
        '2/2026',
        '3/2026',
        '5/2026',
        '6/2026',
      ]);
      await ds.query(
        `UPDATE ordens_servico SET unidade_id =
           (SELECT unidade_id FROM pessoas WHERE nome = 'Diego Alves')
          WHERE id = $1`,
        [os3],
      );
      expect((await painel(dezembro, ana)).ordens).toHaveLength(3);
      expect((await painel(dezembro, chefe)).ordens).toHaveLength(4);
    });

    it('filtra por OS e por projeto, e o consolidado segue o filtro', async () => {
      const filtrar = async (filtros: object) =>
        (
          await como(ana)
            .get('/api/fechamento')
            .query({ periodo: dezembro, ...filtros })
            .expect(200)
        ).body as Awaited<ReturnType<typeof painel>> & {
          opcoes: { os: string[]; projetos: { id: string; nome: string }[] };
        };
      const numeros = (p: { ordens: LinhaOs[] }) =>
        p.ordens.map((l) => l.os.numero);
      const { opcoes, ordens } = await filtrar({});
      expect(opcoes.os).toEqual(['2/2026', '3/2026', '5/2026', '6/2026']);
      const [projeto] = opcoes.projetos;
      const doProjeto = ordens.filter((l) => l.projeto === projeto.nome);
      // Sem outro projeto no período, o teste não provaria o recorte.
      expect(doProjeto.length).toBeLessThan(ordens.length);

      const soUma = await filtrar({ os: '2/2026' });
      expect(numeros(soUma)).toEqual(['2/2026']);
      expect(soUma.consolidado.total.emAberto).toEqual({
        minutos: 4800,
        valor: '8000.00',
        pendentes: 2,
      });
      // As opções continuam as do período inteiro.
      expect(soUma.opcoes).toEqual(opcoes);

      expect(numeros(await filtrar({ projeto: projeto.id }))).toEqual(
        doProjeto.map((l) => l.os.numero),
      );
      expect(
        numeros(await filtrar({ projeto: projeto.id, os: '99/2026' })),
      ).toEqual([]);
      await como(ana).get('/api/fechamento?projeto=abc').expect(400);
    });

    it('sem escolher, vem o último período que terminou', async () => {
      await ds.query('DELETE FROM periodos');
      await ds.query(
        `INSERT INTO periodos (inicio, fim)
         SELECT d + a, d + b
           FROM (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS d) h,
                (VALUES (-60, -31), (-30, -1), (0, 29), (30, 59)) v(a, b)`,
      );
      const { body } = await como(ana).get('/api/fechamento').expect(200);
      expect(body.periodos).toHaveLength(4);
      // Do mais recente ao mais antigo: o futuro, o atual e os dois que terminaram.
      expect(body.periodos.map((p: { futuro: boolean }) => p.futuro)).toEqual([
        true,
        false,
        false,
        false,
      ]);
      expect(body.periodo.id).toBe(body.periodos[2].id);
    });

    it('sem nenhum período, a tela recebe a lista vazia', async () => {
      await ds.query('DELETE FROM periodos');
      const { body } = await como(ana).get('/api/fechamento').expect(200);
      expect(body).toEqual({
        periodos: [],
        periodo: null,
        ordens: [],
        consolidado: { fornecedores: [], total: consolidado(0, 0) },
        opcoes: { os: [], projetos: [] },
      });
    });

    it('consolida por fornecedor: só o fechado vira hora e valor do período', async () => {
      const resumo = async (quem = ana) => {
        const { fornecedores, total } = (await painel(dezembro, quem))
          .consolidado;
        return {
          ...Object.fromEntries(
            fornecedores.map(({ fornecedor, ...resto }) => [
              fornecedor.razaoSocial,
              resto,
            ]),
          ),
          total,
        };
      };
      const gama = consolidado(2, 0, {
        emAberto: { minutos: 480, valor: '680.00', pendentes: 3 },
      });
      expect(await resumo()).toEqual({
        'Alfa Sistemas Ltda': consolidado(2, 0, {
          emAberto: { minutos: 4800, valor: '8000.00', pendentes: 2 },
        }),
        'Gama Tecnologia Ltda': gama,
        total: consolidado(4, 0, {
          emAberto: { minutos: 5280, valor: '8680.00', pendentes: 5 },
        }),
      });

      await fechada();
      // A fotografia vale para o consolidado: o preço novo não muda o que fechou.
      await ds.query('UPDATE itens_os SET valor_unitario = 999 WHERE id = $1', [
        analista,
      ]);
      expect(await resumo()).toEqual({
        'Alfa Sistemas Ltda': consolidado(2, 1, CHEIO),
        'Gama Tecnologia Ltda': gama,
        total: consolidado(4, 1, { ...CHEIO, emAberto: gama.emAberto }),
      });

      expect(await resumo(diego)).toEqual({ total: consolidado(0, 0) });
    });

    it('período que não existe responde 404, e id malformado, 400', async () => {
      const pedir = (periodo: string) =>
        como(ana).get('/api/fechamento').query({ periodo });
      await pedir(INEXISTENTE).expect(404);
      await pedir('abc').expect(400);
    });

    it('o detalhe mostra horas por item e por pessoa, igual antes e depois de fechar', async () => {
      await aprovarPendentes('2/2026');
      await inserirApontamento(ds, {
        pessoaId: bruno,
        itemOsId: analista,
        data: '2026-12-01',
        minutos: 30,
        situacao: 'aprovado',
        decididoPor: ana,
      });
      const detalhe = async () =>
        (await como(ana).get(rota(os2)).expect(200)).body;
      const antes = await detalhe();
      expect(antes.itens).toEqual([
        {
          itemOsId: analista,
          perfil: 'Analista de Sistemas',
          valorUnitario: '100.00',
          minutos: 5790,
          valor: '9650.00',
          pessoas: [
            { id: bruno, nome: 'Bruno Lima', minutos: 30 },
            { id: carla, nome: 'Carla Dias', minutos: 5760 },
          ],
        },
      ]);
      await fechar(os2, { minutos: 5790, valor: '9650.00' }).expect(201);
      expect(await detalhe()).toEqual(antes);
    });

    it('o detalhe respeita a unidade e responde 404 ao que não existe', async () => {
      expect(recusa(await como(diego).get(rota(os2)))).toEqual([
        422,
        'FE_FORA_DA_UNIDADE',
      ]);
      await como(ana).get(rota(INEXISTENTE)).expect(404);
      await como(ana).get(rota(os3, INEXISTENTE)).expect(404);
    });
  });

  describe('exportar em CSV', () => {
    const csv = (periodo = dezembro, quem = ana): request.Test =>
      como(quem).get(`/api/fechamento/${periodo}/csv`);
    const linhasDoCsv = (res: request.Response) =>
      res.text.replace('\uFEFF', '').trimEnd().split('\r\n').slice(1);

    it('traz só as OS fechadas, com os números da fotografia', async () => {
      await fechada();
      // O preço muda depois de fechar, e a 3/2026 segue aberta com horas aprovadas.
      await ds.query('UPDATE itens_os SET valor_unitario = 1 WHERE id = $1', [
        analista,
      ]);
      const res = await csv().expect(200);
      expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
      expect(res.headers['content-disposition']).toBe(
        'attachment; filename="faturamento-2026-12.csv"',
      );
      expect(linhasDoCsv(res)).toEqual([
        expect.stringMatching(
          /^dezembro de 2026;21\/11\/2026;20\/12\/2026;OS 2\/2026;PRJ-001 Portal de Serviços;Alfa Sistemas Ltda;Analista de Sistemas;100,00;96:00;5760;9600,00;Ana Souza;\d{2}\/\d{2}\/\d{4}$/,
        ),
      ]);
    });

    it('sai com os filtros da tela', async () => {
      await fechada();
      await fechar(await osDe('5/2026'), ZERO).expect(201);
      const com = async (filtros: object) =>
        linhasDoCsv(await csv().query(filtros).expect(200)).map(
          (l) => l.split(';')[3],
        );
      expect(await com({})).toEqual(['OS 2/2026', 'OS 5/2026']);
      expect(await com({ os: '5/2026' })).toEqual(['OS 5/2026']);
      const [{ projeto }] = await ds.query(
        'SELECT projeto_id AS projeto FROM ordens_servico WHERE id = $1',
        [os2],
      );
      expect(await com({ os: '5/2026', projeto })).toEqual(
        (await projetoDe('5/2026')) === projeto ? ['OS 5/2026'] : [],
      );
    });

    it('a OS fechada sem horas aparece com zero', async () => {
      await fechar(os2, ZERO, { periodo: novembro }).expect(201);
      const linhas = linhasDoCsv(await csv(novembro).expect(200));
      expect(linhas).toHaveLength(1);
      expect(linhas[0]).toContain(
        ';OS 2/2026;PRJ-001 Portal de Serviços;Alfa Sistemas Ltda;;;0:00;0;0,00;',
      );
    });

    it('a OS reaberta sai do arquivo; sem nenhuma fechada, fica só o cabeçalho', async () => {
      await reabrir(await fechada()).expect(200);
      expect(linhasDoCsv(await csv().expect(200))).toEqual([]);
    });

    it('não traz a OS de outra unidade, e o período inexistente responde 404', async () => {
      await fechada();
      expect(linhasDoCsv(await csv(dezembro, diego).expect(200))).toEqual([]);
      await csv(INEXISTENTE).expect(404);
    });
  });

  it('só entra quem está ligado a uma pessoa', async () => {
    const chamadas = (c: ReturnType<typeof comCookie>) => [
      c.get('/api/fechamento'),
      c.get(rota(os2)),
      c.get(`/api/fechamento/${dezembro}/csv`),
      c.post(rota(os2)).send(CHEIO),
      c.post(`${rota(os2)}/reabrir`).send({
        fechamentoId: INEXISTENTE,
        justificativa: MOTIVO,
      }),
    ];
    for (const r of chamadas(como(carla))) await r.expect(403);
    for (const r of chamadas(comoAdmin(app))) await r.expect(403);
    await request(app.getHttpServer()).get('/api/fechamento').expect(401);
  });
});
