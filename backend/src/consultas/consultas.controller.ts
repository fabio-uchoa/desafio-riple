import { Controller, Get } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { OrdensServicoPolitica } from '../ordens-servico/ordens-servico.politica.js';
import { ConsultasService } from './consultas.service.js';

// Alimentam o formulário da OS: só quem gerencia OS consulta.
@Can(OrdensServicoPolitica, 'gerenciar')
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
