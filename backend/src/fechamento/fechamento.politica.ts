import { Policy } from '@nestjs/authorization';
import { permissoesDe, type Permissao } from '../acesso/permissoes.js';
import type { Usuario } from '../acesso/usuarios.repositorio.js';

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

  /** Acompanha os períodos: o gestor do fornecedor, desde que a conta esteja ligada a um fornecedor. */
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
      usuario.fornecedorId !== null &&
      permissoesDe(usuario.perfis).includes(permissao)
    );
  }
}
