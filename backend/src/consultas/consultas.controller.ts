import { Controller, Get } from '@nestjs/common';
import { ConsultasService } from './consultas.service.js';

@Controller()
export class ConsultasController {
  constructor(private readonly consultas: ConsultasService) {}

  @Get('contratos')
  contratos() {
    return this.consultas.contratos();
  }

  @Get('projetos')
  projetos() {
    return this.consultas.projetos();
  }

  @Get('unidades')
  unidades() {
    return this.consultas.unidades();
  }

  @Get('pessoas')
  pessoas() {
    return this.consultas.pessoas();
  }
}
