import { Policy } from '@nestjs/authorization';
import { permissoesDe, type Permissao } from '../acesso/permissoes.js';
import type { Usuario } from '../acesso/usuarios.repositorio.js';

function pode(usuario: Usuario | null, permissao: Permissao): boolean {
  return permissoesDe(usuario?.perfis ?? []).includes(permissao);
}

@Policy()
export class OrdensServicoPolitica {
  /** Lista e detalhe completo, com valores, contrato, ESP e pessoas. */
  consultar(usuario: Usuario | null): boolean {
    return pode(usuario, 'os:consultar_todas');
  }

  gerenciar(usuario: Usuario | null): boolean {
    return pode(usuario, 'os:gerenciar');
  }
}
