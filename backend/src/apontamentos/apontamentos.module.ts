import { Module } from '@nestjs/common';
import { ApontamentosPolitica } from './apontamentos.politica.js';
import { AprovacaoController } from './aprovacao.controller.js';
import { AprovacaoPolitica } from './aprovacao.politica.js';
import { AprovacaoService } from './aprovacao.service.js';
import { ApontamentosController } from './apontamentos.controller.js';
import { ApontamentosService } from './apontamentos.service.js';

@Module({
  controllers: [ApontamentosController, AprovacaoController],
  providers: [
    ApontamentosPolitica,
    AprovacaoPolitica,
    ApontamentosService,
    AprovacaoService,
  ],
})
export class ApontamentosModule {}
