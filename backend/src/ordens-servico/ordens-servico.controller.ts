import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import {
  alocarPessoaSchema,
  entradaOsSchema,
  mudarSituacaoSchema,
  type AlocarPessoa,
  type EntradaOs,
  type MudarSituacao,
} from './dto.js';
import { uuidNaRota } from '../erros/validacao.js';
import { OrdensServicoService } from './ordens-servico.service.js';

@Controller('ordens-servico')
export class OrdensServicoController {
  constructor(private readonly ordens: OrdensServicoService) {}

  @Get()
  listar() {
    return this.ordens.listar();
  }

  @Post()
  criar(@Body({ schema: entradaOsSchema }) entrada: EntradaOs) {
    return this.ordens.criar(entrada);
  }

  @Put(':id')
  editar(
    @Param('id', uuidNaRota('id')) id: string,
    @Body({ schema: entradaOsSchema }) entrada: EntradaOs,
  ) {
    return this.ordens.editar(id, entrada);
  }

  @Patch(':id/situacao')
  mudarSituacao(
    @Param('id', uuidNaRota('id')) id: string,
    @Body({ schema: mudarSituacaoSchema }) corpo: MudarSituacao,
  ) {
    return this.ordens.mudarSituacao(id, corpo.situacao);
  }

  @Get(':id/pessoas-elegiveis')
  pessoasElegiveis(@Param('id', uuidNaRota('id')) id: string) {
    return this.ordens.pessoasElegiveis(id);
  }

  // Depois das rotas GET com subcaminho, para ':id' não escondê-las.
  @Get(':id')
  detalhar(@Param('id', uuidNaRota('id')) id: string) {
    return this.ordens.detalhar(id);
  }

  @Post(':id/itens/:itemOsId/alocacoes')
  alocar(
    @Param('id', uuidNaRota('id')) id: string,
    @Param('itemOsId', uuidNaRota('itemOsId')) itemOsId: string,
    @Body({ schema: alocarPessoaSchema }) corpo: AlocarPessoa,
  ) {
    return this.ordens.alocar(id, itemOsId, corpo.pessoaId);
  }

  @Delete(':id/itens/:itemOsId/alocacoes/:pessoaId')
  @HttpCode(204)
  desalocar(
    @Param('id', uuidNaRota('id')) id: string,
    @Param('itemOsId', uuidNaRota('itemOsId')) itemOsId: string,
    @Param('pessoaId', uuidNaRota('pessoaId')) pessoaId: string,
  ) {
    return this.ordens.desalocar(id, itemOsId, pessoaId);
  }
}
