import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { HealthService, HealthStatus } from './health.service.js';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  verificar(): Promise<HealthStatus> {
    return this.healthService.verificar();
  }
}
