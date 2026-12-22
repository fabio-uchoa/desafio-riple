import { MigrationInterface, QueryRunner } from 'typeorm';

export class EntradaESaida1766450000000 implements MigrationInterface {
  name = 'EntradaESaida1766450000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // Os lançamentos anteriores ficam sem horário (DN-26).
    await queryRunner.query(`
      ALTER TABLE apontamentos
        ADD COLUMN hora_entrada time NULL,
        ADD COLUMN hora_saida time NULL`);
    // Os minutos batem com o horário: acima de 6 h, menos 1 h de almoço (RN-34).
    await queryRunner.query(`
      ALTER TABLE apontamentos
        ADD CONSTRAINT apontamentos_horario_completo
          CHECK ((hora_entrada IS NULL) = (hora_saida IS NULL)),
        ADD CONSTRAINT apontamentos_saida_depois_da_entrada
          CHECK (hora_saida > hora_entrada),
        ADD CONSTRAINT apontamentos_minutos_do_horario
          CHECK (
            minutos * interval '1 minute' = hora_saida - hora_entrada
              - CASE WHEN hora_saida - hora_entrada > interval '6 hours'
                     THEN interval '1 hour' ELSE interval '0' END
          )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // As restrições que usam as colunas saem junto com elas.
    await queryRunner.query(`
      ALTER TABLE apontamentos
        DROP COLUMN IF EXISTS hora_entrada,
        DROP COLUMN IF EXISTS hora_saida`);
  }
}
