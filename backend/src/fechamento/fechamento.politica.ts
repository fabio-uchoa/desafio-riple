import { Policy } from '@nestjs/authorization';
import { permissoesDe, type Permissao } from '../acesso/permissoes.js';
import type { Usuario } from '../acesso/usuarios.repositorio.js';

/** O administrador ligado a uma pessoa age por qualquer fornecedor. */
export const alcancaTodos = ({ perfis, pessoaId }: Usuario): boolean =>
  perfis.includes('administrador') && pessoaId !== null;

@Policy()
export class FechamentoPolitica {
  /** Fatura as OS do período: o gestor e o administrador, desde que a conta esteja ligada a uma pessoa. */
  fechar(usuario: Usuario | null): boolean {
    return this.daPessoa(usuario, 'periodo:fechar');
  }

  /** Cuida dos períodos e reabre OS e período: só o administrador (DN-39, DN-46). */
  administrar(usuario: Usuario | null): boolean {
    return this.daPessoa(usuario, 'periodo:administrar');
  }

  /**
   * Acompanha os períodos: o gestor do fornecedor, desde que a conta esteja ligada a um fornecedor,
   * e o administrador, em todos os fornecedores (DN-47).
   */
  acompanhar(usuario: Usuario | null): boolean {
    return this.doFornecedor(usuario, 'periodo:consultar_fornecedor');
  }

  /** Valida o relatório de horas e envia o RST, com a mesma condição de acompanhar. */
  responder(usuario: Usuario | null): boolean {
    return this.doFornecedor(usuario, 'documento:responder');
  }

  private daPessoa(usuario: Usuario | null, permissao: Permissao): boolean {
    return (
      !!usuario &&
      usuario.pessoaId !== null &&
      permissoesDe(usuario.perfis).includes(permissao)
    );
  }

  private doFornecedor(usuario: Usuario | null, permissao: Permissao): boolean {
    return (
      !!usuario &&
      (usuario.fornecedorId !== null || alcancaTodos(usuario)) &&
      permissoesDe(usuario.perfis).includes(permissao)
    );
  }
}
