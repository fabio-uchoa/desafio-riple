import type { NestExpressApplication } from '@nestjs/platform-express';
import { confiarNosProxies } from './proxies.js';

describe('confiarNosProxies', () => {
  const app = () => ({ set: vi.fn() }) as unknown as NestExpressApplication;

  it.each(['true', '-1', '1.5', 'x'])('recusa %s ao subir', (valor) => {
    expect(() => confiarNosProxies(app(), valor)).toThrow(/PROXIES_CONFIAVEIS/);
  });
});
