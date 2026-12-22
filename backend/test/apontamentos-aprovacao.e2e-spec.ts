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

const INEXISTENTE = '00000000-0000-4000-8000-000000000000';

describe('Aprovação pelo gestor (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let osId: string;
  let itemA: string;
  let ana: string;
  let diego: string;
  let carla: string;
  let bruno: string;
  let p1: string;
  let p2: string;
  let p3: string;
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
    const pessoa = (nome: string) =>
      um('SELECT id FROM pessoas WHERE nome = $1', [nome]);
    ana = await pessoa('Ana Souza');
    bruno = await pessoa('Bruno Lima');
    carla = await pessoa('Carla Dias');
    diego = await um(
      `SELECT p.id FROM pessoas p JOIN unidades u ON u.id = p.unidade_id
        WHERE u.nome = 'Diretoria Administrativa' AND p.papel = 'gestor'`,
    );
    // Diego é gestor de outra diretoria: a fila dele não alcança a gerência.
    cookies = await sessoesDasPessoas(ds, {
      [ana]: 'gestor',
      [diego]: 'gestor',
      [carla]: 'ate',
    });
    const perfil = await um(
      `SELECT id FROM itens_contrato WHERE perfil = 'Analista de Sistemas'`,
    );
    osId = (
      await http()
        .post('/api/ordens-servico')
        .send({
          numero: '1/2026',
          processoSei: '359.00000001/2026-01',
          contratoId: await um(
            `SELECT id FROM contratos WHERE numero = '0001'`,
          ),
          projetoId: await um(
            `SELECT id FROM projetos WHERE codigo = 'PRJ-001'`,
          ),
          espId: await um(`SELECT id FROM esps WHERE numero = 'ESP-001'`),
          unidadeId: await um(
            `SELECT id FROM unidades WHERE nome = 'Gerência de Sistemas'`,
          ),
          vigenciaInicio: '2026-02-01',
          vigenciaFim: '2026-12-31',
          itens: [{ itemContratoId: perfil, horas: 100 }],
        })
        .expect(201)
    ).body.id;
    itemA = await um('SELECT id FROM itens_os WHERE os_id = $1', [osId]);
    for (const pessoaId of [carla, bruno]) {
      await http()
        .post(`/api/ordens-servico/${osId}/itens/${itemA}/alocacoes`)
        .send({ pessoaId })
        .expect(201);
    }
    p1 = await inserirApontamento(ds, {
      pessoaId: carla,
      itemOsId: itemA,
      data: '2026-12-03',
      minutos: 60,
    });
    p2 = await inserirApontamento(ds, {
      pessoaId: bruno,
      itemOsId: itemA,
      data: '2026-12-01',
      minutos: 120,
      entrada: '10:00',
      saida: '12:00',
    });
    p3 = await inserirApontamento(ds, {
      pessoaId: carla,
      itemOsId: itemA,
      data: '2026-12-02',
      minutos: 30,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  async function um(sql: string, params: unknown[] = []): Promise<string> {
    const rows: { id: string }[] = await ds.query(sql, params);
    return rows[0].id;
  }
  // As chamadas de OS vão como administrador; as de aprovação, com a conta da pessoa.
  const http = () => comoAdmin(app);
  const semLogin = () => request(app.getHttpServer());
  const comoPessoa = (pessoa: string) => comCookie(app, cookies[pessoa]);
  const fila = (pessoa: string, filtros: Record<string, string> = {}) =>
    comoPessoa(pessoa)
      .get('/api/aprovacao')
      .query({ situacao: 'pendente', ...filtros });
  const ids = (res: request.Response) =>
    res.body.lancamentos.map((l: { id: string }) => l.id);
  // `versao` é o número de alterações que o gestor viu na fila: 0 no que nunca mudou.
  const comVersao = (ids: string[], versao = 0) => ({
    lancamentos: ids.map((id) => ({ id, versao })),
  });
  const aprovar = (pessoa: string, ids: string[]) =>
    comoPessoa(pessoa).post('/api/aprovacao/aprovar').send(comVersao(ids));
  const recusar = (pessoa: string, id: string, motivo: string, versao = 0) =>
    comoPessoa(pessoa)
      .post(`/api/aprovacao/${id}/recusar`)
      .send({ motivo, versao });
  const situacao = async (id: string) =>
    (
      await ds.query(
        'SELECT situacao, decidido_por, motivo_recusa FROM apontamentos WHERE id = $1',
        [id],
      )
    )[0];

  describe('fila', () => {
    it('Ana vê os três pendentes em ordem de data', async () => {
      const res = await fila(ana).expect(200);
      expect(ids(res)).toEqual([p2, p3, p1]);
      expect(res.body.lancamentos[0]).toMatchObject({
        data: '2026-12-01',
        entrada: '10:00',
        saida: '12:00',
        minutos: 120,
        versao: 0,
        pessoa: { id: bruno, nome: 'Bruno Lima' },
        itemOsId: itemA,
        os: { id: osId, numero: '1/2026', situacao: 'ativa' },
        perfil: 'Analista de Sistemas',
      });
      // Lançamento anterior à entrada e saída: sem horário.
      expect(res.body.lancamentos[1]).toMatchObject({
        entrada: null,
        saida: null,
      });
    });

    it('Diego vê lista vazia', async () => {
      const res = await fila(diego).expect(200);
      expect(res.body).toEqual({
        lancamentos: [],
        os: [],
        contagens: { pendentes: 0, aprovados: 0 },
      });
    });
  });

  describe('filtros da fila', () => {
    let os2: string;
    let itemB: string;
    let b1: string;
    let a1: string;
    let a2: string;

    // OS 1/2026 com p1 a p3 pendentes e a1 aprovado; OS 2/2026 com b1 pendente e a2 aprovado.
    beforeEach(async () => {
      [{ id: os2 }] = await ds.query(
        `INSERT INTO ordens_servico (numero, processo_sei, contrato_id, projeto_id, esp_id, unidade_id, vigencia_inicio, vigencia_fim, situacao)
         SELECT '2/2026', '359.00000002/2026-02', contrato_id, projeto_id, esp_id, unidade_id, vigencia_inicio, vigencia_fim, situacao
           FROM ordens_servico WHERE id = $1
         RETURNING id`,
        [osId],
      );
      [{ id: itemB }] = await ds.query(
        `INSERT INTO itens_os (os_id, item_contrato_id, horas, valor_unitario)
         SELECT $2, item_contrato_id, 50, valor_unitario FROM itens_os WHERE id = $1
         RETURNING id`,
        [itemA, os2],
      );
      const novo = (
        itemOsId: string,
        data: string,
        situacao: 'pendente' | 'aprovado' | 'recusado',
      ) =>
        inserirApontamento(ds, {
          pessoaId: carla,
          itemOsId,
          data,
          minutos: 60,
          situacao,
          decididoPor: situacao === 'pendente' ? undefined : ana,
        });
      b1 = await novo(itemB, '2026-12-02', 'pendente');
      a1 = await novo(itemA, '2026-11-30', 'aprovado');
      a2 = await novo(itemB, '2026-12-04', 'aprovado');
      await novo(itemA, '2026-12-05', 'recusado');
    });

    const OPCOES = () => [
      { id: osId, numero: '1/2026' },
      { id: os2, numero: '2/2026' },
    ];

    it('sem filtro traz os pendentes das duas OS, as opções e as contagens', async () => {
      const res = await fila(ana).expect(200);
      expect(ids(res).sort()).toEqual([p1, p2, p3, b1].sort());
      expect(res.body.os).toEqual(OPCOES());
      expect(res.body.contagens).toEqual({ pendentes: 4, aprovados: 2 });
    });

    it('os aprovados vêm do mais recente ao mais antigo', async () => {
      const res = await fila(ana, { situacao: 'aprovado' }).expect(200);
      expect(ids(res)).toEqual([a2, a1]);
    });

    it('a OS filtra a lista e as contagens, e o seletor continua com todas', async () => {
      const res = await fila(ana, { os: '2/2026' }).expect(200);
      expect(ids(res)).toEqual([b1]);
      expect(res.body.contagens).toEqual({ pendentes: 1, aprovados: 1 });
      expect(res.body.os).toEqual(OPCOES());
    });

    it('as datas são inclusivas e valem sozinhas ou juntas', async () => {
      expect(
        ids(await fila(ana, { inicio: '2026-12-03' }).expect(200)),
      ).toEqual([p1]);
      expect(ids(await fila(ana, { fim: '2026-12-01' }).expect(200))).toEqual([
        p2,
      ]);
      const res = await fila(ana, {
        inicio: '2026-12-02',
        fim: '2026-12-02',
      }).expect(200);
      expect(ids(res).sort()).toEqual([p3, b1].sort());
      expect(res.body.contagens).toEqual({ pendentes: 2, aprovados: 0 });
    });

    it('aprovar o filtrado não toca nas outras OS', async () => {
      const res = await fila(ana, { os: '2/2026' }).expect(200);
      await aprovar(ana, ids(res)).expect(200);
      expect((await situacao(b1)).situacao).toBe('aprovado');
      for (const id of [p1, p2, p3]) {
        expect((await situacao(id)).situacao).toBe('pendente');
      }
    });

    it('OS de fora das unidades do gestor não aparece no seletor nem pelo filtro', async () => {
      const res = await fila(diego, { os: '1/2026' }).expect(200);
      expect(res.body.lancamentos).toEqual([]);
      expect(res.body.os).toEqual([]);
    });

    it('OS que não existe dá lista vazia; formato errado dá 400', async () => {
      expect(ids(await fila(ana, { os: '99/2026' }).expect(200))).toEqual([]);
      await fila(ana, { situacao: 'recusado' }).expect(400);
      await fila(ana, { inicio: '03/12/2026' }).expect(400);
      await fila(ana, { fim: '2026-02-30' }).expect(400);
      await fila(ana, { inicio: '0000-01-01' }).expect(400);
      await comoPessoa(ana).get('/api/aprovacao').expect(400);
    });
  });

  describe('acesso', () => {
    const NEGADO = { codigo: 'ERRO_HTTP_403', mensagem: 'Acesso negado.' };

    // As três rotas da aprovação, com o cliente dado.
    const rotas = (cliente: () => ReturnType<typeof semLogin>) => [
      cliente().get('/api/aprovacao?situacao=pendente'),
      cliente()
        .post('/api/aprovacao/aprovar')
        .send(comVersao([p1])),
      cliente()
        .post(`/api/aprovacao/${p1}/recusar`)
        .send({ motivo: 'M', versao: 0 }),
    ];
    const nada = async () =>
      expect((await situacao(p1)).situacao).toBe('pendente');

    it('sem login recebe 401', async () => {
      for (const r of rotas(semLogin)) {
        expect((await r.expect(401)).body).toEqual({
          codigo: 'ERRO_HTTP_401',
          mensagem: 'Não autenticado.',
        });
      }
      await nada();
    });

    it('ATE (Carla) recebe 403', async () => {
      for (const r of rotas(() => comoPessoa(carla))) {
        expect((await r.expect(403)).body).toEqual(NEGADO);
      }
      await nada();
    });

    it('administrador recebe 403: não tem pessoa nem unidade', async () => {
      for (const r of rotas(http)) {
        expect((await r.expect(403)).body).toEqual(NEGADO);
      }
      await nada();
    });

    it('conta de gestor sem pessoa ligada recebe 403', async () => {
      const { cookie } = await abrirSessao(ds, ['gestor']);
      for (const r of rotas(() => comCookie(app, cookie))) {
        expect((await r.expect(403)).body).toEqual(NEGADO);
      }
      await nada();
    });
  });

  describe('aprovar', () => {
    it('aprova dois de uma vez', async () => {
      const res = await aprovar(ana, [p1, p2, p1]).expect(200);
      expect(res.body).toEqual({ aprovados: 2 });
      for (const id of [p1, p2]) {
        expect(await situacao(id)).toMatchObject({
          situacao: 'aprovado',
          decidido_por: ana,
        });
      }
      expect((await situacao(p3)).situacao).toBe('pendente');
    });

    it('lote com um já recusado responde AP_NAO_PENDENTE e nenhum muda', async () => {
      await recusar(ana, p1, 'Fora do escopo').expect(200);
      const res = await aprovar(ana, [p2, p1]).expect(422);
      expect(res.body.codigo).toBe('AP_NAO_PENDENTE');
      expect((await situacao(p2)).situacao).toBe('pendente');
    });

    it('lote com id inexistente responde AP_LANCAMENTO_INEXISTENTE', async () => {
      const res = await aprovar(ana, [p1, INEXISTENTE]).expect(422);
      expect(res.body.codigo).toBe('AP_LANCAMENTO_INEXISTENTE');
      expect((await situacao(p1)).situacao).toBe('pendente');
    });

    it('Diego aprovando lançamento da gerência responde AP_FORA_DA_UNIDADE', async () => {
      const res = await aprovar(diego, [p1]).expect(422);
      expect(res.body.codigo).toBe('AP_FORA_DA_UNIDADE');
      expect((await situacao(p1)).situacao).toBe('pendente');
    });

    it('aprova lançamento de OS suspensa', async () => {
      await http()
        .patch(`/api/ordens-servico/${osId}/situacao`)
        .send({ situacao: 'suspensa' })
        .expect(200);
      await aprovar(ana, [p1]).expect(200);
      expect((await situacao(p1)).situacao).toBe('aprovado');
    });

    it('lista sem ids responde 400', async () => {
      await aprovar(ana, []).expect(400);
    });
  });

  describe('recusar', () => {
    it('recusa com motivo', async () => {
      const antes = await ds.query(
        'SELECT minutos FROM consumo_itens_os WHERE item_os_id = $1',
        [itemA],
      );
      const res = await recusar(ana, p1, '  Sem relação com o item  ').expect(
        200,
      );
      expect(res.body).toEqual({ id: p1 });
      expect(await situacao(p1)).toMatchObject({
        situacao: 'recusado',
        decidido_por: ana,
        motivo_recusa: 'Sem relação com o item',
      });
      const depois = await ds.query(
        'SELECT minutos FROM consumo_itens_os WHERE item_os_id = $1',
        [itemA],
      );
      expect(Number(depois[0].minutos)).toBe(Number(antes[0].minutos) - 60);
    });

    it('motivo "  " responde AP_MOTIVO_OBRIGATORIO', async () => {
      const res = await recusar(ana, p1, '  ').expect(422);
      expect(res.body.codigo).toBe('AP_MOTIVO_OBRIGATORIO');
      expect((await situacao(p1)).situacao).toBe('pendente');
    });

    it('recusar duas vezes responde AP_NAO_PENDENTE', async () => {
      await recusar(ana, p1, 'Motivo').expect(200);
      const res = await recusar(ana, p1, 'Outra vez').expect(422);
      expect(res.body.codigo).toBe('AP_NAO_PENDENTE');
    });

    it('motivo com 501 caracteres responde 400', async () => {
      await recusar(ana, p1, 'a'.repeat(501)).expect(400);
    });

    it('id inexistente responde 404', async () => {
      await recusar(ana, INEXISTENTE, 'Motivo').expect(404);
    });

    it('Diego recusando lançamento da gerência responde AP_FORA_DA_UNIDADE', async () => {
      const res = await recusar(diego, p1, 'Motivo').expect(422);
      expect(res.body.codigo).toBe('AP_FORA_DA_UNIDADE');
    });
  });

  describe('lançamento alterado com a tela aberta', () => {
    const alterar = (id: string) =>
      ds.query(
        `INSERT INTO apontamentos_alteracoes
           (apontamento_id, alterado_por, justificativa, antes, depois)
         VALUES ($1, $2, 'Horário conferido no registro.', '{}', '{}')`,
        [id, ana],
      );

    it('a fila diz a versão, que sobe a cada alteração', async () => {
      await alterar(p1);
      await alterar(p1);
      const res = await fila(ana).expect(200);
      const versoes = Object.fromEntries(
        res.body.lancamentos.map((l: { id: string; versao: number }) => [
          l.id,
          l.versao,
        ]),
      );
      expect(versoes).toEqual({ [p1]: 2, [p2]: 0, [p3]: 0 });
    });

    it('aprovar avisa de quem é o lançamento, e nenhum do lote muda', async () => {
      await alterar(p1);
      const res = await aprovar(ana, [p2, p1]).expect(422);
      expect(res.body).toEqual({
        codigo: 'AP_ALTERADO_AGORA',
        mensagem:
          'Foi alterado depois que você abriu a tela: Carla Dias em 03/12. Nada foi aprovado: confira os valores novos e aprove de novo.',
      });
      for (const id of [p1, p2]) {
        expect((await situacao(id)).situacao).toBe('pendente');
      }
      await comoPessoa(ana)
        .post('/api/aprovacao/aprovar')
        .send({
          lancamentos: [
            { id: p2, versao: 0 },
            { id: p1, versao: 1 },
          ],
        })
        .expect(200);
    });

    it('com vários alterados, cita três e conta os demais', async () => {
      const p4 = await inserirApontamento(ds, {
        pessoaId: carla,
        itemOsId: itemA,
        data: '2026-12-04',
        minutos: 30,
      });
      for (const id of [p1, p2, p3, p4]) await alterar(id);
      const res = await aprovar(ana, [p1, p2, p3, p4]).expect(422);
      expect(res.body.mensagem).toBe(
        'Foram alterados depois que você abriu a tela: Bruno Lima em 01/12, Carla Dias em 02/12, Carla Dias em 03/12 e mais 1. Nada foi aprovado: confira os valores novos e aprove de novo.',
      );
    });

    it('recusar também avisa e não recusa', async () => {
      await alterar(p1);
      const res = await recusar(ana, p1, 'Motivo').expect(422);
      expect(res.body).toEqual({
        codigo: 'AP_ALTERADO_AGORA',
        mensagem:
          'Este lançamento foi alterado depois que você abriu a tela. Confira os valores novos e tente de novo.',
      });
      expect((await situacao(p1)).situacao).toBe('pendente');
      await recusar(ana, p1, 'Motivo', 1).expect(200);
    });

    it('sem a versão, aprovar e recusar respondem 400', async () => {
      await comoPessoa(ana)
        .post('/api/aprovacao/aprovar')
        .send({ lancamentos: [{ id: p1 }] })
        .expect(400);
      await comoPessoa(ana)
        .post(`/api/aprovacao/${p1}/recusar`)
        .send({ motivo: 'Motivo' })
        .expect(400);
    });
  });

  describe('lançamentos da própria conta', () => {
    let gestoraCarla: string;

    beforeEach(async () => {
      // Carla com os perfis ATE e gestor, na gerência da OS: a fila dela alcançaria os próprios
      // lançamentos, se a regra não os tirasse.
      await ds.query(
        `UPDATE pessoas SET unidade_id = (SELECT id FROM unidades WHERE nome = 'Gerência de Sistemas')
          WHERE id = $1`,
        [carla],
      );
      // Cada pessoa tem uma conta só: a da Carla ganha também o perfil de gestor.
      await ds.query(
        `INSERT INTO usuarios_perfis (usuario_id, perfil)
         SELECT id, 'gestor' FROM usuarios WHERE pessoa_id = $1`,
        [carla],
      );
      gestoraCarla = cookies[carla];
    });

    const como = () => comCookie(app, gestoraCarla);

    it('a fila não traz os próprios lançamentos', async () => {
      const res = await como()
        .get('/api/aprovacao?situacao=pendente')
        .expect(200);
      expect(ids(res)).toEqual([p2]);
      expect(res.body.contagens).toEqual({ pendentes: 1, aprovados: 0 });
    });

    it('aprovar o próprio lançamento responde AP_PROPRIO_LANCAMENTO e nada muda', async () => {
      const res = await como()
        .post('/api/aprovacao/aprovar')
        .send(comVersao([p2, p1]))
        .expect(422);
      expect(res.body).toEqual({
        codigo: 'AP_PROPRIO_LANCAMENTO',
        mensagem: 'Ninguém aprova nem recusa os próprios lançamentos.',
      });
      expect((await situacao(p1)).situacao).toBe('pendente');
      expect((await situacao(p2)).situacao).toBe('pendente');
    });

    it('recusar o próprio lançamento responde AP_PROPRIO_LANCAMENTO e nada muda', async () => {
      const res = await como()
        .post(`/api/aprovacao/${p1}/recusar`)
        .send({ motivo: 'Motivo', versao: 0 })
        .expect(422);
      expect(res.body.codigo).toBe('AP_PROPRIO_LANCAMENTO');
      expect(await situacao(p1)).toMatchObject({
        situacao: 'pendente',
        motivo_recusa: null,
      });
    });

    it('o id inexistente vem antes do próprio lançamento no lote', async () => {
      const res = await como()
        .post('/api/aprovacao/aprovar')
        .send(comVersao([p1, INEXISTENTE]))
        .expect(422);
      expect(res.body.codigo).toBe('AP_LANCAMENTO_INEXISTENTE');
    });

    it('o lançamento de outra pessoa continua aprovável', async () => {
      await como()
        .post('/api/aprovacao/aprovar')
        .send(comVersao([p2]))
        .expect(200);
      expect((await situacao(p2)).situacao).toBe('aprovado');
    });
  });
});
