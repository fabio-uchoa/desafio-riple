import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

interface LinhaSessao {
  id: string;
  usuario_id: string;
  criada_em: Date;
  expira_em: Date;
  ultima_atividade_em: Date;
  mfa: SessionRecord['mfa'] | null;
  dados: Record<string, unknown> | null;
}

function paraRegistro(l: LinhaSessao): SessionRecord {
  return {
    id: l.id,
    userId: l.usuario_id,
    createdAt: l.criada_em,
    expiresAt: l.expira_em,
    lastActiveAt: l.ultima_atividade_em,
    ...(l.mfa ? { mfa: l.mfa } : {}),
    ...(l.dados ? { metadata: l.dados } : {}),
  };
}

/** Sessões no PostgreSQL. Os horários vêm do pacote, nunca do relógio do banco. */
@Injectable()
export class SessoesRepositorio implements SessionStore {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    armazenamento: AuthenticationStorage,
  ) {
    armazenamento.registerSource({ sessions: this });
  }

  async getSession(id: string): Promise<SessionRecord | undefined> {
    const linhas: LinhaSessao[] = await this.ds.query(
      'SELECT * FROM sessoes WHERE id = $1',
      [id],
    );
    return linhas[0] && paraRegistro(linhas[0]);
  }

  async createSession(s: SessionRecord): Promise<void> {
    // Aproveita a entrada para apagar as vencidas; a tabela não cresce sem fim.
    await this.ds.query('DELETE FROM sessoes WHERE expira_em <= $1', [
      s.lastActiveAt,
    ]);
    await this.ds.query(
      `INSERT INTO sessoes
         (id, usuario_id, criada_em, expira_em, ultima_atividade_em, mfa, dados)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        s.id,
        s.userId,
        s.createdAt,
        s.expiresAt,
        s.lastActiveAt,
        s.mfa ?? null,
        s.metadata ? JSON.stringify(s.metadata) : null,
      ],
    );
  }

  async touchSession(id: string, em: Date): Promise<void> {
    await this.ds.query(
      `UPDATE sessoes SET ultima_atividade_em = $2
        WHERE id = $1 AND ultima_atividade_em < $2`,
      [id, em],
    );
  }

  async deleteSession(id: string): Promise<boolean> {
    // No DELETE, o TypeORM devolve [linhas, quantidade].
    const [, apagadas]: [unknown[], number] = await this.ds.query(
      'DELETE FROM sessoes WHERE id = $1',
      [id],
    );
    return apagadas > 0;
  }

  async listUserSessions(usuarioId: string): Promise<SessionRecord[]> {
    const linhas: LinhaSessao[] = await this.ds.query(
      'SELECT * FROM sessoes WHERE usuario_id = $1',
      [usuarioId],
    );
    return linhas.map(paraRegistro);
  }

  async deleteUserSessions(usuarioId: string): Promise<void> {
    await this.ds.query('DELETE FROM sessoes WHERE usuario_id = $1', [
      usuarioId,
    ]);
  }
}
