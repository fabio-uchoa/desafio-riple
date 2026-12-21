import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface HealthStatus {
  api: 'ok';
  banco: 'ok' | 'indisponivel';
}

@Injectable()
export class HealthService {
  constructor(private readonly dataSource: DataSource) {}

  async verificar(): Promise<HealthStatus> {
    try {
      await this.dataSource.query('SELECT 1');
      return { api: 'ok', banco: 'ok' };
    } catch {
      return { api: 'ok', banco: 'indisponivel' };
    }
  }
}
