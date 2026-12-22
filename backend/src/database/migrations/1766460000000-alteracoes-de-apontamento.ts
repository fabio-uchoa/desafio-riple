import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlteracoesDeApontamento1766460000000 implements MigrationInterface {
  name = 'AlteracoesDeApontamento1766460000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // Uma linha por edição do gestor (RN-41). `antes` e `depois` são fotografias do lançamento,
    // com o número da OS e o perfil: o item antigo pode sair da OS depois. A hora é a do relógio, não a
    // do início da transação, para a ordem valer com edições em fila. O registro acompanha o
    // lançamento: o recusado que a pessoa exclui leva as alterações dele (DN-32).
    await queryRunner.query(`
      CREATE TABLE apontamentos_alteracoes (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        apontamento_id uuid NOT NULL REFERENCES apontamentos (id) ON DELETE CASCADE,
        alterado_por uuid NOT NULL REFERENCES pessoas (id),
        alterado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
        justificativa text NOT NULL CHECK (length(btrim(justificativa)) BETWEEN 20 AND 500),
        antes jsonb NOT NULL,
        depois jsonb NOT NULL
      )`);
    await queryRunner.query(
      `CREATE INDEX apontamentos_alteracoes_apontamento_idx
         ON apontamentos_alteracoes (apontamento_id, alterado_em DESC)`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS apontamentos_alteracoes`);
  }
}
