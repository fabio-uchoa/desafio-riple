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
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import {
  pessoaDaConta,
  type PessoaAgindo,
} from '../apontamentos/pessoa-agindo.js';
import { uuidNaRota } from '../erros/validacao.js';
import { FechamentoPolitica } from '../fechamento/fechamento.politica.js';
import { DocumentosService, type Arquivo } from './documentos.service.js';
import {
  assinaturaSchema,
  disponibilizarSchema,
  respostaSchema,
  termoSchema,
  type EntradaAssinatura,
  type EntradaDisponibilizar,
  type EntradaResposta,
  type EntradaTermo,
} from './dto.js';
import { PassosService } from './passos.service.js';

// Os documentos são de quem fecha a OS: mesma permissão e mesmo alcance.
@Can(FechamentoPolitica, 'fechar')
@Controller('fechamento/:periodoId/ordens/:osId')
export class DocumentosController {
  constructor(
    private readonly documentos: DocumentosService,
    private readonly passos: PassosService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  @Get('documentos')
  async daOs(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
  ) {
    const { id } = await this.fechamento(usuario, periodoId, osId);
    return this.documentos.daOs(id);
  }

  @Get('relatorio-de-horas')
  async relatorio(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
  ): Promise<StreamableFile> {
    const { id } = await this.fechamento(usuario, periodoId, osId);
    return emPdf(await this.documentos.relatorio(id));
  }

  @Post('relatorio-de-horas/disponibilizar')
  @HttpCode(204)
  async disponibilizar(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
    @Body({ schema: disponibilizarSchema })
    { fechamentoId }: EntradaDisponibilizar,
  ): Promise<void> {
    const { g, id } = await this.fechamento(usuario, periodoId, osId);
    await this.passos.disponibilizarRelatorio(g, id, fechamentoId);
  }

  // O conteúdo veio de fora: o navegador não deve adivinhar outro tipo.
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

  @Post('rst/responder')
  @HttpCode(204)
  async responderRst(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
    @Body({ schema: respostaSchema }) resposta: EntradaResposta,
  ): Promise<void> {
    const { g, id } = await this.fechamento(usuario, periodoId, osId);
    await this.passos.responderRst(g, id, resposta);
  }

  @Get('termo')
  async termo(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
  ): Promise<StreamableFile> {
    const { id } = await this.fechamento(usuario, periodoId, osId);
    return emPdf(await this.documentos.termoEmPdf(id));
  }

  /** Emite ou corrige. */
  @Put('termo')
  async emitir(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
    @Body({ schema: termoSchema }) entrada: EntradaTermo,
  ) {
    const { g, id } = await this.fechamento(usuario, periodoId, osId);
    return this.passos.emitirTermo(g, id, entrada);
  }

  @Post('termo/assinar')
  @HttpCode(204)
  async assinar(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
    @Body({ schema: assinaturaSchema }) { versao }: EntradaAssinatura,
  ): Promise<void> {
    const { g, id } = await this.fechamento(usuario, periodoId, osId);
    await this.passos.assinarTermo(g, id, versao);
  }

  /** Quem age e o fechamento em vigor da OS. */
  private async fechamento(
    usuario: Usuario,
    periodoId: string,
    osId: string,
  ): Promise<{ g: PessoaAgindo; id: string }> {
    const g = await pessoaDaConta(this.ds, usuario);
    return {
      g,
      id: await this.documentos.fechamentoDoGestor(g, periodoId, osId),
    };
  }
}

export const emPdf = ({ nome, pdf }: Arquivo): StreamableFile =>
  new StreamableFile(pdf, {
    type: 'application/pdf',
    disposition: `attachment; filename="${nome}"`,
  });
