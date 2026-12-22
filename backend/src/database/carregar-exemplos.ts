import type { PasswordHasher } from '@nestjs/authentication';
import type { DataSource } from 'typeorm';
import { CONTAS, semearAcessos, senhaUnicaDoAmbiente } from './acessos.js';
import { semearPeriodos } from './periodos.js';
import { semearComOrdens } from './seed.js';

/**
 * Carrega os dados de exemplo e as contas de teste, e diz o que fez. Com `seVazio` (a publicação),
 * o que já existe não muda: um banco carregado antes de haver login ou fechamento ganha só as contas
 * que faltam e os períodos.
 */
export async function carregarExemplos(
  ds: DataSource,
  senhas: PasswordHasher,
  { seVazio, env }: { seVazio: boolean; env: NodeJS.ProcessEnv },
): Promise<string> {
  const [{ temDados, temContas, temPeriodos }]: {
    temDados: boolean;
    temContas: boolean;
    temPeriodos: boolean;
  }[] = await ds.query(
    `SELECT EXISTS (SELECT 1 FROM unidades) AS "temDados",
            EXISTS (SELECT 1 FROM periodos) AS "temPeriodos",
            (SELECT count(*) FROM usuarios WHERE lower(email) = ANY($1)) = $2 AS "temContas"`,
    [CONTAS.map((c) => c.email), CONTAS.length],
  );
  const manterDados = seVazio && temDados;
  const faltamPeriodos = manterDados && !temPeriodos;
  if (manterDados && temContas) {
    if (!faltamPeriodos) {
      return 'O banco já tem dados e contas; nada foi alterado.';
    }
    await semearPeriodos(ds);
    return 'O banco já tinha dados e contas; só os períodos foram criados.';
  }
  // Antes de gravar: em produção, sem a variável, nada é apagado nem criado.
  const senhaUnica = senhaUnicaDoAmbiente(env);
  if (!manterDados) await semearComOrdens(ds);
  if (faltamPeriodos) await semearPeriodos(ds);
  await semearAcessos(ds, senhas, senhaUnica);
  return manterDados
    ? 'O banco já tinha dados; só as contas de teste que faltavam foram criadas.' +
        (faltamPeriodos ? ' Os períodos também.' : '')
    : 'Dados de exemplo carregados.';
}
