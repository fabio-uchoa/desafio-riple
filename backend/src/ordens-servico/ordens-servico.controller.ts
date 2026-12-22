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
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import {
  alocarPessoaSchema,
  entradaOsSchema,
  mudarSituacaoSchema,
  type AlocarPessoa,
  type EntradaOs,
  type MudarSituacao,
} from './dto.js';
import { uuidNaRota } from '../erros/validacao.js';
import { OrdensServicoPolitica } from './ordens-servico.politica.js';
import { OrdensServicoService } from './ordens-servico.service.js';

@Controller('ordens-servico')
export class OrdensServicoController {
  constructor(private readonly ordens: OrdensServicoService) {}

  @Can(OrdensServicoPolitica, 'consultar')
  @Get()
  listar() {
    return this.ordens.listar();
  }

  @Can(OrdensServicoPolitica, 'gerenciar')
  @Post()
  criar(@Body({ schema: entradaOsSchema }) entrada: EntradaOs) {
    return this.ordens.criar(entrada);
  }

  @Can(OrdensServicoPolitica, 'gerenciar')
  @Put(':id')
  editar(
    @Param('id', uuidNaRota('id')) id: string,
    @Body({ schema: entradaOsSchema }) entrada: EntradaOs,
  ) {
    return this.ordens.editar(id, entrada);
  }

  @Can(OrdensServicoPolitica, 'gerenciar')
  @Patch(':id/situacao')
  mudarSituacao(
    @Param('id', uuidNaRota('id')) id: string,
    @Body({ schema: mudarSituacaoSchema }) corpo: MudarSituacao,
  ) {
    return this.ordens.mudarSituacao(id, corpo.situacao);
  }

  @Can(OrdensServicoPolitica, 'gerenciar')
  @Get(':id/pessoas-elegiveis')
  pessoasElegiveis(@Param('id', uuidNaRota('id')) id: string) {
    return this.ordens.pessoasElegiveis(id);
  }

  @Can(OrdensServicoPolitica, 'consultarAlocada')
  @Get(':id/alocada')
  detalharAlocada(
    @Param('id', uuidNaRota('id')) id: string,
    @CurrentUser() usuario: Usuario,
  ) {
    return this.ordens.detalharAlocada(id, usuario.pessoaId);
  }

  // Depois das rotas GET com subcaminho, para ':id' não escondê-las.
  @Can(OrdensServicoPolitica, 'consultar')
  @Get(':id')
  detalhar(@Param('id', uuidNaRota('id')) id: string) {
    return this.ordens.detalhar(id);
  }

  @Can(OrdensServicoPolitica, 'gerenciar')
  @Post(':id/itens/:itemOsId/alocacoes')
  alocar(
    @Param('id', uuidNaRota('id')) id: string,
    @Param('itemOsId', uuidNaRota('itemOsId')) itemOsId: string,
    @Body({ schema: alocarPessoaSchema }) corpo: AlocarPessoa,
  ) {
    return this.ordens.alocar(id, itemOsId, corpo.pessoaId);
  }

  @Can(OrdensServicoPolitica, 'gerenciar')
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
