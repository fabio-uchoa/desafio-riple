import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { servirFront } from './front.js';
import { confiarNosProxies } from './proxies.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  confiarNosProxies(app, process.env.PROXIES_CONFIAVEIS);
  // Todas as rotas da API ficam sob /api; o front encaminha /api para cá.
  app.setGlobalPrefix('api');
  // Só na publicação: em desenvolvimento o front roda no `ng serve`.
  const pastaDoFront = process.env.FRONT_DIR;
  if (pastaDoFront) servirFront(app, pastaDoFront);
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
