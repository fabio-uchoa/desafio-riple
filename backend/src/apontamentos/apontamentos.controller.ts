import {
  Body,
  Controller,
  Delete,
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
import { ApontamentosPolitica } from './apontamentos.politica.js';
import { ApontamentosService } from './apontamentos.service.js';
import {
  entradaApontamentoSchema,
  mesSchema,
  type EntradaApontamento,
} from './dto.js';
import { pessoaDaConta } from './pessoa-agindo.js';

// Só o ATE ligado a uma pessoa lança e consulta as próprias horas.
@Can(ApontamentosPolitica, 'lancar')
@Controller('apontamentos')
export class ApontamentosController {
  constructor(
    private readonly apontamentos: ApontamentosService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  @Get('itens')
  async itens(@CurrentUser() usuario: Usuario) {
    return this.apontamentos.itensDisponiveis(
      await pessoaDaConta(this.ds, usuario),
    );
  }

  @Get()
  async doMes(
    @CurrentUser() usuario: Usuario,
    @Query('mes', { schema: mesSchema }) mes: string,
  ) {
    return this.apontamentos.doMes(await pessoaDaConta(this.ds, usuario), mes);
  }

  @Post()
  async lancar(
    @CurrentUser() usuario: Usuario,
    @Body({ schema: entradaApontamentoSchema }) entrada: EntradaApontamento,
  ) {
    return this.apontamentos.lancar(
      await pessoaDaConta(this.ds, usuario),
      entrada,
    );
  }

  @Put(':id')
  async editar(
    @CurrentUser() usuario: Usuario,
    @Param('id', uuidNaRota('id')) id: string,
    @Body({ schema: entradaApontamentoSchema }) entrada: EntradaApontamento,
  ) {
    return this.apontamentos.editar(
      await pessoaDaConta(this.ds, usuario),
      id,
      entrada,
    );
  }

  @Delete(':id')
  @HttpCode(204)
  async excluir(
    @CurrentUser() usuario: Usuario,
    @Param('id', uuidNaRota('id')) id: string,
  ): Promise<void> {
    await this.apontamentos.excluir(await pessoaDaConta(this.ds, usuario), id);
  }
}
