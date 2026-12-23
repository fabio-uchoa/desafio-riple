import { Module } from '@nestjs/common';
import { FechamentoController } from './fechamento.controller.js';
import { FechamentoPolitica } from './fechamento.politica.js';
import { FechamentoService } from './fechamento.service.js';
import { FornecedorController } from './fornecedor.controller.js';
import { FornecedorService } from './fornecedor.service.js';
import { PeriodosController } from './periodos.controller.js';
import { PeriodosService } from './periodos.service.js';

@Module({
  controllers: [FechamentoController, FornecedorController, PeriodosController],
  providers: [
    FechamentoPolitica,
    FechamentoService,
    FornecedorService,
    PeriodosService,
  ],
  exports: [FechamentoPolitica, FechamentoService, FornecedorService],
})
export class FechamentoModule {}
