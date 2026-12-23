import { DataSource } from 'typeorm';
import { HealthService } from './health.service.js';

describe('HealthService', () => {
  it('informa banco ok quando a consulta responde', async () => {
    const dataSource = {
      query: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    };
    const service = new HealthService(dataSource as unknown as DataSource);

    await expect(service.verificar()).resolves.toEqual({
      api: 'ok',
      banco: 'ok',
    });
  });

  it('informa banco indisponível quando a consulta falha', async () => {
    const dataSource = {
      query: vi.fn().mockRejectedValue(new Error('sem conexão')),
    };
    const service = new HealthService(dataSource as unknown as DataSource);

    await expect(service.verificar()).resolves.toEqual({
      api: 'ok',
      banco: 'indisponivel',
    });
  });
});
