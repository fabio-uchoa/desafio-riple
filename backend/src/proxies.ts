import type { NestExpressApplication } from '@nestjs/platform-express';

/**
 * Quantos proxies há entre a internet e a API (`PROXIES_CONFIAVEIS`; vazio é nenhum). Sem isso, atrás
 * de um proxy todos têm o mesmo IP e dividem o limite de tentativas da entrada. O número é exato de
 * propósito: confiar em qualquer proxy deixaria quem ataca inventar o próprio IP.
 */
export function confiarNosProxies(
  app: NestExpressApplication,
  valor: string | undefined,
): void {
  if (!valor?.trim()) return;
  if (!/^\d+$/.test(valor.trim())) {
    throw new Error(
      `PROXIES_CONFIAVEIS tem de ser um número inteiro de proxies; veio "${valor}".`,
    );
  }
  app.set('trust proxy', Number(valor));
}
