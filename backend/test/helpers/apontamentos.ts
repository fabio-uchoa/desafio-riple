import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import type { Perfil } from '../../src/acesso/permissoes.js';
import { abrirSessao } from './acesso.js';

// Grava um apontamento direto no banco, sem passar pelas regras. Devolve o id.
export async function inserirApontamento(
  ds: DataSource,
  a: {
    pessoaId: string;
    itemOsId: string;
    data: string;
    minutos: number;
    /** Sem horário, fica como os lançamentos anteriores à entrada e saída. */
    entrada?: string;
    saida?: string;
    situacao?: 'pendente' | 'aprovado' | 'recusado';
    decididoPor?: string;
    motivo?: string;
    atividade?: string;
  },
): Promise<string> {
  const situacao = a.situacao ?? 'pendente';
  const decidido = situacao !== 'pendente';
  const [{ id }] = await ds.query(
    `INSERT INTO apontamentos
       (pessoa_id, item_os_id, data, minutos, atividade, situacao, motivo_recusa, decidido_por, hora_entrada, hora_saida, decidido_em,
        almoco_minutos)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, ${decidido ? 'now()' : 'NULL'},
             COALESCE(extract(epoch FROM $10::time - $9::time)::int / 60
                      + CASE WHEN $10::time < $9::time THEN 1440 ELSE 0 END - $4::int, 0))
     RETURNING id`,
    [
      a.pessoaId,
      a.itemOsId,
      a.data,
      a.minutos,
      a.atividade ?? 'Atividade de teste',
      situacao,
      a.motivo ?? (situacao === 'recusado' ? 'Motivo de teste' : null),
      a.decididoPor ?? null,
      a.entrada ?? null,
      a.saida ?? null,
    ],
  );
  return id;
}

/**
 * Abre uma conta com sessão para cada pessoa, com o perfil dado (`ate` lança, `gestor` aprova),
 * e devolve o cookie de cada uma pelo id da pessoa.
 */
export async function sessoesDasPessoas(
  ds: DataSource,
  perfis: Record<string, Perfil>,
): Promise<Record<string, string>> {
  const cookies: Record<string, string> = {};
  for (const [pessoaId, perfil] of Object.entries(perfis)) {
    cookies[pessoaId] = (await abrirSessao(ds, [perfil], { pessoaId })).cookie;
  }
  return cookies;
}

/** Cliente HTTP autenticado com o cookie dado. */
export function comCookie(app: INestApplication, cookie: string) {
  return request.agent(app.getHttpServer()).set('Cookie', cookie);
}
