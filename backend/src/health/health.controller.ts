import { Controller, Get } from '@nestjs/common';
import { HealthService, HealthStatus } from './health.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  verificar(): Promise<HealthStatus> {
    return this.healthService.verificar();
  }
}
