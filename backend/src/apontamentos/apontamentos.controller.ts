import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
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
  dataSchema,
  entradaApontamentoSchema,
  mesSchema,
  pessoaSchema,
  type EntradaApontamento,
} from './dto.js';
import { lancadorDaConta, type Lancador } from './pessoa-agindo.js';

// O ATE ligado a uma pessoa lança e consulta as próprias horas; o administrador, com `?pessoa=`, as
// de quem ele escolher (DN-47). Quem edita é o gestor, em `/aprovacao/:id` (RN-40).
@Can(ApontamentosPolitica, 'lancar')
@Controller('apontamentos')
export class ApontamentosController {
  constructor(
    private readonly apontamentos: ApontamentosService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  /** As pessoas que o administrador pode escolher. */
  @Can(ApontamentosPolitica, 'lancarPorOutra')
  @Get('pessoas')
  pessoas() {
    return this.apontamentos.pessoas();
  }

  @Get('itens')
  async itens(
    @CurrentUser() usuario: Usuario,
    @Query('pessoa', { schema: pessoaSchema }) pessoa?: string,
  ) {
    const { dono } = await this.lancador(usuario, pessoa);
    return this.apontamentos.itensDisponiveis(dono);
  }

  /** Os horários da pessoa no dia, para a conta do almoço na tela (RN-34). */
  @Get('dia')
  async dia(
    @CurrentUser() usuario: Usuario,
    @Query('data', { schema: dataSchema }) data: string,
    @Query('pessoa', { schema: pessoaSchema }) pessoa?: string,
  ) {
    const { dono } = await this.lancador(usuario, pessoa);
    return this.apontamentos.dia(dono, data);
  }

  @Get()
  async doMes(
    @CurrentUser() usuario: Usuario,
    @Query('mes', { schema: mesSchema }) mes: string,
    @Query('pessoa', { schema: pessoaSchema }) pessoa?: string,
  ) {
    const { dono } = await this.lancador(usuario, pessoa);
    return this.apontamentos.doMes(dono, mes);
  }

  @Post()
  async lancar(
    @CurrentUser() usuario: Usuario,
    @Body({ schema: entradaApontamentoSchema }) entrada: EntradaApontamento,
    @Query('pessoa', { schema: pessoaSchema }) pessoa?: string,
  ) {
    return this.apontamentos.lancar(
      await this.lancador(usuario, pessoa),
      entrada,
    );
  }

  @Delete(':id')
  @HttpCode(204)
  async excluir(
    @CurrentUser() usuario: Usuario,
    @Param('id', uuidNaRota('id')) id: string,
    @Query('pessoa', { schema: pessoaSchema }) pessoa?: string,
  ): Promise<void> {
    await this.apontamentos.excluir(await this.lancador(usuario, pessoa), id);
  }

  private lancador(usuario: Usuario, pessoa?: string): Promise<Lancador> {
    return lancadorDaConta(this.ds, usuario, pessoa);
  }
}
