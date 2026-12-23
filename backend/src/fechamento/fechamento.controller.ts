import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import { pessoaDaConta } from '../apontamentos/pessoa-agindo.js';
import { uuidNaRota } from '../erros/validacao.js';
import {
  fecharSchema,
  filtrosPainelSchema,
  painelSchema,
  reabrirSchema,
  type EntradaPainel,
  type EntradaReabrir,
  type FiltrosPainel,
  type TotaisVistos,
} from './dto.js';
import { FechamentoPolitica } from './fechamento.politica.js';
import { FechamentoService } from './fechamento.service.js';

// O gestor, sobre as OS da própria unidade e das abaixo dela, e o administrador, sobre todas (RN-43).
@Can(FechamentoPolitica, 'fechar')
@Controller('fechamento')
export class FechamentoController {
  constructor(
    private readonly fechamento: FechamentoService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  @Get()
  async painel(
    @CurrentUser() usuario: Usuario,
    @Query({ schema: painelSchema }) { periodo, ...filtros }: EntradaPainel,
  ) {
    return this.fechamento.painel(
      await pessoaDaConta(this.ds, usuario),
      periodo,
      filtros,
    );
  }

  @Get(':periodoId/csv')
  async exportar(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Query({ schema: filtrosPainelSchema }) filtros: FiltrosPainel,
  ): Promise<StreamableFile> {
    const { nome, csv } = await this.fechamento.exportar(
      await pessoaDaConta(this.ds, usuario),
      periodoId,
      filtros,
    );
    return new StreamableFile(Buffer.from(csv, 'utf8'), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="${nome}"`,
    });
  }

  @Get(':periodoId/ordens/:osId')
  async detalhe(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
  ) {
    return this.fechamento.detalhe(
      await pessoaDaConta(this.ds, usuario),
      periodoId,
      osId,
    );
  }

  @Post(':periodoId/ordens/:osId')
  async fechar(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
    @Body({ schema: fecharSchema }) visto: TotaisVistos,
  ) {
    return this.fechamento.fechar(
      await pessoaDaConta(this.ds, usuario),
      periodoId,
      osId,
      visto,
    );
  }

  // Só o administrador (DN-39).
  @Can(FechamentoPolitica, 'administrar')
  @Post(':periodoId/ordens/:osId/reabrir')
  @HttpCode(200)
  async reabrir(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
    @Body({ schema: reabrirSchema }) entrada: EntradaReabrir,
  ) {
    return this.fechamento.reabrir(
      await pessoaDaConta(this.ds, usuario),
      periodoId,
      osId,
      entrada,
    );
  }
}
