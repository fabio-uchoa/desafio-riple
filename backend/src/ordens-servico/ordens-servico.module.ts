import { Module } from '@nestjs/common';
import { OrdensServicoController } from './ordens-servico.controller.js';
import { OrdensServicoPolitica } from './ordens-servico.politica.js';
import { OrdensServicoService } from './ordens-servico.service.js';

@Module({
  controllers: [OrdensServicoController],
  providers: [OrdensServicoPolitica, OrdensServicoService],
})
export class OrdensServicoModule {}
