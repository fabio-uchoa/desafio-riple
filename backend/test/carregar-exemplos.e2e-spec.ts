import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import { CONTAS } from '../src/database/acessos.js';
import { carregarExemplos } from '../src/database/carregar-exemplos.js';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';

const PRODUCAO = { NODE_ENV: 'production' };

describe('Carga dos exemplos (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  const hasher = new PasswordHasher({ logN: 10 });

  beforeAll(async () => {
    app = await criarApp();
    ds = app.get(DataSource);
  });
  beforeEach(() => limparBanco(ds));
  afterAll(() => app.close());

  const carregar = (seVazio: boolean, env: NodeJS.ProcessEnv = {}) =>
    carregarExemplos(ds, hasher, { seVazio, env });
  const contar = async (tabela: string, onde = 'true'): Promise<number> => {
    const [{ n }] = await ds.query(
      `SELECT count(*)::int AS n FROM ${tabela} WHERE ${onde}`,
    );
    return n;
  };
  const contas = () => contar('usuarios', "email LIKE '%@exemplo.test'");
  /** Banco publicado antes de existir login: tem OS, não tem contas. */
  const bancoSemContas = async () => {
    await carregar(false);
    await ds.query('DELETE FROM usuarios');
    await ds.query(`UPDATE unidades SET nome = 'Nome mudado na tela'`);
  };

  it('banco vazio recebe os dados e as contas', async () => {
    await carregar(true);
    expect(await contar('ordens_servico')).toBe(6);
    expect(await contas()).toBe(CONTAS.length);
  });

  it('banco já carregado e sem contas ganha só as contas', async () => {
    await bancoSemContas();
    await carregar(true, { ...PRODUCAO, SENHA_EXEMPLOS: 'segredo' });
    expect(await contas()).toBe(CONTAS.length);
    expect(await contar('unidades', "nome <> 'Nome mudado na tela'")).toBe(0);
    const [{ hash }] = await ds.query(
      `SELECT senha_hash AS hash FROM usuarios WHERE email = 'admin@exemplo.test'`,
    );
    expect(await hasher.verify('segredo', hash)).toBe(true);
  });

  it('em produção, sem SENHA_EXEMPLOS, para antes de mexer no banco', async () => {
    await bancoSemContas();
    await expect(carregar(true, PRODUCAO)).rejects.toThrow(/SENHA_EXEMPLOS/);
    await expect(carregar(false, PRODUCAO)).rejects.toThrow(/SENHA_EXEMPLOS/);
    expect(await contas()).toBe(0);
    expect(await contar('unidades', "nome <> 'Nome mudado na tela'")).toBe(0);
  });

  it('com dados e contas, não altera nada nem exige a senha', async () => {
    await carregar(true);
    await ds.query(`UPDATE usuarios SET nome = 'Outro nome'`);
    await carregar(true, PRODUCAO);
    expect(await contar('usuarios', "nome <> 'Outro nome'")).toBe(0);
  });
});
