import {
  ArgumentsHost,
  BadRequestException,
  ForbiddenException,
  HttpException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { ErroRegra } from '../ordens-servico/erro-regra.js';
import { corpoDoErro, FiltroDeErros } from './filtro-de-erros.js';
import { entradaInvalida } from './validacao.js';

describe('corpoDoErro', () => {
  it('ErroRegra sai como está', () => {
    expect(corpoDoErro(new ErroRegra('OS_X', 'Mensagem.'))).toEqual({
      status: 422,
      corpo: { codigo: 'OS_X', mensagem: 'Mensagem.' },
    });
  });
  it('entrada inválida já formatada sai como está', () => {
    expect(corpoDoErro(entradaInvalida('numero: x'))).toEqual({
      status: 400,
      corpo: { codigo: 'ENTRADA_INVALIDA', mensagem: 'numero: x' },
    });
  });
  it('400 de JSON malformado', () => {
    const e = new BadRequestException('Unexpected end', {
      cause: new SyntaxError('x'),
    });
    expect(corpoDoErro(e).corpo).toEqual({
      codigo: 'ENTRADA_INVALIDA',
      mensagem: 'O corpo da requisição não é um JSON válido.',
    });
  });
  it('outro 400 sem formato vira mensagem genérica em português', () => {
    expect(corpoDoErro(new BadRequestException('Bad')).corpo).toEqual({
      codigo: 'ENTRADA_INVALIDA',
      mensagem: 'Requisição inválida.',
    });
  });
  it('404 mantém a mensagem do serviço; rota desconhecida fica genérica', () => {
    expect(
      corpoDoErro(new NotFoundException('Pessoa não encontrada.')),
    ).toEqual({
      status: 404,
      corpo: { codigo: 'NAO_ENCONTRADO', mensagem: 'Pessoa não encontrada.' },
    });
    for (const e of [
      new NotFoundException('Cannot GET /api/x'),
      new NotFoundException(),
    ]) {
      expect(corpoDoErro(e).corpo).toEqual({
        codigo: 'NAO_ENCONTRADO',
        mensagem: 'Recurso não encontrado.',
      });
    }
  });
  it('outro HttpException: código pelo status', () => {
    expect(corpoDoErro(new ForbiddenException())).toEqual({
      status: 403,
      corpo: { codigo: 'ERRO_HTTP_403', mensagem: 'Acesso negado.' },
    });
    expect(corpoDoErro(new HttpException('x', 418)).corpo).toEqual({
      codigo: 'ERRO_HTTP_418',
      mensagem: 'Erro na requisição (HTTP 418).',
    });
  });
  it('erro desconhecido e 5xx não têm corpo próprio', () => {
    expect(corpoDoErro(new Error('segredo'))).toEqual({
      status: 500,
      corpo: null,
    });
    expect(corpoDoErro(new InternalServerErrorException('x')).corpo).toBeNull();
  });
});

describe('FiltroDeErros', () => {
  it('erro interno responde ERRO_INTERNO sem a pilha e registra no log', () => {
    const reply = vi.fn();
    const filtro = new FiltroDeErros({
      httpAdapter: { reply },
    } as unknown as HttpAdapterHost);
    const log = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const host = {
      switchToHttp: () => ({ getResponse: () => 'res' }),
    } as unknown as ArgumentsHost;

    filtro.catch(new Error('segredo'), host);

    expect(reply).toHaveBeenCalledWith(
      'res',
      { codigo: 'ERRO_INTERNO', mensagem: 'Erro interno.' },
      500,
    );
    expect(log).toHaveBeenCalledWith(
      'segredo',
      expect.stringContaining('Error: segredo'),
    );
    log.mockRestore();
  });
});
