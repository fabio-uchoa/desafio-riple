import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { servirFront } from '../src/front.js';

describe('Front servido pela API (e2e)', () => {
  let app: NestExpressApplication;
  let pasta: string;

  beforeAll(async () => {
    pasta = await mkdtemp(join(tmpdir(), 'front-'));
    await writeFile(join(pasta, 'index.html'), '<html>tela</html>');
    await writeFile(join(pasta, 'main.js'), 'const a = 1;');
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = modulo.createNestApplication<NestExpressApplication>();
    app.setGlobalPrefix('api');
    servirFront(app, pasta);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await rm(pasta, { recursive: true });
  });

  it.each(['/', '/ordens-servico', '/ordens-servico/abc/editar'])(
    'abre a tela em %s',
    async (caminho) => {
      const r = await request(app.getHttpServer())
        .get(caminho)
        .set('Accept', 'text/html')
        .expect(200);
      expect(r.text).toContain('tela');
    },
  );

  it('entrega o arquivo que existe e responde 404 para o que não existe', async () => {
    await request(app.getHttpServer()).get('/main.js').expect(200);
    await request(app.getHttpServer()).get('/sumiu.js').expect(404);
  });

  it('não esconde a API nem o 404 dela', async () => {
    await request(app.getHttpServer())
      .get('/api/health')
      .expect(200, { api: 'ok', banco: 'ok' });
    const r = await request(app.getHttpServer())
      .get('/api/nao-existe')
      .set('Accept', 'text/html')
      .expect(404);
    expect(r.body).toMatchObject({ codigo: 'NAO_ENCONTRADO' });
  });
});
