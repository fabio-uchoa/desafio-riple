import pg from 'pg';
import { ConjuntoQueEspera } from './espera-do-banco.js';
import { migrations } from './migrations/index.js';

/**
 * Como a API e o carregamento dos exemplos abrem o banco: as variáveis `DATABASE_*` ou, sem elas, os
 * valores do `docker-compose.yml`.
 */
export function opcoesDeConexao(ler: (nome: string) => string | undefined) {
  return {
    type: 'postgres' as const,
    host: ler('DATABASE_HOST') ?? 'localhost',
    port: Number(ler('DATABASE_PORT') ?? '5432'),
    username: ler('DATABASE_USER') ?? 'riple',
    password: ler('DATABASE_PASSWORD') ?? 'riple',
    database: ler('DATABASE_NAME') ?? 'riple',
    // O schema é controlado por migrations, nunca gerado sozinho.
    synchronize: false,
    migrations,
    // Com o banco fora do ar, a chamada espera ele voltar em vez de falhar.
    driver: { ...pg, Pool: ConjuntoQueEspera },
  };
}
