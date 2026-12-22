import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { uuidNaRota } from '../erros/validacao.js';
import { Agindo, Papeis, type PessoaAgindo } from '../perfis/agindo.js';
import { AprovacaoService } from './aprovacao.service.js';
import {
  aprovarSchema,
  recusarSchema,
  type EntradaAprovar,
  type EntradaRecusar,
} from './dto.js';

// Só o gestor decide, e só sobre a própria unidade e as abaixo dela.
@Controller('aprovacao')
@Papeis('gestor')
export class AprovacaoController {
  constructor(private readonly aprovacao: AprovacaoService) {}

  @Get('pendentes')
  pendentes(@Agindo() agindo: PessoaAgindo) {
    return this.aprovacao.pendentes(agindo);
  }

  @Post('aprovar')
  @HttpCode(200)
  aprovar(
    @Agindo() agindo: PessoaAgindo,
    @Body({ schema: aprovarSchema }) corpo: EntradaAprovar,
  ) {
    return this.aprovacao.aprovar(agindo, corpo.ids);
  }

  @Post(':id/recusar')
  @HttpCode(200)
  recusar(
    @Agindo() agindo: PessoaAgindo,
    @Param('id', uuidNaRota('id')) id: string,
    @Body({ schema: recusarSchema }) corpo: EntradaRecusar,
  ) {
    return this.aprovacao.recusar(agindo, id, corpo.motivo);
  }
}
