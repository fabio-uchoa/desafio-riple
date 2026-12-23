import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import { pessoaDaConta } from '../apontamentos/pessoa-agindo.js';
import { uuidNaRota } from '../erros/validacao.js';
import {
  datasDoPeriodoSchema,
  reabrirSchema,
  type DatasDoPeriodo,
  type EntradaReabrir,
} from './dto.js';
import { FechamentoPolitica } from './fechamento.politica.js';
import { PeriodosService } from './periodos.service.js';

// A tela Períodos é só do administrador (DN-46).
@Can(FechamentoPolitica, 'administrar')
@Controller('periodos')
export class PeriodosController {
  constructor(
    private readonly periodos: PeriodosService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  @Get()
  listar() {
    return this.periodos.listar();
  }

  @Post()
  criar(@Body({ schema: datasDoPeriodoSchema }) datas: DatasDoPeriodo) {
    return this.periodos.criar(datas);
  }

  @Put(':id')
  editar(
    @Param('id', uuidNaRota('id')) id: string,
    @Body({ schema: datasDoPeriodoSchema }) datas: DatasDoPeriodo,
  ) {
    return this.periodos.editar(id, datas);
  }

  @Delete(':id')
  @HttpCode(204)
  excluir(@Param('id', uuidNaRota('id')) id: string): Promise<void> {
    return this.periodos.excluir(id);
  }

  @Post(':id/fechar')
  @HttpCode(200)
  async fechar(
    @CurrentUser() usuario: Usuario,
    @Param('id', uuidNaRota('id')) id: string,
  ) {
    return this.periodos.fechar(await pessoaDaConta(this.ds, usuario), id);
  }

  @Post(':id/reabrir')
  @HttpCode(200)
  async reabrir(
    @CurrentUser() usuario: Usuario,
    @Param('id', uuidNaRota('id')) id: string,
    @Body({ schema: reabrirSchema }) entrada: EntradaReabrir,
  ) {
    return this.periodos.reabrir(
      await pessoaDaConta(this.ds, usuario),
      id,
      entrada,
    );
  }
}
