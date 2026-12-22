import { minutes, normalizeIp, type ThrottlerOptions } from '@nestjs/throttler';
import { normalizarEmail } from './usuarios.repositorio.js';

/** E-mail do corpo, normalizado. O limite roda antes da validação, então pode vir qualquer coisa. */
function emailDoCorpo(req: { body?: { email?: unknown } }): string {
  const email = req.body?.email;
  return typeof email === 'string' ? normalizarEmail(email) : '';
}

/**
 * Limites da entrada, em 15 minutos: 10 por e-mail e IP, contra quem tenta senhas numa conta, e
 * 60 por IP, contra quem percorre muitas contas. O segundo é folgado porque um escritório inteiro
 * pode sair pelo mesmo IP.
 */
export const LIMITES_DA_ENTRADA: ThrottlerOptions[] = [
  { name: 'default', ttl: minutes(15), limit: 60 },
  {
    name: 'conta',
    ttl: minutes(15),
    limit: 10,
    getTracker: (req) => `${emailDoCorpo(req)}|${normalizeIp(req.ip)}`,
  },
];
