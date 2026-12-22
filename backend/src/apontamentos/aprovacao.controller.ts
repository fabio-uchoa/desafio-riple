import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import { uuidNaRota } from '../erros/validacao.js';
import { AprovacaoPolitica } from './aprovacao.politica.js';
import { AprovacaoService } from './aprovacao.service.js';
import {
  aprovarSchema,
  recusarSchema,
  type EntradaAprovar,
  type EntradaRecusar,
} from './dto.js';
import { pessoaDaConta } from './pessoa-agindo.js';

// Só o gestor decide, e só sobre a própria unidade e as abaixo dela (RN-28).
@Can(AprovacaoPolitica, 'aprovar')
@Controller('aprovacao')
export class AprovacaoController {
  constructor(
    private readonly aprovacao: AprovacaoService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  @Get('pendentes')
  async pendentes(@CurrentUser() usuario: Usuario) {
    return this.aprovacao.pendentes(await pessoaDaConta(this.ds, usuario));
  }

  @Post('aprovar')
  @HttpCode(200)
  async aprovar(
    @CurrentUser() usuario: Usuario,
    @Body({ schema: aprovarSchema }) corpo: EntradaAprovar,
  ) {
    return this.aprovacao.aprovar(
      await pessoaDaConta(this.ds, usuario),
      corpo.ids,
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
      corpo.motivo,
    );
  }
}
