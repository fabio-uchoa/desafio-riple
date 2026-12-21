import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import {
  entradaOsSchema,
  mudarSituacaoSchema,
  type EntradaOs,
  type MudarSituacao,
} from './dto.js';
import { OrdensServicoService } from './ordens-servico.service.js';

@Controller('ordens-servico')
export class OrdensServicoController {
  constructor(private readonly ordens: OrdensServicoService) {}

  @Post()
  criar(@Body({ schema: entradaOsSchema }) entrada: EntradaOs) {
    return this.ordens.criar(entrada);
  }

  @Put(':id')
  editar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: entradaOsSchema }) entrada: EntradaOs,
  ) {
    return this.ordens.editar(id, entrada);
  }

  @Patch(':id/situacao')
  mudarSituacao(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: mudarSituacaoSchema }) corpo: MudarSituacao,
  ) {
    return this.ordens.mudarSituacao(id, corpo.situacao);
  }
}
