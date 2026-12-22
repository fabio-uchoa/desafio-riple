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
import { uuidNaRota } from '../erros/validacao.js';
import { Agindo, Papeis, type PessoaAgindo } from '../perfis/agindo.js';
import { ApontamentosService } from './apontamentos.service.js';
import {
  entradaApontamentoSchema,
  mesSchema,
  type EntradaApontamento,
} from './dto.js';

// Só a pessoa alocada lança e consulta as próprias horas.
@Controller('apontamentos')
@Papeis('alocada')
export class ApontamentosController {
  constructor(private readonly apontamentos: ApontamentosService) {}

  @Get('itens')
  itens(@Agindo() agindo: PessoaAgindo) {
    return this.apontamentos.itensDisponiveis(agindo);
  }

  @Get()
  doMes(
    @Agindo() agindo: PessoaAgindo,
    @Query('mes', { schema: mesSchema }) mes: string,
  ) {
    return this.apontamentos.doMes(agindo, mes);
  }

  @Post()
  lancar(
    @Agindo() agindo: PessoaAgindo,
    @Body({ schema: entradaApontamentoSchema }) entrada: EntradaApontamento,
  ) {
    return this.apontamentos.lancar(agindo, entrada);
  }

  @Put(':id')
  editar(
    @Agindo() agindo: PessoaAgindo,
    @Param('id', uuidNaRota('id')) id: string,
    @Body({ schema: entradaApontamentoSchema }) entrada: EntradaApontamento,
  ) {
    return this.apontamentos.editar(agindo, id, entrada);
  }

  @Delete(':id')
  @HttpCode(204)
  async excluir(
    @Agindo() agindo: PessoaAgindo,
    @Param('id', uuidNaRota('id')) id: string,
  ): Promise<void> {
    await this.apontamentos.excluir(agindo, id);
  }
}
