import { Module } from '@nestjs/common';
import { FechamentoModule } from '../fechamento/fechamento.module.js';
import { DocumentosFornecedorController } from './documentos-fornecedor.controller.js';
import { DocumentosController } from './documentos.controller.js';
import { DocumentosService } from './documentos.service.js';
import { PassosService } from './passos.service.js';
import { GeradorDePdf } from './pdf.js';

@Module({
  imports: [FechamentoModule],
  controllers: [DocumentosController, DocumentosFornecedorController],
  providers: [DocumentosService, PassosService, GeradorDePdf],
})
export class DocumentosModule {}
