import { Body, Controller, Post } from '@nestjs/common';
import { entradaOsSchema, type EntradaOs } from './dto.js';
import { OrdensServicoService } from './ordens-servico.service.js';

@Controller('ordens-servico')
export class OrdensServicoController {
  constructor(private readonly ordens: OrdensServicoService) {}

  @Post()
  criar(@Body({ schema: entradaOsSchema }) entrada: EntradaOs) {
    return this.ordens.criar(entrada);
  }
}
