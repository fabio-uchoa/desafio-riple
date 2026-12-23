import { Policy } from '@nestjs/authorization';
import { permissoesDe } from '../acesso/permissoes.js';
import type { Usuario } from '../acesso/usuarios.repositorio.js';

@Policy()
export class AprovacaoPolitica {
  /** Decide sobre as horas: o gestor e o administrador, desde que a conta esteja ligada a uma pessoa (e à unidade dela). */
  aprovar(usuario: Usuario | null): boolean {
    return (
      !!usuario &&
      usuario.pessoaId !== null &&
      permissoesDe(usuario.perfis).includes('apontamento:aprovar')
    );
  }
}
