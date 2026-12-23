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
const ADMINISTRAR: [string, string][] = [
  ['get', '/api/periodos'],
  ['post', '/api/periodos'],
  ['put', `/api/periodos/${ID}`],
  ['delete', `/api/periodos/${ID}`],
  ['post', `/api/periodos/${ID}/fechar`],
  ['post', `/api/periodos/${ID}/reabrir`],
  ['post', `/api/fechamento/${ID}/ordens/${ID}/reabrir`],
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
    const [{ id: gestoraId }] = await ds.query(
      `SELECT id FROM pessoas WHERE nome = 'Ana Souza'`,
    );
    const [{ id: administradorId }] = await ds.query(
      `SELECT id FROM pessoas WHERE nome = 'Administrador de Teste'`,
    );
    cookies.administrador = await abrir(['administrador'], administradorId);
    cookies.gestor = await abrir(['gestor'], gestoraId);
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

  it.each([...GERENCIAR, ...CONSULTAR, ...ADMINISTRAR])(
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
    '%s %s: só quem vê todas as OS; ATE e fornecedor recebem 403',
    async (metodo, rota) => {
      expect(await chamar(metodo, rota, cookies.ate)).toBe(403);
      expect(await chamar(metodo, rota, cookies.gestor_fornecedor)).toBe(403);
      for (const c of [cookies.administrador, cookies.gestor, cookies.somado]) {
        expect([200, 404]).toContain(await chamar(metodo, rota, c));
      }
    },
  );

  it.each(ADMINISTRAR)('%s %s: só o administrador', async (metodo, rota) => {
    for (const c of [
      cookies.gestor,
      cookies.somado,
      cookies.ate,
      cookies.gestor_fornecedor,
    ]) {
      expect(await chamar(metodo, rota, c)).toBe(403);
    }
    expect([200, 400, 404]).toContain(
      await chamar(metodo, rota, cookies.administrador),
    );
  });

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

  it('nem a OS em que está alocado o ATE abre', async () => {
    const [{ id }] = await ds.query(
      `SELECT id FROM ordens_servico WHERE numero = '3/2026'`,
    );
    const rota = `/api/ordens-servico/${id}`;
    expect(await chamar('get', rota, cookies.ate)).toBe(403);
    expect(await chamar('get', rota, cookies.gestor)).toBe(200);
  });
});
