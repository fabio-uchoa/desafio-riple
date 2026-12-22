import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { ThrottlerModule } from '@nestjs/throttler';
import { AcessoController } from './acesso.controller.js';
import { LIMITES_DA_ENTRADA } from './limite-de-tentativas.js';
import { SessaoProvedor } from './sessao.provedor.js';
import { SessoesRepositorio } from './sessoes.repositorio.js';
import { UsuariosRepositorio } from './usuarios.repositorio.js';

/** Toda rota exige login (AuthenticationModule) e declara permissão (AuthorizationModule). */
@Module({
  imports: [
    AuthenticationModule.forRoot({
      session: { absoluteTtl: '7d', idleTtl: '8h' },
    }),
    // Depois da autenticação: a permissão lê o usuário que ela identificou.
    AuthorizationModule.forRoot(),
    ThrottlerModule.forRoot(LIMITES_DA_ENTRADA),
  ],
  controllers: [AcessoController],
  providers: [UsuariosRepositorio, SessoesRepositorio, SessaoProvedor],
})
export class AcessoModule {}
