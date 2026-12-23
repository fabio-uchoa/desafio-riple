import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import { CONTAS, semearAcessos } from '../src/database/acessos.js';
import { semear } from '../src/database/seed.js';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';

describe('Logins de teste (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  const hasher = new PasswordHasher({ logN: 10 });

  beforeAll(async () => {
    app = await criarApp();
    ds = app.get(DataSource);
  });
  beforeEach(async () => {
    await limparBanco(ds);
    await semear(ds);
  });
  afterAll(async () => {
    await app.close();
  });

  const contas = () =>
    ds.query(`
      SELECT u.email, u.ativo, u.senha_hash AS hash, p.perfil, pe.nome AS pessoa,
             f.razao_social AS fornecedor
        FROM usuarios u
        JOIN usuarios_perfis p ON p.usuario_id = u.id
        LEFT JOIN pessoas pe ON pe.id = u.pessoa_id
        LEFT JOIN fornecedores f ON f.id = u.fornecedor_id
       WHERE u.email LIKE '%@exemplo.test'
       ORDER BY u.email`);

  it('cria as seis contas ligadas aos dados de exemplo', async () => {
    await semearAcessos(ds, hasher);
    const linhas = await contas();
    expect(linhas.map((l: object) => ({ ...l, hash: undefined }))).toEqual([
      {
        hash: undefined,
        email: 'admin@exemplo.test',
        ativo: true,
        perfil: 'administrador',
        pessoa: 'Administrador de Teste',
        fornecedor: null,
      },
      {
        hash: undefined,
        email: 'ate@exemplo.test',
        ativo: true,
        perfil: 'ate',
        pessoa: 'Bruno Lima',
        fornecedor: null,
      },
      {
        hash: undefined,
        email: 'carla@exemplo.test',
        ativo: true,
        perfil: 'ate',
        pessoa: 'Carla Dias',
        fornecedor: null,
      },
      {
        hash: undefined,
        email: 'fornecedor@exemplo.test',
        ativo: true,
        perfil: 'gestor_fornecedor',
        pessoa: null,
        fornecedor: 'Alfa Sistemas Ltda',
      },
      {
        hash: undefined,
        email: 'gestor@exemplo.test',
        ativo: true,
        perfil: 'gestor',
        pessoa: 'Ana Souza',
        fornecedor: null,
      },
      {
        hash: undefined,
        email: 'inativo@exemplo.test',
        ativo: false,
        perfil: 'ate',
        pessoa: 'Diego Alves',
        fornecedor: null,
      },
    ]);
  });

  it('guarda só o hash de cada senha, e ele confere', async () => {
    await semearAcessos(ds, hasher);
    for (const linha of await contas()) {
      const conta = CONTAS.find((c) => c.email === linha.email)!;
      expect(linha.hash).not.toContain(conta.senha);
      expect(await hasher.verify(conta.senha, linha.hash)).toBe(true);
    }
  });

  it('a senha única substitui todas', async () => {
    await semearAcessos(ds, hasher, 'senha-unica');
    for (const { hash } of await contas()) {
      expect(await hasher.verify('senha-unica', hash)).toBe(true);
    }
  });

  it('rodar de novo não duplica nem troca a senha de conta existente', async () => {
    await semearAcessos(ds, hasher);
    const antes = await contas();
    await semearAcessos(ds, hasher, 'outra');
    expect(await contas()).toEqual(antes);
  });

  it('e-mail é único sem diferenciar maiúsculas', async () => {
    await semearAcessos(ds, hasher);
    await expect(
      ds.query(
        `INSERT INTO usuarios (nome, email, senha_hash) VALUES ('X', 'ADMIN@exemplo.test', 'x')`,
      ),
    ).rejects.toMatchObject({ code: '23505' });
  });
});
