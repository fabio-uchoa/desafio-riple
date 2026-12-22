import { Module } from '@nestjs/common';
import { OrdensServicoController } from './ordens-servico.controller.js';
import { OrdensServicoService } from './ordens-servico.service.js';

@Module({
  controllers: [OrdensServicoController],
  providers: [OrdensServicoService],
})
export class OrdensServicoModule {}
