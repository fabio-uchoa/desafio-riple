import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { migrations } from './database/migrations/index.js';
import { HealthModule } from './health/health.module.js';
import { ConsultasModule } from './consultas/consultas.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get<string>('DATABASE_HOST', 'localhost'),
        port: Number(config.get<string>('DATABASE_PORT', '5432')),
        username: config.get<string>('DATABASE_USER', 'riple'),
        password: config.get<string>('DATABASE_PASSWORD', 'riple'),
        database: config.get<string>('DATABASE_NAME', 'riple'),
        autoLoadEntities: true,
        // O schema vai ser controlado por migrations, nunca gerado sozinho.
        synchronize: false,
        migrations,
        migrationsRun: true,
      }),
    }),
    HealthModule,
    ConsultasModule,
  ],
})
export class AppModule {}
