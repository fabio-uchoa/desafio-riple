import { EventEmitter, once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';
import { Logger } from '@nestjs/common';
import type { PoolConfig } from 'pg';
import {
  QueryFailedError,
  QueryRunnerAlreadyReleasedError,
  QueryRunnerProviderAlreadyReleasedError,
} from 'typeorm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bancoForaDoAr,
  ConjuntoQueEspera,
  ESPERA_MAXIMA_MS,
} from './espera-do-banco.js';

const comCodigo = (code: string, mensagem = '') =>
  Object.assign(new Error(mensagem), { code });

/** Como o Node avisa que nenhum dos endereços do banco atendeu. */
const nenhumEndereco = (code: string) =>
  Object.assign(new AggregateError([comCodigo(code)], ''), { code });

describe('bancoForaDoAr', () => {
  it.each([
    ['ninguém atende na porta', comCodigo('ECONNREFUSED')],
    ['nenhum dos endereços atende', nenhumEndereco('ETIMEDOUT')],
    ['o nome sumiu da rede', comCodigo('ENOTFOUND')],
    ['o banco está desligando', comCodigo('57P01')],
    ['o banco ainda está subindo', comCodigo('57P03')],
    ['a conexão caiu', new Error('Connection terminated unexpectedly')],
    [
      'a conexão caiu no meio de um comando',
      new QueryFailedError(
        'SELECT 1',
        [],
        new Error('Connection terminated unexpectedly'),
      ),
    ],
    [
      'o banco desligou no meio de um comando',
      new QueryFailedError('SELECT 1', [], comCodigo('57P01')),
    ],
    ['caiu entre dois comandos', new QueryRunnerAlreadyReleasedError()],
    [
      'caiu entre dois comandos da transação',
      new QueryRunnerProviderAlreadyReleasedError(),
    ],
  ])('sim: %s', (_caso, erro) => {
    expect(bancoForaDoAr(erro)).toBe(true);
  });

  it.each([
    ['senha errada', comCodigo('28P01')],
    ['banco que não existe', comCodigo('3D000')],
    [
      'regra do banco quebrada',
      new QueryFailedError('INSERT', [], comCodigo('23505')),
    ],
    ['defeito no código', new TypeError('x is not a function')],
    ['a API está encerrando', new Error('Cannot use a pool after calling end')],
    ['nada', undefined],
  ])('não: %s', (_caso, erro) => {
    expect(bancoForaDoAr(erro)).toBe(false);
  });
});

