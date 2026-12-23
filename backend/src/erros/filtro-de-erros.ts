import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { bancoForaDoAr } from '../database/espera-do-banco.js';
import { ENTRADA_INVALIDA } from './validacao.js';

export interface CorpoDeErro {
  codigo: string;
  mensagem: string;
}

const MENSAGENS_HTTP: Partial<Record<number, string>> = {
  401: 'Não autenticado.',
  403: 'Acesso negado.',
  405: 'Método não permitido.',
  406: 'Formato de resposta não aceito.',
  408: 'Tempo da requisição esgotado.',
  409: 'Conflito com o estado atual do recurso.',
  413: 'O corpo da requisição é grande demais.',
  415: 'Tipo de conteúdo não suportado.',
  422: 'Não foi possível processar a requisição.',
  429: 'Requisições demais. Tente de novo mais tarde.',
};

function jaNoFormato(r: unknown): r is CorpoDeErro {
  const c = r as Partial<CorpoDeErro> | null;
  return typeof c?.codigo === 'string' && typeof c?.mensagem === 'string';
}

/** Mensagem que a própria aplicação passou (string), sem as padrão do Nest em inglês. */
function mensagemDoServico(e: HttpException): string | null {
  const r = e.getResponse();
  if (typeof r === 'string') return r;
  const m = (r as { message?: unknown })?.message;
  return typeof m === 'string' ? m : null;
}

const BANCO_INDISPONIVEL: CorpoDeErro = {
  codigo: 'BANCO_INDISPONIVEL',
  mensagem: 'O banco de dados não respondeu. Tente de novo em alguns segundos.',
};

/** Traduz qualquer exceção para status e corpo `{ codigo, mensagem }`. */
export function corpoDoErro(erro: unknown): {
  status: number;
  corpo: CorpoDeErro | null;
} {
  if (!(erro instanceof HttpException)) {
    return bancoForaDoAr(erro)
      ? { status: HttpStatus.SERVICE_UNAVAILABLE, corpo: BANCO_INDISPONIVEL }
      : { status: HttpStatus.INTERNAL_SERVER_ERROR, corpo: null };
  }
  const status = erro.getStatus();
  const resposta = erro.getResponse();
  // ErroRegra (422) e erros de entrada que já saem no formato da API.
  if (jaNoFormato(resposta)) {
    return {
      status,
      corpo: { codigo: resposta.codigo, mensagem: resposta.mensagem },
    };
  }
  if (status === HttpStatus.BAD_REQUEST) {
    const mensagem =
      erro.cause instanceof SyntaxError
        ? 'O corpo da requisição não é um JSON válido.'
        : 'Requisição inválida.';
    return { status, corpo: { codigo: ENTRADA_INVALIDA, mensagem } };
  }
  if (status === HttpStatus.NOT_FOUND) {
    const m = mensagemDoServico(erro);
    // Rota desconhecida chega como "Cannot GET /caminho"; o serviço passa texto em português.
    const mensagem =
      m === null || /^Cannot [A-Z]+ /.test(m) || m === 'Not Found'
        ? 'Recurso não encontrado.'
        : m;
    return { status, corpo: { codigo: 'NAO_ENCONTRADO', mensagem } };
  }
  // 5xx é falha do servidor: corpo genérico e log.
  if (status >= 500) {
    return { status, corpo: null };
  }
  return {
    status,
    corpo: {
      codigo: `ERRO_HTTP_${status}`,
      mensagem:
        MENSAGENS_HTTP[status] ?? `Erro na requisição (HTTP ${status}).`,
    },
  };
}

const ERRO_INTERNO: CorpoDeErro = {
  codigo: 'ERRO_INTERNO',
  mensagem: 'Erro interno.',
};

/** Filtro global: todo erro responde `{ codigo, mensagem }`; erro interno vai para o log, nunca para o corpo. */
@Catch()
export class FiltroDeErros implements ExceptionFilter {
  private readonly logger = new Logger(FiltroDeErros.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(erro: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.adapterHost;
    const ctx = host.switchToHttp();
    const { status, corpo } = corpoDoErro(erro);
    if (status >= 500) {
      this.logger.error(
        erro instanceof Error ? erro.message : String(erro),
        erro instanceof Error ? erro.stack : undefined,
      );
    }
    httpAdapter.reply(ctx.getResponse(), corpo ?? ERRO_INTERNO, status);
  }
}
