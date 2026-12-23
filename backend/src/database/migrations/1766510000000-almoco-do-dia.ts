import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlmocoDoDia1766510000000 implements MigrationInterface {
  name = 'AlmocoDoDia1766510000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // O almoço passa a ser do dia (DN-24): o desconto de cada lançamento depende dos outros, então
    // ele fica gravado. Os já lançados continuam com o que foi descontado deles.
    await queryRunner.query(`
      ALTER TABLE apontamentos
        ADD COLUMN almoco_minutos integer NOT NULL DEFAULT 0
          CONSTRAINT apontamentos_almoco_de_ate_1h CHECK (almoco_minutos BETWEEN 0 AND 60)`);
    await queryRunner.query(`
      UPDATE apontamentos SET almoco_minutos = 60
       WHERE hora_saida - hora_entrada > interval '6 hours'`);
    await queryRunner.query(`
      ALTER TABLE apontamentos
        DROP CONSTRAINT apontamentos_minutos_do_horario,
        ADD CONSTRAINT apontamentos_minutos_do_horario
          CHECK ((minutos + almoco_minutos) * interval '1 minute' = hora_saida - hora_entrada)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // O desconto volta a ser por lançamento: os minutos são refeitos com a regra antiga.
    await queryRunner.query(
      `ALTER TABLE apontamentos DROP CONSTRAINT apontamentos_minutos_do_horario`,
    );
    await queryRunner.query(`
      UPDATE apontamentos
         SET minutos = extract(epoch FROM hora_saida - hora_entrada)::int / 60
                       - CASE WHEN hora_saida - hora_entrada > interval '6 hours'
                              THEN 60 ELSE 0 END
       WHERE hora_entrada IS NOT NULL`);
    await queryRunner.query(`
      ALTER TABLE apontamentos
        DROP COLUMN almoco_minutos,
        ADD CONSTRAINT apontamentos_minutos_do_horario
          CHECK (
            minutos * interval '1 minute' = hora_saida - hora_entrada
              - CASE WHEN hora_saida - hora_entrada > interval '6 hours'
                     THEN interval '1 hour' ELSE interval '0' END
          )`);
  }
}
