import { Policy } from '@nestjs/authorization';
import { permissoesDe, type Permissao } from '../acesso/permissoes.js';
import type { Usuario } from '../acesso/usuarios.repositorio.js';

function pode(usuario: Usuario | null, ...alguma: Permissao[]): boolean {
  const tem = permissoesDe(usuario?.perfis ?? []);
  return alguma.some((p) => tem.includes(p));
}

@Policy()
export class OrdensServicoPolitica {
  /** Entra na consulta; quais OS aparecem é o `escopoDe` que decide. */
  consultar(usuario: Usuario | null): boolean {
    return pode(usuario, 'os:consultar_todas', 'os:consultar_alocadas');
  }

  gerenciar(usuario: Usuario | null): boolean {
    return pode(usuario, 'os:gerenciar');
  }
}

/** Quais OS a consulta alcança: todas, ou só as que têm a pessoa alocada. */
export type EscopoOs =
  { todas: true } | { todas: false; pessoaId: string | null };

export function escopoDe(usuario: Usuario): EscopoOs {
  return pode(usuario, 'os:consultar_todas')
    ? { todas: true }
    : { todas: false, pessoaId: usuario.pessoaId };
}
