import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import { uuidNaRota } from '../erros/validacao.js';
import { painelSchema, type EntradaPainel } from './dto.js';
import { FechamentoPolitica } from './fechamento.politica.js';
import { FornecedorService } from './fornecedor.service.js';

// Só consulta, e só as OS dos contratos do fornecedor ligado à conta.
@Can(FechamentoPolitica, 'acompanhar')
@Controller('fornecedor/periodos')
export class FornecedorController {
  constructor(private readonly fornecedor: FornecedorService) {}

  @Get()
  painel(
    @CurrentUser() usuario: Usuario,
    @Query({ schema: painelSchema }) { periodo }: EntradaPainel,
  ) {
    return this.fornecedor.painel(fornecedorDa(usuario), periodo);
  }

  @Get(':periodoId/ordens/:osId')
  detalhe(
    @CurrentUser() usuario: Usuario,
    @Param('periodoId', uuidNaRota('periodoId')) periodoId: string,
    @Param('osId', uuidNaRota('osId')) osId: string,
  ) {
    return this.fornecedor.detalhe(fornecedorDa(usuario), periodoId, osId);
  }
}

/** A política já exige o fornecedor; sem ele, o mesmo 403. */
export function fornecedorDa({ fornecedorId }: Usuario): string {
  if (fornecedorId === null) throw new ForbiddenException();
  return fornecedorId;
}
