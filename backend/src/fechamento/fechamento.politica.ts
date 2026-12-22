import { Policy } from '@nestjs/authorization';
import { permissoesDe } from '../acesso/permissoes.js';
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
}
