import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Put,
  StreamableFile,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import { uuidNaRota } from '../erros/validacao.js';
import { FechamentoPolitica } from '../fechamento/fechamento.politica.js';
import { fornecedorDa } from '../fechamento/fornecedor.controller.js';
import { emPdf } from './documentos.controller.js';
import { DocumentosService } from './documentos.service.js';
import { recebimentoSchema, type EntradaRecebimento } from './dto.js';

// Os mesmos arquivos do gestor, só das OS do fornecedor ligado à conta.
@Controller('fornecedor/periodos/:periodoId/ordens/:osId')
export class DocumentosFornecedorController {
  constructor(private readonly documentos: DocumentosService) {}

  @Can(FechamentoPolitica, 'acompanhar')
  @Get('relatorio-de-horas')
  async relatorio(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
  ): Promise<StreamableFile> {
    return emPdf(
      await this.documentos.relatorio(
        await this.fechamento(usuario, periodoId, osId),
      ),
    );
  }

  @Can(FechamentoPolitica, 'acompanhar')
  @Get('termo')
  async termo(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
  ): Promise<StreamableFile> {
    return emPdf(
      await this.documentos.termoEmPdf(
        await this.fechamento(usuario, periodoId, osId),
      ),
    );
  }

  @Can(FechamentoPolitica, 'receber')
  @Put('termo/recebimento')
  @HttpCode(204)
  async receber(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
    @Body({ schema: recebimentoSchema }) { versao }: EntradaRecebimento,
  ): Promise<void> {
    await this.documentos.receber(
      usuario,
      await this.fechamento(usuario, periodoId, osId),
      versao,
    );
  }

  @Can(FechamentoPolitica, 'receber')
  @Delete('termo/recebimento')
  @HttpCode(204)
  async desfazer(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
  ): Promise<void> {
    await this.documentos.desfazerRecebimento(
      await this.fechamento(usuario, periodoId, osId),
    );
  }

  private fechamento(
    usuario: Usuario,
    periodoId: string,
    osId: string,
  ): Promise<string> {
    return this.documentos.fechamentoDoFornecedor(
      fornecedorDa(usuario),
      periodoId,
      osId,
    );
  }
}
