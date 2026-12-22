import { Module } from '@nestjs/common';
import { AprovacaoController } from './aprovacao.controller.js';
import { AprovacaoService } from './aprovacao.service.js';
import { ApontamentosController } from './apontamentos.controller.js';
import { ApontamentosService } from './apontamentos.service.js';

@Module({
  controllers: [ApontamentosController, AprovacaoController],
  providers: [ApontamentosService, AprovacaoService],
})
export class ApontamentosModule {}
