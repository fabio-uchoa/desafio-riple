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
import {
  painelDoFornecedorSchema,
  type EntradaPainelDoFornecedor,
} from './dto.js';
import { FechamentoPolitica, alcancaTodos } from './fechamento.politica.js';
import { FornecedorService } from './fornecedor.service.js';

// Só consulta: as OS dos contratos do fornecedor ligado à conta ou, para o administrador, de todos.
@Can(FechamentoPolitica, 'acompanhar')
@Controller('fornecedor/periodos')
export class FornecedorController {
  constructor(private readonly fornecedor: FornecedorService) {}

  @Get()
  painel(
    @CurrentUser() usuario: Usuario,
    @Query({ schema: painelDoFornecedorSchema })
    { periodo, fornecedor }: EntradaPainelDoFornecedor,
  ) {
    return this.fornecedor.painel(fornecedorDa(usuario), periodo, fornecedor);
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

/**
 * O fornecedor da conta; nulo para o administrador, que alcança todos. A política já exige um dos
 * dois; sem nenhum, o mesmo 403.
 */
export function fornecedorDa(usuario: Usuario): string | null {
  if (alcancaTodos(usuario)) return null;
  const { fornecedorId } = usuario;
  if (fornecedorId === null) throw new ForbiddenException();
  return fornecedorId;
}