describe('ConjuntoQueEspera', () => {
  let tentativas: number;
  /** O que cada tentativa de conexão encontra; acabou a lista, o banco está no ar. */
  let respostas: Error[];
  let sempre: Error | undefined;

  /** O cliente do driver, sem rede. */
  class ClienteFalso extends EventEmitter {
    connect(retorno: (erro?: Error) => void) {
      tentativas += 1;
      const erro = sempre ?? respostas.shift();
      queueMicrotask(() => retorno(erro));
    }
    end(retorno?: () => void) {
      retorno?.();
    }
  }
  const conjunto = () =>
    new ConjuntoQueEspera({ Client: ClienteFalso } as unknown as PoolConfig);

  const avisos = vi.spyOn(Logger.prototype, 'warn');
  const registro = vi.spyOn(Logger.prototype, 'log');

  beforeEach(() => {
    vi.useFakeTimers();
    avisos.mockReset().mockReturnValue();
    registro.mockReset().mockReturnValue();
    tentativas = 0;
    respostas = [];
    sempre = undefined;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('espera enquanto o banco está fora do ar e conecta quando ele volta', async () => {
    respostas = [
      nenhumEndereco('ETIMEDOUT'),
      nenhumEndereco('ECONNREFUSED'),
      comCodigo('57P03'),
    ];
    const conexao = conjunto().connect();
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(conexao).resolves.toBeInstanceOf(ClienteFalso);
    expect(tentativas).toBe(4);
  });

  it('com o banco no ar, conecta na primeira e não avisa nada', async () => {
    await conjunto().connect();
    expect(tentativas).toBe(1);
    expect(avisos).not.toHaveBeenCalled();
    expect(registro).not.toHaveBeenCalled();
  });

  it('não insiste quando o banco responde que não', async () => {
    respostas = [comCodigo('28P01', 'senha errada')];
    await expect(conjunto().connect()).rejects.toThrow('senha errada');
    expect(tentativas).toBe(1);
  });

  it('desiste depois do limite, com o erro do banco', async () => {
    sempre = comCodigo('ECONNREFUSED', 'recusado');
    const fim = vi.fn();
    conjunto().connect().then(fim, fim);
    await vi.advanceTimersByTimeAsync(ESPERA_MAXIMA_MS - 1_000);
    expect(fim).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(fim).toHaveBeenCalledExactlyOnceWith(sempre);
  });

  it('espera também na forma com função de retorno, a que o TypeORM usa', async () => {
    respostas = [comCodigo('ECONNREFUSED')];
    const retorno = vi.fn();
    conjunto().connect(retorno);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(retorno).toHaveBeenCalledExactlyOnceWith(
      undefined,
      expect.any(ClienteFalso),
      expect.any(Function),
    );

    sempre = comCodigo('28P01');
    const falha = vi.fn();
    conjunto().connect(falha);
    await vi.advanceTimersByTimeAsync(0);
    expect(falha.mock.calls[0][0]).toBe(sempre);
  });

  it('para de esperar quando a API encerra', async () => {
    sempre = comCodigo('ECONNREFUSED');
    const c = conjunto();
    const conexao = expect(c.connect()).rejects.toThrow(/end/);
    await vi.advanceTimersByTimeAsync(600);
    c.end(() => undefined);
    await vi.advanceTimersByTimeAsync(1_000);
    await conexao;
  });

  it('avisa uma vez por queda, por mais chamadas que esperem', async () => {
    sempre = nenhumEndereco('ETIMEDOUT');
    const c = conjunto();
    const conexoes = Promise.all([c.connect(), c.connect(), c.connect()]);
    await vi.advanceTimersByTimeAsync(3_000);
    sempre = undefined;
    await vi.advanceTimersByTimeAsync(1_000);
    await conexoes;
    expect(avisos).toHaveBeenCalledOnce();
    expect(avisos.mock.calls[0][0]).toContain('ETIMEDOUT');
    expect(registro).toHaveBeenCalledOnce();
    expect(registro.mock.calls[0][0]).toMatch(/voltou .*3,\d s/);
  });

  it('a conexão que cai assim que fica pronta não derruba a API', async () => {
    const cliente = await conjunto().connect();
    // Sem ninguém ouvindo, este evento encerraria o processo.
    expect(() => cliente.emit('error', comCodigo('57P01'))).not.toThrow();
  });
});

describe('ConjuntoQueEspera com um endereço que não responde', () => {
  it('corta a tentativa e tenta de novo, em vez de ficar preso nela', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockReturnValue();
    const recebidas: unknown[] = [];
    const mudo = createServer((c) => {
      recebidas.push(c);
      c.on('error', () => undefined);
    });
    mudo.listen(0, '127.0.0.1');
    await once(mudo, 'listening');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    try {
      const c = new ConjuntoQueEspera({
        host: '127.0.0.1',
        port: (mudo.address() as AddressInfo).port,
        user: 'riple',
        password: 'riple',
      });
      const conexao = c.connect().catch((e: unknown) => e);
      await vi.waitFor(() => expect(recebidas).toHaveLength(1));
      await vi.advanceTimersByTimeAsync(5_000);
      await vi.waitFor(async () => {
        await vi.advanceTimersByTimeAsync(500);
        expect(recebidas.length).toBeGreaterThan(1);
      });
      c.end(() => undefined);
      mudo.close();
      await vi.advanceTimersByTimeAsync(ESPERA_MAXIMA_MS);
      expect(await conexao).toBeInstanceOf(Error);
    } finally {
      vi.useRealTimers();
      mudo.close();
    }
  });
});
