import { INestApplication } from '@nestjs/common';
import type { SessionRecord, SessionStore } from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { DataSource } from 'typeorm';
import { SessoesRepositorio } from '../src/acesso/sessoes.repositorio.js';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';

// A suíte do pacote usa ids "user-<uuid>"; aqui eles viram contas de verdade, por causa da FK.
const paraBanco = (id: string) => id.replace('user-', '');
const paraSuite = (s: SessionRecord): SessionRecord => ({
  ...s,
  userId: `user-${s.userId}`,
});

describe('Sessões no banco: contrato do pacote (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;

  beforeAll(async () => {
    app = await criarApp();
    ds = app.get(DataSource);
    await limparBanco(ds);
  });
  afterAll(async () => {
    await app.close();
  });

  const comContas = (): { sessions: SessionStore } => {
    const r = app.get(SessoesRepositorio);
    return {
      sessions: {
        getSession: async (id) => {
          const s = await r.getSession(id);
          return s && paraSuite(s);
        },
        createSession: async (s) => {
          const id = paraBanco(s.userId);
          await ds.query(
            `INSERT INTO usuarios (id, nome, email, senha_hash)
             VALUES ($1::uuid, 'Suíte', $2, 'x') ON CONFLICT DO NOTHING`,
            [id, `${id}@teste.test`],
          );
          await r.createSession({ ...s, userId: id });
        },
        touchSession: (id, em) => r.touchSession(id, em),
        deleteSession: (id) => r.deleteSession(id),
        listUserSessions: async (id) =>
          (await r.listUserSessions(paraBanco(id))).map(paraSuite),
        deleteUserSessions: (id) => r.deleteUserSessions(paraBanco(id)),
      },
    };
  };

  for (const caso of authenticationStoreContract(comContas, {
    contracts: ['sessions'],
    concurrent: true,
  })) {
    it(caso.name, () => caso.run());
  }
});
