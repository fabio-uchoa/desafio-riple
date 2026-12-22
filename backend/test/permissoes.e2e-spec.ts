import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import type { Perfil } from '../src/acesso/permissoes.js';
import { semearComOrdens } from '../src/database/seed.js';
import { abrirSessao } from './helpers/acesso.js';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';

const ID = '00000000-0000-4000-8000-000000000000';

// Id inexistente e corpo vazio: quem passa pela permissão recebe 400, 404 ou 200, nunca 401/403.
const GERENCIAR: [string, string][] = [
  ['post', '/api/ordens-servico'],
  ['put', `/api/ordens-servico/${ID}`],
  ['patch', `/api/ordens-servico/${ID}/situacao`],
  ['get', `/api/ordens-servico/${ID}/pessoas-elegiveis`],
  ['post', `/api/ordens-servico/${ID}/itens/${ID}/alocacoes`],
  ['delete', `/api/ordens-servico/${ID}/itens/${ID}/alocacoes/${ID}`],
  ['get', '/api/contratos'],
  ['get', '/api/projetos'],
  ['get', '/api/unidades'],
  ['get', '/api/pessoas'],
];
const CONSULTAR: [string, string][] = [
  ['get', '/api/ordens-servico'],
  ['get', `/api/ordens-servico/${ID}`],
];

describe('Permissões por perfil (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  const cookies = {} as Record<Perfil | 'semPessoa' | 'somado', string>;

  beforeAll(async () => {
    app = await criarApp();
    ds = app.get(DataSource);
    await limparBanco(ds);
    await semearComOrdens(ds);
    const [{ id: pessoaId }] = await ds.query(
      `SELECT id FROM pessoas WHERE nome = 'Bruno Lima'`,
    );
    const abrir = async (perfis: Perfil[], pessoa?: string) =>
      (await abrirSessao(ds, perfis, { pessoaId: pessoa })).cookie;
    cookies.administrador = await abrir(['administrador']);
    cookies.gestor = await abrir(['gestor']);
    cookies.gestor_fornecedor = await abrir(['gestor_fornecedor']);
    cookies.ate = await abrir(['ate'], pessoaId);
    cookies.semPessoa = await abrir(['ate']);
    cookies.somado = await abrir(['ate', 'gestor']);
  });
  afterAll(async () => {
    await app.close();
  });

  const chamar = async (metodo: string, rota: string, cookie?: string) => {
    const r = request(app.getHttpServer())[metodo as 'get'](rota);
    if (cookie) r.set('Cookie', cookie);
    return (await r.send(metodo === 'get' ? undefined : {})).status;
  };

  it.each([...GERENCIAR, ...CONSULTAR])(
    'sem login, %s %s responde 401',
    async (metodo, rota) => {
      expect(await chamar(metodo, rota)).toBe(401);
    },
  );

  it.each(GERENCIAR)(
    '%s %s: só administrador e gestor',
    async (metodo, rota) => {
      expect(await chamar(metodo, rota, cookies.ate)).toBe(403);
      expect(await chamar(metodo, rota, cookies.gestor_fornecedor)).toBe(403);
      for (const c of [cookies.administrador, cookies.gestor, cookies.somado]) {
        expect([200, 400, 404]).toContain(await chamar(metodo, rota, c));
      }
    },
  );

  it.each(CONSULTAR)(
    '%s %s: gestor do fornecedor não consulta OS',
    async (metodo, rota) => {
      expect(await chamar(metodo, rota, cookies.gestor_fornecedor)).toBe(403);
    },
  );

  const numeros = async (cookie: string) => {
    const res = await request(app.getHttpServer())
      .get('/api/ordens-servico')
      .set('Cookie', cookie)
      .expect(200);
    return res.body.map((o: { numero: string }) => o.numero).sort();
  };

  it('administrador, gestor e perfis somados veem as seis OS', async () => {
    for (const c of [cookies.administrador, cookies.gestor, cookies.somado]) {
      expect(await numeros(c)).toHaveLength(6);
    }
  });

  it('ATE vê só as OS em que está alocado; sem pessoa ligada, nenhuma', async () => {
    expect(await numeros(cookies.ate)).toEqual(['3/2026', '6/2026']);
    expect(await numeros(cookies.semPessoa)).toEqual([]);
  });

  it('ATE abre a OS alocada; a de outros responde 404', async () => {
    const id = async (numero: string) =>
      (
        await ds.query('SELECT id FROM ordens_servico WHERE numero = $1', [
          numero,
        ])
      )[0].id;
    const abrir = async (numero: string, cookie: string) =>
      chamar('get', `/api/ordens-servico/${await id(numero)}`, cookie);
    expect(await abrir('3/2026', cookies.ate)).toBe(200);
    expect(await abrir('2/2026', cookies.ate)).toBe(404);
    expect(await abrir('3/2026', cookies.semPessoa)).toBe(404);
    expect(await abrir('2/2026', cookies.gestor)).toBe(200);
  });
});
