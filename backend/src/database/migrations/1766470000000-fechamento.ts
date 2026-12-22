import { MigrationInterface, QueryRunner } from 'typeorm';

export class Fechamento1766470000000 implements MigrationInterface {
  name = 'Fechamento1766470000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // O período tem início e fim próprios, os dois inclusivos (RN-42), e um dia é de um período só.
    await queryRunner.query(`
      CREATE TABLE periodos (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        inicio date NOT NULL,
        fim date NOT NULL,
        CONSTRAINT periodos_fim_depois_do_inicio CHECK (fim >= inicio),
        CONSTRAINT periodos_sem_sobreposicao
          EXCLUDE USING gist (daterange(inicio, fim, '[]') WITH &&)
      )`);
    // O fechamento de uma OS num período (RN-43). As colunas da reabertura (RN-45) ficam vazias
    // enquanto ele vale; reaberto, continua aqui como histórico, e a OS pode fechar de novo.
    await queryRunner.query(`
      CREATE TABLE fechamentos (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        periodo_id uuid NOT NULL REFERENCES periodos (id),
        os_id uuid NOT NULL REFERENCES ordens_servico (id),
        fechado_por uuid NOT NULL REFERENCES pessoas (id),
        fechado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
        minutos integer NOT NULL CHECK (minutos >= 0),
        valor numeric(14,2) NOT NULL CHECK (valor >= 0),
        reaberto_por uuid NULL REFERENCES pessoas (id),
        reaberto_em timestamptz NULL,
        justificativa_reabertura text NULL
          CHECK (length(btrim(justificativa_reabertura)) BETWEEN 20 AND 500),
        CONSTRAINT fechamentos_reabertura_completa
          CHECK (num_nulls(reaberto_por, reaberto_em, justificativa_reabertura) IN (0, 3))
      )`);
    await queryRunner.query(`
      CREATE UNIQUE INDEX fechamentos_um_por_os_e_periodo
          ON fechamentos (os_id, periodo_id) WHERE reaberto_em IS NULL`);
    // A fotografia de cada item: perfil e preço como estavam no fechamento.
    await queryRunner.query(`
      CREATE TABLE fechamentos_itens (
        fechamento_id uuid NOT NULL REFERENCES fechamentos (id),
        item_os_id uuid NOT NULL REFERENCES itens_os (id),
        perfil text NOT NULL,
        valor_unitario numeric(14,2) NOT NULL,
        minutos integer NOT NULL CHECK (minutos > 0),
        valor numeric(14,2) NOT NULL CHECK (valor >= 0),
        PRIMARY KEY (fechamento_id, item_os_id)
      )`);
    await queryRunner.query(`
      ALTER TABLE apontamentos
        ADD COLUMN fechamento_id uuid NULL REFERENCES fechamentos (id),
        ADD CONSTRAINT apontamentos_fechado_aprovado
          CHECK (fechamento_id IS NULL OR situacao = 'aprovado')`);
    await queryRunner.query(
      `CREATE INDEX apontamentos_fechamento_idx ON apontamentos (fechamento_id)`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE apontamentos DROP COLUMN IF EXISTS fechamento_id`,
    );
    for (const tabela of ['fechamentos_itens', 'fechamentos', 'periodos']) {
      await queryRunner.query(`DROP TABLE IF EXISTS ${tabela}`);
    }
  }
}
