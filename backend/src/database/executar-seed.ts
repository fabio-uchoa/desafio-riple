import { PasswordHasher } from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import { carregarExemplos } from './carregar-exemplos.js';
import { opcoesDeConexao } from './conexao.js';

// O ConfigModule da API lê o .env; aqui fazemos o mesmo, sem sobrescrever o ambiente.
try {
  process.loadEnvFile();
} catch {
  // sem .env: valem as variáveis do ambiente e os padrões abaixo
}

const env = process.env;
const ds = new DataSource(opcoesDeConexao((nome) => env[nome]));

try {
  await ds.initialize();
  await ds.runMigrations();
  // Na publicação roda a cada início: com `--se-vazio`, dado que já existe nunca é alterado.
  console.log(
    await carregarExemplos(ds, new PasswordHasher(), {
      seVazio: process.argv.includes('--se-vazio'),
      env,
    }),
  );
} finally {
  if (ds.isInitialized) await ds.destroy();
}
