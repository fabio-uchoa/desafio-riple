import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  PasswordHasher,
  Public,
  SignInService,
} from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import { permissoesDe, type Perfil, type Permissao } from './permissoes.js';
import {
  UsuariosRepositorio,
  type UnidadeDaConta,
  type Usuario,
} from './usuarios.repositorio.js';

const entradaSchema = z.object({
  // O PostgreSQL não aceita o caractere nulo em texto.
  email: z
    .string()
    .trim()
    .min(1)
    .max(320)
    .refine((email) => !email.includes('\0')),
  senha: z.string().min(1).max(1000),
});
type Entrada = z.infer<typeof entradaSchema>;

export interface Conta {
  id: string;
  nome: string;
  email: string;
  perfis: Perfil[];
  permissoes: Permissao[];
  /** Unidade da pessoa ligada à conta; a tela de Aprovação mostra no subtítulo. */
  unidade: UnidadeDaConta | null;
}

function paraConta(
  { id, nome, email, perfis }: Usuario,
  unidade: UnidadeDaConta | null,
): Conta {
  return { id, nome, email, perfis, permissoes: permissoesDe(perfis), unidade };
}

@Controller('auth')
export class AcessoController {
  constructor(
    private readonly usuarios: UsuariosRepositorio,
    private readonly senhas: PasswordHasher,
    private readonly sessoes: SignInService,
  ) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('entrar')
  @HttpCode(200)
  async entrar(
    @Body({ schema: entradaSchema }) corpo: Entrada,
  ): Promise<Conta> {
    const achado = await this.usuarios.comSenhaPorEmail(corpo.email);
    // Confere mesmo sem conta: o tempo de resposta não revela quais e-mails existem.
    const confere = await this.senhas.verify(corpo.senha, achado?.senhaHash);
    if (!confere || !achado) {
      throw new UnauthorizedException({
        codigo: 'ACESSO_CREDENCIAIS_INVALIDAS',
        mensagem: 'E-mail ou senha incorretos.',
      });
    }
    if (!achado.usuario.ativo) {
      throw new ForbiddenException({
        codigo: 'ACESSO_CONTA_INATIVA',
        mensagem:
          'Esta conta está inativa. Procure o administrador do sistema.',
      });
    }
    await this.sessoes.signIn(achado.usuario.id, { method: 'password' });
    return paraConta(
      achado.usuario,
      await this.usuarios.unidadeDe(achado.usuario),
    );
  }

  // Aberta: sair com a sessão já vencida também tem de dar certo.
  @Public()
  @Post('sair')
  @HttpCode(204)
  async sair(): Promise<void> {
    await this.sessoes.signOut();
  }

  @Can.Anyone()
  @Get('eu')
  async eu(@CurrentUser() usuario: Usuario): Promise<Conta> {
    return paraConta(usuario, await this.usuarios.unidadeDe(usuario));
  }
}
