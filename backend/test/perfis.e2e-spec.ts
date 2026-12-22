import { Controller, Get, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { semear } from '../src/database/seed.js';
import { Agindo, Papeis, type PessoaAgindo } from '../src/perfis/agindo.js';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';

// Rota só de teste, para exercitar o guard.
@Controller('teste-perfil')
class TestePerfilController {
  @Get()
  @Papeis('gestor')
  ler(@Agindo() agindo: PessoaAgindo) {
    return agindo;
  }
}

describe('Perfis simulados (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;

  beforeAll(async () => {
    app = await criarApp([TestePerfilController]);
    ds = app.get(DataSource);
  });

  beforeEach(async () => {
    await limparBanco(ds);
    await semear(ds);
  });

  afterAll(async () => {
    await app.close();
  });

  async function idDe(nome: string): Promise<string> {
    const [{ id }] = await ds.query(`SELECT id FROM pessoas WHERE nome = $1`, [
      nome,
    ]);
    return id;
  }

  it('lista as quatro pessoas com papel e unidade', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/pessoas')
      .expect(200);
    expect(res.body.map((p: { nome: string }) => p.nome)).toEqual([
      'Ana Souza',
      'Bruno Lima',
      'Carla Dias',
      'Diego Alves',
    ]);
    const ana = res.body[0];
    expect(ana.papel).toBe('gestor');
    expect(ana.unidade).toEqual({
      id: expect.any(String),
      nome: expect.any(String),
    });
    expect(res.body[1].papel).toBe('alocada');
  });

  it('sem cabeçalho responde 401 PERFIL_NAO_INFORMADO', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/teste-perfil')
      .expect(401);
    expect(res.body.codigo).toBe('PERFIL_NAO_INFORMADO');
  });

  it('cabeçalho "abc" responde 401 PERFIL_NAO_INFORMADO', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/teste-perfil')
      .set('X-Pessoa-Id', 'abc')
      .expect(401);
    expect(res.body.codigo).toBe('PERFIL_NAO_INFORMADO');
  });

  it('UUID sem pessoa responde 401 PERFIL_INEXISTENTE', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/teste-perfil')
      .set('X-Pessoa-Id', '00000000-0000-4000-8000-000000000000')
      .expect(401);
    expect(res.body.codigo).toBe('PERFIL_INEXISTENTE');
  });

  it('Carla (alocada) responde 403 PERFIL_SEM_PERMISSAO', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/teste-perfil')
      .set('X-Pessoa-Id', await idDe('Carla Dias'))
      .expect(403);
    expect(res.body.codigo).toBe('PERFIL_SEM_PERMISSAO');
  });

  it('Ana (gestora) responde 200 com o próprio id, papel e unidade', async () => {
    const id = await idDe('Ana Souza');
    const [{ unidade_id: unidadeId }] = await ds.query(
      `SELECT unidade_id FROM pessoas WHERE id = $1`,
      [id],
    );
    const res = await request(app.getHttpServer())
      .get('/api/teste-perfil')
      .set('X-Pessoa-Id', id)
      .expect(200);
    expect(res.body).toEqual({
      id,
      nome: 'Ana Souza',
      papel: 'gestor',
      unidadeId,
    });
  });

  it('GET /api/ordens-servico sem cabeçalho continua 200 (DN-15)', async () => {
    await request(app.getHttpServer()).get('/api/ordens-servico').expect(200);
  });
});
