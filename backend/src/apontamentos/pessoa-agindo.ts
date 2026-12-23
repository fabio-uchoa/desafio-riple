import { ForbiddenException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import type { Usuario } from '../acesso/usuarios.repositorio.js';

/**
 * Quem lança ou decide sobre as horas: a pessoa dos dados ligada à conta, com a unidade até onde ela
 * alcança. Nula é todas: o administrador (RN-37).
 */
export interface PessoaAgindo {
  id: string;
  nome: string;
  unidadeId: string | null;
}

/** Lê a pessoa pelo id; `null` se não existe. */
export async function lerPessoaAgindo(
  ds: DataSource,
  pessoaId: string,
): Promise<PessoaAgindo | null> {
  const linhas: PessoaAgindo[] = await ds.query(
    `SELECT id, nome, unidade_id AS "unidadeId" FROM pessoas WHERE id = $1`,
    [pessoaId],
  );
  return linhas[0] ?? null;
}

/**
 * A pessoa ligada à conta que fez a requisição. A política já exige `pessoaId`; sem ele, ou com a
 * pessoa apagada, responde o mesmo 403 da autorização.
 */
export async function pessoaDaConta(
  ds: DataSource,
  usuario: Usuario,
): Promise<PessoaAgindo> {
  const pessoa =
    usuario.pessoaId === null
      ? null
      : await lerPessoaAgindo(ds, usuario.pessoaId);
  if (!pessoa) throw new ForbiddenException();
  return usuario.perfis.includes('administrador')
    ? { ...pessoa, unidadeId: null }
    : pessoa;
}
