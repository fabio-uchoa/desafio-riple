import { setTimeout as pausa } from 'node:timers/promises';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { opcoesDeConexao } from '../src/database/conexao.js';
import { bancoForaDoAr } from '../src/database/espera-do-banco.js';
import { semearComOrdens } from '../src/database/seed.js';
import { abrirSessaoDoAdmin, comoAdmin } from './helpers/acesso.js';
import { criarApp } from './helpers/app.js';
import { BancoQueCai } from './helpers/banco-que-cai.js';
import { limparBanco } from './helpers/banco.js';

// No site, o banco desliga sozinho e só volta quando alguém o procura, uns 5 segundos depois.
describe('O banco desliga e volta (e2e)', () => {
  let banco: BancoQueCai;
  /** Direto no PostgreSQL, sem passar pela queda. */
  let direto: DataSource;
  let app: INestApplication;
  /** Aloca o Bruno num item da OS 2/2026, onde ele ainda não está. */
  let alocar: () => request.Test;

  beforeAll(async () => {
    direto = await new DataSource(
      opcoesDeConexao((nome) => process.env[nome]),
    ).initialize();
    const { host, port } = direto.options as { host: string; port: number };
    banco = new BancoQueCai(host, port);
    await banco.voltar();
    vi.stubEnv('DATABASE_HOST', '127.0.0.1');
    vi.stubEnv('DATABASE_PORT', String(banco.porta));
    app = await criarApp();
  });

  beforeEach(async () => {
    // Se o teste anterior falhou no meio da queda, ela não contamina este.
    await banco.voltar();
    await limparBanco(direto);
    await semearComOrdens(direto);
    // O seed limpa as contas junto com as pessoas.
    await abrirSessaoDoAdmin(direto);
    const [livre]: { os: string; item: string; pessoa: string }[] =
      await direto.query(
        `SELECT io.os_id AS os, io.id AS item, p.id AS pessoa
           FROM itens_os io
           JOIN ordens_servico o ON o.id = io.os_id
           CROSS JOIN pessoas p
          WHERE o.numero = '2/2026' AND p.nome = 'Bruno Lima'
          ORDER BY io.id LIMIT 1`,
      );
    alocar = () =>
      comoAdmin(app)
        .post(`/api/ordens-servico/${livre.os}/itens/${livre.item}/alocacoes`)
        .send({ pessoaId: livre.pessoa });
  });

  afterAll(async () => {
    await app.close();
    await banco.cair();
    await direto.destroy();
    vi.unstubAllEnvs();
  });

  const alocacoes = async (): Promise<number> => {
    const [{ n }] = await direto.query(
      'SELECT count(*)::int AS n FROM alocacoes',
    );
    return n;
  };

  /** Pede com o banco fora do ar e só depois o religa: a resposta tem de esperar por ele. */
  async function comOBancoFora<T>(pedir: () => PromiseLike<T>): Promise<T> {
    await banco.cair();
    let respondeu = false;
    const resposta = Promise.resolve(pedir()).finally(() => {
      respondeu = true;
    });
    await pausa(800);
    expect(respondeu).toBe(false);
    await banco.voltar();
    return resposta;
  }

  it('a consulta espera o banco voltar e responde', async () => {
    const res = await comOBancoFora(() =>
      comoAdmin(app).get('/api/ordens-servico'),
    );
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(6);
  });

  it('a gravação espera o banco voltar e grava uma vez só', async () => {
    const antes = await alocacoes();
    const res = await comOBancoFora(() => alocar());
    expect(res.status).toBe(201);
    expect(await alocacoes()).toBe(antes + 1);
  });

  it('esperam também as chamadas que não cabem nas conexões abertas', async () => {
    const respostas = await comOBancoFora(() =>
      Promise.all(
        Array.from({ length: 25 }, () =>
          comoAdmin(app).get('/api/ordens-servico'),
        ),
      ),
    );
    expect(respostas.map((r) => r.status)).toEqual(Array(25).fill(200));
  });

  it('a situação dos serviços também espera, em vez de dizer que o banco caiu', async () => {
    const res = await comOBancoFora(() =>
      request(app.getHttpServer()).get('/api/health'),
    );
    expect(res.body).toEqual({ api: 'ok', banco: 'ok' });
  });

  it('a API espera o banco também para subir', async () => {
    const outra = await comOBancoFora(() => criarApp());
    await request(outra.getHttpServer())
      .get('/api/health')
      .expect({ api: 'ok', banco: 'ok' });
    await outra.close();
  });

  it('se ele desliga no meio de uma gravação, responde 503, não grava, e repetir funciona', async () => {
    const antes = await alocacoes();
    const trava = direto.createQueryRunner();
    await trava.startTransaction();
    await trava.query('LOCK TABLE alocacoes IN ACCESS EXCLUSIVE MODE');
    const presa = Promise.resolve(alocar());
    await vi.waitFor(async () => {
      const [{ n }] = await direto.query(
        `SELECT count(*)::int AS n FROM pg_locks l
          WHERE NOT l.granted AND l.relation = 'alocacoes'::regclass`,
      );
      expect(n).toBe(1);
    });

    await banco.cair();
    const res = await presa;
    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      codigo: 'BANCO_INDISPONIVEL',
      mensagem:
        'O banco de dados não respondeu. Tente de novo em alguns segundos.',
    });

    await trava.rollbackTransaction();
    await trava.release();
    await banco.voltar();
    expect(await alocacoes()).toBe(antes);
    expect((await alocar()).status).toBe(201);
    expect(await alocacoes()).toBe(antes + 1);
  });

  it('reconhece a queda entre dois comandos da mesma transação', async () => {
    const erro: unknown = await app
      .get(DataSource)
      .transaction(async (m) => {
        await m.query('SELECT 1');
        await banco.cair();
        // O TypeORM só fica sabendo quando a conexão avisa que fechou.
        await pausa(100);
        await m.query('SELECT 1');
      })
      .catch((e: unknown) => e);
    expect(bancoForaDoAr(erro)).toBe(true);
  });
});
