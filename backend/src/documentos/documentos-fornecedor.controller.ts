import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Put,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import { uuidNaRota } from '../erros/validacao.js';
import { FechamentoPolitica } from '../fechamento/fechamento.politica.js';
import { fornecedorDa } from '../fechamento/fornecedor.controller.js';
import { emPdf } from './documentos.controller.js';
import {
  DocumentosService,
  type FechamentoDoFornecedor,
} from './documentos.service.js';
import {
  envioDoRstSchema,
  respostaSchema,
  type EntradaEnvioDoRst,
  type EntradaResposta,
} from './dto.js';
import { PassosService } from './passos.service.js';
import { TAMANHO_DO_RST, type ArquivoRecebido } from './rst.js';

// A parte do fornecedor no caminho dos documentos, nas OS do fornecedor ligado à conta. O
// administrador responde por qualquer um, e o nome dele fica na resposta (DN-47).
@Controller('fornecedor/periodos/:periodoId/ordens/:osId')
export class DocumentosFornecedorController {
  constructor(
    private readonly documentos: DocumentosService,
    private readonly passos: PassosService,
  ) {}

  @Can(FechamentoPolitica, 'acompanhar')
  @Get('relatorio-de-horas')
  async relatorio(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
  ): Promise<StreamableFile> {
    const f = await this.fechamento(usuario, periodoId, osId);
    return emPdf(await this.documentos.relatorioDoFornecedor(f));
  }

  @Can(FechamentoPolitica, 'responder')
  @Post('relatorio-de-horas/responder')
  @HttpCode(204)
  async responderRelatorio(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
    @Body({ schema: respostaSchema }) resposta: EntradaResposta,
  ): Promise<void> {
    const { id } = await this.fechamento(usuario, periodoId, osId);
    await this.passos.responderRelatorio(usuario, id, resposta);
  }

  @Can(FechamentoPolitica, 'acompanhar')
  @Get('rst')
  @Header('X-Content-Type-Options', 'nosniff')
  async rst(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
  ): Promise<StreamableFile> {
    const { id } = await this.fechamento(usuario, periodoId, osId);
    return emPdf(await this.documentos.rst(id));
  }

  /** Envia ou troca o arquivo, no campo `arquivo` de um formulário que traz também o `rstId`. */
  @Can(FechamentoPolitica, 'responder')
  @Put('rst')
  @HttpCode(204)
  @UseInterceptors(
    FileInterceptor('arquivo', {
      limits: {
        fileSize: TAMANHO_DO_RST,
        files: 1,
        // Só o `rstId`. Sem isto, os campos de texto entram na memória sem limite.
        fields: 1,
        fieldSize: 100,
      },
      // O navegador manda o nome do arquivo em UTF-8.
      defParamCharset: 'utf8',
    }),
  )
  async enviarRst(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
    @Body({ schema: envioDoRstSchema }) { rstId }: EntradaEnvioDoRst,
    @UploadedFile() arquivo: ArquivoRecebido | undefined,
  ): Promise<void> {
    const { id } = await this.fechamento(usuario, periodoId, osId);
    await this.passos.enviarRst(usuario, id, rstId, arquivo);
  }

  @Can(FechamentoPolitica, 'acompanhar')
  @Get('termo')
  async termo(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
  ): Promise<StreamableFile> {
    const f = await this.fechamento(usuario, periodoId, osId);
    return emPdf(await this.documentos.termoDoFornecedor(f));
  }

  private fechamento(
    usuario: Usuario,
    periodoId: string,
    osId: string,
  ): Promise<FechamentoDoFornecedor> {
    return this.documentos.fechamentoDoFornecedor(
      fornecedorDa(usuario),
      periodoId,
      osId,
    );
  }
}
