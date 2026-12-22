import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { criarApp } from './helpers/app.js';

// Precisa do PostgreSQL do docker-compose rodando.
describe('API (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await criarApp();
  });

  it('GET /api/health responde com a API e o banco ok', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect({ api: 'ok', banco: 'ok' });
  });

  afterAll(async () => {
    await app.close();
  });
});
