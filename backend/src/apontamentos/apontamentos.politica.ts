import { Policy } from '@nestjs/authorization';
import { permissoesDe } from '../acesso/permissoes.js';
import type { Usuario } from '../acesso/usuarios.repositorio.js';

@Policy()
export class ApontamentosPolitica {
  /**
   * Lança e consulta horas, desde que a conta esteja ligada a uma pessoa: o ATE, as dele; o
   * administrador, as da pessoa que escolher (DN-47).
   */
  lancar(usuario: Usuario | null): boolean {
    return (
      !!usuario &&
      usuario.pessoaId !== null &&
      permissoesDe(usuario.perfis).includes('apontamento:lancar')
    );
  }

  /** Escolhe de quem são as horas: só o administrador. */
  lancarPorOutra(usuario: Usuario | null): boolean {
    return this.lancar(usuario) && usuario!.perfis.includes('administrador');
  }
}
