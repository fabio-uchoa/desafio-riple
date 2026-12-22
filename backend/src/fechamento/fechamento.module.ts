import { Module } from '@nestjs/common';
import { FechamentoController } from './fechamento.controller.js';
import { FechamentoPolitica } from './fechamento.politica.js';
import { FechamentoService } from './fechamento.service.js';

@Module({
  controllers: [FechamentoController],
  providers: [FechamentoPolitica, FechamentoService],
})
export class FechamentoModule {}
