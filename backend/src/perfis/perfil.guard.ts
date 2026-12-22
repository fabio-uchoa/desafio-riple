import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DataSource } from 'typeorm';
import {
  CABECALHO_PESSOA,
  PAPEIS_CHAVE,
  PESSOA_NA_REQUISICAO,
  type Papel,
  type PessoaAgindo,
} from './agindo.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Guard global: só age nas rotas que declaram `@Papeis`. */
@Injectable()
export class PerfilGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly ds: DataSource,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const papeis = this.reflector.getAllAndOverride<Papel[] | undefined>(
      PAPEIS_CHAVE,
      [contexto.getHandler(), contexto.getClass()],
    );
    if (!papeis) return true;

    const requisicao = contexto.switchToHttp().getRequest();
    const cabecalho = requisicao.headers?.[CABECALHO_PESSOA];
    if (typeof cabecalho !== 'string' || !UUID.test(cabecalho)) {
      throw new UnauthorizedException({
        codigo: 'PERFIL_NAO_INFORMADO',
        mensagem: 'Escolha com quem agir no seletor "Agindo como".',
      });
    }

    const linhas: {
      id: string;
      nome: string;
      papel: Papel;
      unidade_id: string;
    }[] = await this.ds.query(
      `SELECT id, nome, papel, unidade_id FROM pessoas WHERE id = $1`,
      [cabecalho],
    );
    if (linhas.length === 0) {
      throw new UnauthorizedException({
        codigo: 'PERFIL_INEXISTENTE',
        mensagem:
          'A pessoa escolhida não existe mais. Escolha outra no seletor "Agindo como".',
      });
    }

    const pessoa: PessoaAgindo = {
      id: linhas[0].id,
      nome: linhas[0].nome,
      papel: linhas[0].papel,
      unidadeId: linhas[0].unidade_id,
    };
    if (!papeis.includes(pessoa.papel)) {
      throw new ForbiddenException({
        codigo: 'PERFIL_SEM_PERMISSAO',
        mensagem: 'Seu perfil não tem permissão para esta ação.',
      });
    }
    requisicao[PESSOA_NA_REQUISICAO] = pessoa;
    return true;
  }
}
