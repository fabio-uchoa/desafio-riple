import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { comoAdmin } from './helpers/acesso.js';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';

// Todo erro responde `{ codigo, mensagem }`, com o status de sempre.
describe('Corpo de erro uniforme (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await criarApp();
    await limparBanco(app.get(DataSource));
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => comoAdmin(app);

  it('400 de validação: ENTRADA_INVALIDA citando os campos, em português', async () => {
    const res = await http()
      .post('/api/ordens-servico')
      .send({ numero: 1, processoSei: '359.00000001/2026-01', itens: 'x' })
      .expect(400);
    expect(Object.keys(res.body).sort()).toEqual(['codigo', 'mensagem']);
    expect(res.body.codigo).toBe('ENTRADA_INVALIDA');
    expect(res.body.mensagem).toContain('numero: ');
    expect(res.body.mensagem).toContain('contratoId: ');
    expect(res.body.mensagem).toContain('itens: ');
    expect(res.body.mensagem).not.toContain('processoSei');
    expect(res.body.mensagem).toMatch(/esperava/);
  });

  it('400 de JSON malformado: ENTRADA_INVALIDA', async () => {
    const res = await http()
      .post('/api/ordens-servico')
      .set('Content-Type', 'application/json')
      .send('{"numero": ')
      .expect(400);
    expect(res.body).toEqual({
      codigo: 'ENTRADA_INVALIDA',
      mensagem: 'O corpo da requisição não é um JSON válido.',
    });
  });

  it('400 de id malformado na rota: ENTRADA_INVALIDA', async () => {
    const res = await http().get('/api/ordens-servico/x').expect(400);
    expect(res.body).toEqual({
      codigo: 'ENTRADA_INVALIDA',
      mensagem: expect.stringMatching(/UUID/),
    });
  });

  it('404 de OS inexistente: NAO_ENCONTRADO com a mensagem do serviço', async () => {
    const res = await http()
      .get(`/api/ordens-servico/${randomUUID()}`)
      .expect(404);
    expect(res.body).toEqual({
      codigo: 'NAO_ENCONTRADO',
      mensagem: 'Ordem de serviço não encontrada.',
    });
  });

  it('404 de rota desconhecida: NAO_ENCONTRADO', async () => {
    const res = await http().get('/api/nao-existe').expect(404);
    expect(res.body).toEqual({
      codigo: 'NAO_ENCONTRADO',
      mensagem: 'Recurso não encontrado.',
    });
  });
});
