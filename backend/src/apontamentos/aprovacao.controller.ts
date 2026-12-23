import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import { uuidNaRota } from '../erros/validacao.js';
import { ApontamentosService } from './apontamentos.service.js';
import { AprovacaoPolitica } from './aprovacao.politica.js';
import { AprovacaoService } from './aprovacao.service.js';
import {
  aprovarSchema,
  dataSchema,
  edicaoGestorSchema,
  filtrosFilaSchema,
  recusarSchema,
  type EdicaoGestor,
  type EntradaAprovar,
  type EntradaRecusar,
  type FiltrosFila,
} from './dto.js';
import { pessoaDaConta } from './pessoa-agindo.js';

// Decidem e editam o gestor, só sobre a própria unidade e as abaixo dela (RN-28), e o administrador,
// sobre todas.
@Can(AprovacaoPolitica, 'aprovar')
@Controller('aprovacao')
export class AprovacaoController {
  constructor(
    private readonly aprovacao: AprovacaoService,
    private readonly apontamentos: ApontamentosService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  @Get()
  async fila(
    @CurrentUser() usuario: Usuario,
    @Query({ schema: filtrosFilaSchema }) filtros: FiltrosFila,
  ) {
    return this.aprovacao.fila(await pessoaDaConta(this.ds, usuario), filtros);
  }

  @Post('aprovar')
  @HttpCode(200)
  async aprovar(
    @CurrentUser() usuario: Usuario,
    @Body({ schema: aprovarSchema }) corpo: EntradaAprovar,
  ) {
    return this.aprovacao.aprovar(
      await pessoaDaConta(this.ds, usuario),
      corpo.lancamentos,
    );
  }

  @Post(':id/recusar')
  @HttpCode(200)
  async recusar(
    @CurrentUser() usuario: Usuario,
    @Param('id', uuidNaRota('id')) id: string,
    @Body({ schema: recusarSchema }) corpo: EntradaRecusar,
  ) {
    return this.aprovacao.recusar(
      await pessoaDaConta(this.ds, usuario),
      id,
      corpo,
    );
  }

  /** Itens para onde o gestor pode levar o lançamento. */
  @Get(':id/itens')
  async itens(
    @CurrentUser() usuario: Usuario,
    @Param('id', uuidNaRota('id')) id: string,
  ) {
    return this.apontamentos.itensParaEditar(
      await pessoaDaConta(this.ds, usuario),
      id,
    );
  }

  /** Os outros horários da pessoa no dia, para a conta do almoço na edição (RN-34). */
  @Get(':id/dia')
  async dia(
    @CurrentUser() usuario: Usuario,
    @Param('id', uuidNaRota('id')) id: string,
    @Query('data', { schema: dataSchema }) data: string,
  ) {
    return this.apontamentos.diaParaEditar(
      await pessoaDaConta(this.ds, usuario),
      id,
      data,
    );
  }

  @Put(':id')
  async editar(
    @CurrentUser() usuario: Usuario,
    @Param('id', uuidNaRota('id')) id: string,
    @Body({ schema: edicaoGestorSchema }) corpo: EdicaoGestor,
  ) {
    return this.apontamentos.editar(
      await pessoaDaConta(this.ds, usuario),
      id,
      corpo,
    );
  }
}
