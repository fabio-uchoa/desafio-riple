import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { PerfilGuard } from './perfil.guard.js';
import { PessoasController } from './pessoas.controller.js';

@Module({
  controllers: [PessoasController],
  providers: [{ provide: APP_GUARD, useClass: PerfilGuard }],
})
export class PerfisModule {}
