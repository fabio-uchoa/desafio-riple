import { MigrationInterface, QueryRunner } from 'typeorm';

export class Apontamentos1766430000000 implements MigrationInterface {
  name = 'Apontamentos1766430000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // Papel simulado da pessoa (sem login): gestor aprova, alocada lança.
    await queryRunner.query(`
      ALTER TABLE pessoas
        ADD COLUMN papel text NOT NULL DEFAULT 'alocada' CHECK (papel IN ('gestor','alocada'))`);
    // Horas lançadas em minutos inteiros; recusado exige motivo e decisão, pendente não tem decisão.
    await queryRunner.query(`
      CREATE TABLE apontamentos (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        pessoa_id uuid NOT NULL REFERENCES pessoas (id),
        item_os_id uuid NOT NULL REFERENCES itens_os (id),
        data date NOT NULL,
        minutos integer NOT NULL CHECK (minutos BETWEEN 1 AND 1200),
        atividade text NOT NULL CHECK (length(btrim(atividade)) BETWEEN 1 AND 1000),
        situacao text NOT NULL DEFAULT 'pendente' CHECK (situacao IN ('pendente','aprovado','recusado')),
        motivo_recusa text NULL,
        decidido_por uuid NULL REFERENCES pessoas (id),
        decidido_em timestamptz NULL,
        CHECK ((situacao = 'recusado') = (motivo_recusa IS NOT NULL)),
        CHECK ((situacao = 'pendente') = (decidido_por IS NULL AND decidido_em IS NULL)),
        CHECK ((decidido_por IS NULL) = (decidido_em IS NULL))
      )`);
    await queryRunner.query(
      `CREATE INDEX apontamentos_item_os_idx ON apontamentos (item_os_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX apontamentos_pessoa_data_idx ON apontamentos (pessoa_id, data)`,
    );
    // Consumo de cada item de OS: pendente e aprovado contam, recusado não.
    await queryRunner.query(`
      CREATE VIEW consumo_itens_os AS
        SELECT i.id AS item_os_id,
               COALESCE(SUM(a.minutos) FILTER (WHERE a.situacao IN ('pendente','aprovado')), 0)::bigint AS minutos
          FROM itens_os i
          LEFT JOIN apontamentos a ON a.item_os_id = i.id
         GROUP BY i.id`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP VIEW IF EXISTS consumo_itens_os`);
    await queryRunner.query(`DROP TABLE IF EXISTS apontamentos`);
    await queryRunner.query(`ALTER TABLE pessoas DROP COLUMN IF EXISTS papel`);
  }
}
