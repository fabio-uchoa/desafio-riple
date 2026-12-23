import { Logger } from '@nestjs/common';
import pg from 'pg';
import {
  QueryRunnerAlreadyReleasedError,
  QueryRunnerProviderAlreadyReleasedError,
} from 'typeorm';

/** Quanto uma chamada espera o banco voltar antes de desistir. */
export const ESPERA_MAXIMA_MS = 30_000;
const ENTRE_TENTATIVAS_MS = 500;
/** Sem limite, um endereço que não responde prende a tentativa por uns 2 minutos. */
const TENTATIVA_MS = 5_000;

const CODIGOS_DE_QUEDA = new Set([
  // Rede: ninguém atende no endereço do banco.
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ENOTFOUND',
  // PostgreSQL: desligando (57P01 e 57P02) ou ainda subindo (57P03).
  '57P01',
  '57P02',
  '57P03',
]);

/** Quedas que o driver só conta por texto, sem código. */
const TEXTOS_DE_QUEDA = new Set([
  'Connection terminated unexpectedly',
  'Client has encountered a connection error and is not queryable',
  'timeout expired',
]);

/** O banco está fora do ar? Falso quando ele respondeu, mesmo que recusando. */
export function bancoForaDoAr(erro: unknown): boolean {
  if (!(erro instanceof Error)) return false;
  // A conexão caiu entre dois comandos de uma transação: o TypeORM perde a causa.
  if (
    erro instanceof QueryRunnerAlreadyReleasedError ||
    erro instanceof QueryRunnerProviderAlreadyReleasedError
  ) {
    return true;
  }
  // Quando um comando falha, o erro do TypeORM repete o código e o texto do driver.
  const { code } = erro as { code?: string };
  return (
    (code !== undefined && CODIGOS_DE_QUEDA.has(code)) ||
    TEXTOS_DE_QUEDA.has(erro.message)
  );
}

/** Limita cada tentativa, sem mexer na fila de quem espera uma conexão livre. */
class ClienteComLimite extends pg.Client {
  constructor(opcoes?: pg.ClientConfig) {
    super({
      ...opcoes,
      // O conjunto esconde a senha de quem copia as opções, então ela vai à parte.
      password: opcoes?.password,
      connectionTimeoutMillis: TENTATIVA_MS,
    });
  }
}

type AoConectar = (
  erro: Error | undefined,
  cliente: pg.PoolClient | undefined,
  soltar: (erro?: Error | boolean) => void,
) => void;

const logger = new Logger('Banco');

/**
 * Conjunto de conexões que espera o banco voltar. No Railway ele desliga quando fica sem uso e só
 * acorda com a primeira tentativa de conexão, uns 5 segundos depois.
 *
 * Repetir aqui é seguro até para gravação: enquanto não há conexão, nenhum comando foi enviado. O que
 * já estava no meio quando o banco caiu não se repete: pode ter sido gravado, e a API responde 503.
 */
export class ConjuntoQueEspera extends pg.Pool {
  /** Desde quando o banco não atende; nulo com ele no ar. */
  private foraDesde: number | null = null;

  constructor(opcoes?: pg.PoolConfig) {
    super({ Client: ClienteComLimite, ...opcoes });
    // O banco pode cair no instante em que a conexão fica pronta, antes de o TypeORM passar a ouvir
    // os erros dela. Sem ninguém ouvindo, o Node encerraria a API.
    this.on('connect', (cliente) => cliente.on('error', () => undefined));
  }

  override connect(): Promise<pg.PoolClient>;
  override connect(aoConectar: AoConectar): void;
  override connect(aoConectar?: AoConectar): Promise<pg.PoolClient> | void {
    const conexao = this.conectarEsperando();
    if (!aoConectar) return conexao;
    conexao.then(
      (cliente) =>
        aoConectar(undefined, cliente, cliente.release.bind(cliente)),
      (erro: Error) => aoConectar(erro, undefined, () => undefined),
    );
  }

  private async conectarEsperando(): Promise<pg.PoolClient> {
    const limite = performance.now() + ESPERA_MAXIMA_MS;
    for (;;) {
      try {
        const cliente = await super.connect();
        this.avisarVolta();
        return cliente;
      } catch (erro) {
        if (!bancoForaDoAr(erro)) throw erro;
        this.avisarQueda(erro as Error);
        if (performance.now() >= limite) throw erro;
        await new Promise((seguir) => setTimeout(seguir, ENTRE_TENTATIVAS_MS));
      }
    }
  }

  // Um aviso por queda, e não um por chamada que espera.
  private avisarQueda(erro: Error & { code?: string }): void {
    if (this.foraDesde !== null) return;
    this.foraDesde = performance.now();
    logger.warn(
      `O banco não respondeu (${erro.code ?? erro.message}). As chamadas esperam ele voltar.`,
    );
  }

  private avisarVolta(): void {
    if (this.foraDesde === null) return;
    const segundos = (performance.now() - this.foraDesde) / 1000;
    this.foraDesde = null;
    logger.log(
      `O banco voltou a responder ${segundos.toFixed(1).replace('.', ',')} s depois.`,
    );
  }
}
