import { Module } from '@nestjs/common';
import { ApontamentosController } from './apontamentos.controller.js';
import { ApontamentosService } from './apontamentos.service.js';

@Module({
  controllers: [ApontamentosController],
  providers: [ApontamentosService],
})
export class ApontamentosModule {}
