import { Module } from '@nestjs/common';
import { FechamentoController } from './fechamento.controller.js';
import { FechamentoPolitica } from './fechamento.politica.js';
import { FechamentoService } from './fechamento.service.js';
import { FornecedorController } from './fornecedor.controller.js';
import { FornecedorService } from './fornecedor.service.js';

@Module({
  controllers: [FechamentoController, FornecedorController],
  providers: [FechamentoPolitica, FechamentoService, FornecedorService],
  exports: [FechamentoPolitica, FechamentoService, FornecedorService],
})
export class FechamentoModule {}
