import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { confiarNosProxies } from '../src/proxies.js';
import { semearAcessos } from '../src/database/acessos.js';
import { semear } from '../src/database/seed.js';
import { COOKIE } from './helpers/acesso.js';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';

const INVALIDAS = {
  codigo: 'ACESSO_CREDENCIAIS_INVALIDAS',
  mensagem: 'E-mail ou senha incorretos.',
};

describe('Autenticação (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;

  // Um app por teste: o limite de tentativas fica na memória dele.
  beforeEach(async () => {
    app = await criarApp();
    ds = app.get(DataSource);
    await limparBanco(ds);
    await semear(ds);
    await semearAcessos(ds, new PasswordHasher({ logN: 10 }));
  });
  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const entrar = (email: unknown, senha: unknown) =>
    http().post('/api/auth/entrar').send({ email, senha });
  const cookieDe = (res: request.Response): string => {
    const linha = (res.get('Set-Cookie') ?? []).find((c) =>
      c.startsWith(`${COOKIE}=`),
    );
    return linha!.split(';')[0];
  };
  const eu = (cookie: string) =>
    http().get('/api/auth/eu').set('Cookie', cookie);

  it('login certo devolve a conta sem o hash e abre sessão em cookie HttpOnly', async () => {
    const res = await entrar('gestor@exemplo.test', 'Gestor@2026').expect(200);
    const conta = {
      id: expect.any(String),
      nome: 'Ana Souza',
      email: 'gestor@exemplo.test',
      perfis: ['gestor'],
      permissoes: [
        'apontamento:aprovar',
        'os:consultar_todas',
        'os:gerenciar',
        'periodo:fechar',
      ],
      unidade: { id: expect.any(String), nome: 'Diretoria de Tecnologia' },
    };
    expect(res.body).toEqual(conta);
    expect(res.get('Set-Cookie')![0]).toMatch(/HttpOnly/);
    expect(res.get('Set-Cookie')![0]).toMatch(/SameSite=Lax/i);
    const r = await eu(cookieDe(res)).expect(200);
    expect(r.body).toEqual(conta);
  });

  it('a conta da Carla é ATE, lança horas e traz a unidade da pessoa', async () => {
    const res = await entrar('carla@exemplo.test', 'Carla@2026').expect(200);
    const [{ id }] = await ds.query(
      `SELECT id FROM unidades WHERE nome = 'Coordenadoria de Apoio'`,
    );
    const conta = {
      id: expect.any(String),
      nome: 'Carla Dias',
      email: 'carla@exemplo.test',
      perfis: ['ate'],
      permissoes: ['apontamento:lancar'],
      unidade: { id, nome: 'Coordenadoria de Apoio' },
    };
    expect(res.body).toEqual(conta);
    expect((await eu(cookieDe(res)).expect(200)).body).toEqual(conta);
  });

  it('conta sem pessoa ligada (fornecedor) traz unidade nula', async () => {
    const res = await entrar('fornecedor@exemplo.test', 'Fornecedor@2026');
    expect(res.status).toBe(200);
    expect(res.body.unidade).toBeNull();
    expect((await eu(cookieDe(res)).expect(200)).body.unidade).toBeNull();
  });

  it('o e-mail vale com maiúsculas e espaços em volta', async () => {
    await entrar('  Admin@Exemplo.test ', 'Admin@2026').expect(200);
  });

  it('senha errada e e-mail desconhecido respondem igual', async () => {
    const a = await entrar('admin@exemplo.test', 'errada').expect(401);
    const b = await entrar('ninguem@exemplo.test', 'errada').expect(401);
    expect(a.body).toEqual(INVALIDAS);
    expect(b.body).toEqual(INVALIDAS);
  });

  it('conta inativa só é informada com a senha certa', async () => {
    const certa = await entrar('inativo@exemplo.test', 'Inativo@2026').expect(
      403,
    );
    expect(certa.body).toEqual({
      codigo: 'ACESSO_CONTA_INATIVA',
      mensagem: 'Esta conta está inativa. Procure o administrador do sistema.',
    });
    expect(certa.get('Set-Cookie')).toBeUndefined();
    const errada = await entrar('inativo@exemplo.test', 'x').expect(401);
    expect(errada.body).toEqual(INVALIDAS);
  });

  it('campos vazios ou de outro tipo: 400', async () => {
    for (const [email, senha] of [
      ['', 'x'],
      ['a@b.test', ''],
      [1, 'x'],
      [undefined, undefined],
    ]) {
      const res = await entrar(email, senha).expect(400);
      expect(res.body.codigo).toBe('ENTRADA_INVALIDA');
    }
  });

  it('sair encerra a sessão no servidor e pode ser repetido', async () => {
    const cookie = cookieDe(await entrar('admin@exemplo.test', 'Admin@2026'));
    await http().post('/api/auth/sair').set('Cookie', cookie).expect(204);
    await eu(cookie).expect(401);
    await http().post('/api/auth/sair').set('Cookie', cookie).expect(204);
  });

  it.each([
    ['passados 7 dias da entrada', `expira_em = now() - interval '1 second'`],
    [
      'depois de 8 horas sem uso',
      `ultima_atividade_em = now() - interval '8 hours 1 minute'`,
    ],
  ])('a sessão não vale %s', async (_, mudanca) => {
    const cookie = cookieDe(await entrar('admin@exemplo.test', 'Admin@2026'));
    await ds.query(`UPDATE sessoes SET ${mudanca}`);
    await eu(cookie).expect(401);
  });

  it('a sessão continua com 7 horas sem uso e dura 7 dias', async () => {
    const cookie = cookieDe(await entrar('admin@exemplo.test', 'Admin@2026'));
    const [{ dias }] = await ds.query(
      `SELECT extract(epoch FROM expira_em - criada_em)::int / 86400 AS dias
         FROM sessoes ORDER BY criada_em DESC LIMIT 1`,
    );
    expect(dias).toBe(7);
    await ds.query(
      `UPDATE sessoes SET ultima_atividade_em = now() - interval '7 hours'`,
    );
    await eu(cookie).expect(200);
  });

  it('desativar a conta derruba a sessão aberta', async () => {
    const cookie = cookieDe(await entrar('ate@exemplo.test', 'Ate@2026'));
    await eu(cookie).expect(200);
    await ds.query(
      `UPDATE usuarios SET ativo = false WHERE email = 'ate@exemplo.test'`,
    );
    await eu(cookie).expect(401);
  });

  it('a 11ª tentativa no mesmo e-mail responde 429, sem travar outra conta', async () => {
    for (let i = 0; i < 10; i++) {
      await entrar(i % 2 ? 'ADMIN@exemplo.test' : 'admin@exemplo.test', 'x');
    }
    const res = await entrar('admin@exemplo.test', 'Admin@2026').expect(429);
    expect(res.body).toEqual({
      codigo: 'ERRO_HTTP_429',
      mensagem: 'Requisições demais. Tente de novo mais tarde.',
    });
    await entrar('gestor@exemplo.test', 'Gestor@2026').expect(200);
  });

  it('um caractere parecido com "i" não abre outra contagem para a mesma conta', async () => {
    // O banco reduz "İ" a "i"; se a busca seguisse o banco, cada grafia renderia 10 tentativas.
    const res = await entrar('admİn@exemplo.test', 'Admin@2026').expect(401);
    expect(res.body).toEqual(INVALIDAS);
  });

  it('caractere nulo no e-mail é entrada malformada, não erro do servidor', async () => {
    await entrar('a\u0000b@exemplo.test', 'x').expect(400);
  });

  it('entrar de novo troca a sessão: o cookie antigo deixa de valer', async () => {
    const antigo = cookieDe(await entrar('ate@exemplo.test', 'Ate@2026'));
    const res = await entrar('admin@exemplo.test', 'Admin@2026')
      .set('Cookie', antigo)
      .expect(200);
    await eu(antigo).expect(401);
    await eu(cookieDe(res)).expect(200);
  });

  it('atrás de um proxy confiável, cada IP de origem tem a própria contagem', async () => {
    confiarNosProxies(app as NestExpressApplication, '1');
    const de = (ip: string) =>
      entrar('admin@exemplo.test', 'errada').set('X-Forwarded-For', ip);
    for (let i = 0; i < 10; i++) await de('203.0.113.1').expect(401);
    await de('203.0.113.1').expect(429);
    await de('203.0.113.2').expect(401);
  });

  it('sem proxy configurado, o cabeçalho de origem não engana o limite', async () => {
    confiarNosProxies(app as NestExpressApplication, undefined);
    for (let i = 0; i < 10; i++) {
      await entrar('admin@exemplo.test', 'errada')
        .set('X-Forwarded-For', `203.0.113.${i}`)
        .expect(401);
    }
    await entrar('admin@exemplo.test', 'errada')
      .set('X-Forwarded-For', '203.0.113.99')
      .expect(429);
  });

  it('sem login, só a saúde e a entrada respondem', async () => {
    await http().get('/api/health').expect(200);
    const res = await http().get('/api/auth/eu').expect(401);
    expect(res.body).toEqual({
      codigo: 'ERRO_HTTP_401',
      mensagem: 'Não autenticado.',
    });
  });
});
