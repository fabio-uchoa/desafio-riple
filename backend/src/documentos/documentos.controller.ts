import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  StreamableFile,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import { pessoaDaConta } from '../apontamentos/pessoa-agindo.js';
import { uuidNaRota } from '../erros/validacao.js';
import { FechamentoPolitica } from '../fechamento/fechamento.politica.js';
import { DocumentosService, type Arquivo } from './documentos.service.js';
import { termoSchema, type EntradaTermo } from './dto.js';

// Os documentos são de quem fecha a OS: mesma permissão e mesmo alcance.
@Can(FechamentoPolitica, 'fechar')
@Controller('fechamento/:periodoId/ordens/:osId')
export class DocumentosController {
  constructor(
    private readonly documentos: DocumentosService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  @Get('documentos')
  async daOs(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
  ) {
    return this.documentos.daOs(
      await this.fechamento(usuario, periodoId, osId),
    );
  }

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

  /** Emite ou corrige. */
  @Put('termo')
  async emitir(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
    @Body({ schema: termoSchema }) entrada: EntradaTermo,
  ) {
    return this.documentos.emitir(
      await pessoaDaConta(this.ds, usuario),
      periodoId,
      osId,
      entrada,
    );
  }

  private async fechamento(
    usuario: Usuario,
    periodoId: string,
    osId: string,
  ): Promise<string> {
    return this.documentos.fechamentoDoGestor(
      await pessoaDaConta(this.ds, usuario),
      periodoId,
      osId,
    );
  }
}

export const emPdf = ({ nome, pdf }: Arquivo): StreamableFile =>
  new StreamableFile(pdf, {
    type: 'application/pdf',
    disposition: `attachment; filename="${nome}"`,
  });
