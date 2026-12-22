import { Test } from '@nestjs/testing';
import { INestApplication, Type } from '@nestjs/common';
import { AppModule } from '../../src/app.module.js';

// `controllers` permite acrescentar controllers só de teste ao AppModule.
export async function criarApp(
  controllers: Type<unknown>[] = [],
): Promise<INestApplication> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
    controllers,
  }).compile();
  const app = moduleFixture.createNestApplication();
  app.setGlobalPrefix('api');
  await app.init();
  return app;
}
