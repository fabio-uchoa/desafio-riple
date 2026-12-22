import { createHash, randomBytes } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import type { Perfil } from '../../src/acesso/permissoes.js';

export const COOKIE = '__Host-sid';

const idDaSessao = (token: string) =>
  createHash('sha256').update(token).digest('base64url');

/** Cria um usuário com sessão aberta direto no banco e devolve o cookie. */
export async function abrirSessao(
  ds: DataSource,
  perfis: Perfil[],
  opcoes: { token?: string; pessoaId?: string; fornecedorId?: string } = {},
): Promise<{ usuarioId: string; cookie: string }> {
  const token = opcoes.token ?? randomBytes(32).toString('base64url');
  const [{ id }]: { id: string }[] = await ds.query(
    `INSERT INTO usuarios (nome, email, senha_hash, pessoa_id, fornecedor_id)
     VALUES ('Conta de teste', $1, 'sem-senha', $2, $3) RETURNING id`,
    [
      `${idDaSessao(token)}@teste.test`,
      opcoes.pessoaId ?? null,
      opcoes.fornecedorId ?? null,
    ],
  );
  for (const perfil of perfis) {
    await ds.query(
      'INSERT INTO usuarios_perfis (usuario_id, perfil) VALUES ($1, $2)',
      [id, perfil],
    );
  }
  await ds.query(
    `INSERT INTO sessoes (id, usuario_id, criada_em, expira_em, ultima_atividade_em)
     VALUES ($1, $2, now(), now() + interval '1 day', now())`,
    [idDaSessao(token), id],
  );
  return { usuarioId: id, cookie: `${COOKIE}=${token}` };
}

const TOKEN_ADMIN = 'a'.repeat(43);

/** `limparBanco` chama: assim `comoAdmin` vale depois de cada limpeza. */
export async function abrirSessaoDoAdmin(ds: DataSource): Promise<void> {
  await abrirSessao(ds, ['administrador'], { token: TOKEN_ADMIN });
}

/** Cliente HTTP já autenticado como o administrador de teste. */
export function comoAdmin(app: INestApplication) {
  return request
    .agent(app.getHttpServer())
    .set('Cookie', `${COOKIE}=${TOKEN_ADMIN}`);
}
