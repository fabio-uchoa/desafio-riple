import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import { UsuariosRepositorio, type Usuario } from './usuarios.repositorio.js';

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: Usuario;
  }
}

/** Lê a conta a cada chamada: perfil trocado ou conta desativada vale na hora. */
@Injectable()
export class SessaoProvedor extends SessionCookieProvider<Usuario> {
  constructor(
    private readonly usuarios: UsuariosRepositorio,
    registro: AuthenticationRegistry,
  ) {
    super();
    registro.registerProvider(this);
  }

  protected validate(sessao: SessionRecord): Promise<Usuario | null> {
    return this.usuarios.ativoPorId(sessao.userId);
  }
}
