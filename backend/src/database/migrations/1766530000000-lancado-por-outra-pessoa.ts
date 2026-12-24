import { MigrationInterface, QueryRunner } from 'typeorm';

export class LancadoPorOutraPessoa1766530000000 implements MigrationInterface {
  name = 'LancadoPorOutraPessoa1766530000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // O administrador lança e exclui por outra pessoa (DN-47): fica escrito quem foi. Nulo quer
    // dizer que foi a própria pessoa, como em tudo o que já está gravado.
    await queryRunner.query(`
      ALTER TABLE apontamentos
        ADD COLUMN lancado_por uuid NULL REFERENCES pessoas (id),
        ADD COLUMN excluido_por uuid NULL REFERENCES pessoas (id),
        ADD CONSTRAINT apontamentos_lancado_por_outra_pessoa
          CHECK (lancado_por <> pessoa_id),
        ADD CONSTRAINT apontamentos_excluido_por_outra_pessoa
          CHECK (excluido_por <> pessoa_id),
        ADD CONSTRAINT apontamentos_excluido_por_so_excluido
          CHECK (excluido_por IS NULL OR excluido_em IS NOT NULL)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE apontamentos
        DROP COLUMN lancado_por,
        DROP COLUMN excluido_por`);
  }
}
