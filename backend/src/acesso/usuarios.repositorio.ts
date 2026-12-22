import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PERFIS, type Perfil } from './permissoes.js';

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  ativo: boolean;
  pessoaId: string | null;
  /** Fornecedor da conta; só o gestor do fornecedor tem. */
  fornecedorId: string | null;
  perfis: Perfil[];
}

export interface UnidadeDaConta {
  id: string;
  nome: string;
}

/**
 * O e-mail na busca e na contagem de tentativas. Os dois têm de usar esta mesma conversão: o banco
 * reduz algumas letras de outro jeito, e cada grafia ganharia uma contagem nova.
 */
export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

const SELECAO = `
  SELECT u.id, u.nome, u.email, u.ativo, u.pessoa_id AS "pessoaId",
         u.fornecedor_id AS "fornecedorId",
         u.senha_hash AS "senhaHash",
         ARRAY(SELECT perfil FROM usuarios_perfis WHERE usuario_id = u.id) AS perfis
    FROM usuarios u`;

@Injectable()
export class UsuariosRepositorio {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  /** Conta ativa com os perfis de agora; inativa ou apagada é `null` e encerra a sessão. */
  async ativoPorId(id: string): Promise<Usuario | null> {
    const linha = await this.buscar('u.id = $1 AND u.ativo', id);
    return linha?.usuario ?? null;
  }

  /** Unidade da pessoa ligada à conta; `null` para conta sem pessoa (administrador, fornecedor). */
  async unidadeDe(usuario: Usuario): Promise<UnidadeDaConta | null> {
    if (usuario.pessoaId === null) return null;
    const linhas: UnidadeDaConta[] = await this.ds.query(
      `SELECT u.id, u.nome FROM pessoas p JOIN unidades u ON u.id = p.unidade_id
        WHERE p.id = $1`,
      [usuario.pessoaId],
    );
    return linhas[0] ?? null;
  }

  /** Única consulta que entrega o hash: só o login usa. */
  comSenhaPorEmail(
    email: string,
  ): Promise<{ usuario: Usuario; senhaHash: string } | null> {
    return this.buscar('lower(u.email) = $1', normalizarEmail(email));
  }

  private async buscar(condicao: string, valor: string) {
    const linhas: (Usuario & { senhaHash: string })[] = await this.ds.query(
      `${SELECAO} WHERE ${condicao}`,
      [valor],
    );
    if (linhas.length === 0) return null;
    const { senhaHash, ...usuario } = linhas[0];
    usuario.perfis.sort((a, b) => PERFIS.indexOf(a) - PERFIS.indexOf(b));
    return { usuario, senhaHash };
  }
}
