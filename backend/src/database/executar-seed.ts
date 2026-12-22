import { DataSource } from 'typeorm';
import { migrations } from './migrations/index.js';
import { semearComOrdens } from './seed.js';

// O ConfigModule da API lê o .env; aqui fazemos o mesmo, sem sobrescrever o ambiente.
try {
  process.loadEnvFile();
} catch {
  // sem .env: valem as variáveis do ambiente e os padrões abaixo
}

const env = process.env;
const ds = new DataSource({
  type: 'postgres',
  host: env.DATABASE_HOST ?? 'localhost',
  port: Number(env.DATABASE_PORT ?? '5432'),
  username: env.DATABASE_USER ?? 'riple',
  password: env.DATABASE_PASSWORD ?? 'riple',
  database: env.DATABASE_NAME ?? 'riple',
  synchronize: false,
  migrations,
});

try {
  await ds.initialize();
  await ds.runMigrations();
  await semearComOrdens(ds);
  console.log('Dados de exemplo carregados.');
} finally {
  if (ds.isInitialized) await ds.destroy();
}
