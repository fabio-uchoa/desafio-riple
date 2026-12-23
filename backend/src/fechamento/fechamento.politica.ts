import { Policy } from '@nestjs/authorization';
import { permissoesDe, type Permissao } from '../acesso/permissoes.js';
import type { Usuario } from '../acesso/usuarios.repositorio.js';

@Policy()
export class FechamentoPolitica {
  /** Consulta e fecha períodos: o gestor, desde que a conta esteja ligada a uma pessoa (e à unidade dela). */
  fechar(usuario: Usuario | null): boolean {
    return (
      !!usuario &&
      usuario.pessoaId !== null &&
      permissoesDe(usuario.perfis).includes('periodo:fechar')
    );
  }

  /** Acompanha os períodos: o gestor do fornecedor, desde que a conta esteja ligada a um fornecedor. */
  acompanhar(usuario: Usuario | null): boolean {
    return this.doFornecedor(usuario, 'periodo:consultar_fornecedor');
  }

  /** Valida o relatório de horas e envia o RST, com a mesma condição de acompanhar. */
  responder(usuario: Usuario | null): boolean {
    return this.doFornecedor(usuario, 'documento:responder');
  }

  private doFornecedor(usuario: Usuario | null, permissao: Permissao): boolean {
    return (
      !!usuario &&
      usuario.fornecedorId !== null &&
      permissoesDe(usuario.perfis).includes(permissao)
    );
  }
}
