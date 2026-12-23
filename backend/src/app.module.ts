import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FiltroDeErros } from './erros/filtro-de-erros.js';
import { pipeDeValidacao } from './erros/validacao.js';
import { migrations } from './database/migrations/index.js';
import { AcessoModule } from './acesso/acesso.module.js';
import { HealthModule } from './health/health.module.js';
import { ConsultasModule } from './consultas/consultas.module.js';
import { OrdensServicoModule } from './ordens-servico/ordens-servico.module.js';
import { ApontamentosModule } from './apontamentos/apontamentos.module.js';
import { FechamentoModule } from './fechamento/fechamento.module.js';
import { DocumentosModule } from './documentos/documentos.module.js';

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
    AcessoModule,
    HealthModule,
    ConsultasModule,
    OrdensServicoModule,
    ApontamentosModule,
    FechamentoModule,
    DocumentosModule,
  ],
  providers: [
    // Valida só parâmetros que declaram `schema` (400 ENTRADA_INVALIDA para entrada malformada).
    { provide: APP_PIPE, useFactory: pipeDeValidacao },
    // Todo erro responde `{ codigo, mensagem }`.
    { provide: APP_FILTER, useClass: FiltroDeErros },
  ],
})
export class AppModule {}
