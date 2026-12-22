import { Policy } from '@nestjs/authorization';
import { permissoesDe } from '../acesso/permissoes.js';
import type { Usuario } from '../acesso/usuarios.repositorio.js';

@Policy()
export class ApontamentosPolitica {
  /** Lança e consulta as próprias horas: o ATE, desde que a conta esteja ligada a uma pessoa. */
  lancar(usuario: Usuario | null): boolean {
    return (
      !!usuario &&
      usuario.pessoaId !== null &&
      permissoesDe(usuario.perfis).includes('apontamento:lancar')
    );
  }
}
