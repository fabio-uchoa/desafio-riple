import { MigrationInterface, QueryRunner } from 'typeorm';

export class SaidaNoDiaSeguinte1766520000000 implements MigrationInterface {
  name = 'SaidaNoDiaSeguinte1766520000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // A saída menor que a entrada é no dia seguinte (DN-25): não precisa de coluna nova. Nenhum
    // lançamento já gravado muda, porque todos têm a saída depois da entrada.
    await queryRunner.query(`
      ALTER TABLE apontamentos
        DROP CONSTRAINT apontamentos_saida_depois_da_entrada,
        DROP CONSTRAINT apontamentos_minutos_do_horario,
        ADD CONSTRAINT apontamentos_saida_diferente_da_entrada
          CHECK (hora_saida <> hora_entrada),
        ADD CONSTRAINT apontamentos_minutos_do_horario
          CHECK (
            (minutos + almoco_minutos) * interval '1 minute' = hora_saida - hora_entrada
              + CASE WHEN hora_saida < hora_entrada
                     THEN interval '24 hours' ELSE interval '0' END
          )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // O horário que vira o dia não cabe na regra antiga: o lançamento fica com as horas e sem ele,
    // como os anteriores à entrada e saída (DN-26).
    await queryRunner.query(`
      UPDATE apontamentos SET hora_entrada = NULL, hora_saida = NULL
       WHERE hora_saida < hora_entrada`);
    await queryRunner.query(`
      ALTER TABLE apontamentos
        DROP CONSTRAINT apontamentos_saida_diferente_da_entrada,
        DROP CONSTRAINT apontamentos_minutos_do_horario,
        ADD CONSTRAINT apontamentos_saida_depois_da_entrada
          CHECK (hora_saida > hora_entrada),
        ADD CONSTRAINT apontamentos_minutos_do_horario
          CHECK ((minutos + almoco_minutos) * interval '1 minute' = hora_saida - hora_entrada)`);
  }
}
