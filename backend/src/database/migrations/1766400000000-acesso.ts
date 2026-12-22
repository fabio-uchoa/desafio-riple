import { MigrationInterface, QueryRunner } from 'typeorm';

export class Acesso1766400000000 implements MigrationInterface {
  name = 'Acesso1766400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // Conta de acesso. `pessoa_id` liga o ATE às OS em que está alocado.
    await queryRunner.query(`
      CREATE TABLE usuarios (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        nome text NOT NULL,
        email text NOT NULL,
        senha_hash text NOT NULL,
        ativo boolean NOT NULL DEFAULT true,
        pessoa_id uuid NULL UNIQUE REFERENCES pessoas (id),
        fornecedor_id uuid NULL REFERENCES fornecedores (id)
      )`);
    await queryRunner.query(
      'CREATE UNIQUE INDEX usuarios_email_unico ON usuarios (lower(email))',
    );
    await queryRunner.query(`
      CREATE TABLE usuarios_perfis (
        usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
        perfil text NOT NULL CHECK (perfil IN ('administrador','gestor','gestor_fornecedor','ate')),
        PRIMARY KEY (usuario_id, perfil)
      )`);
    // `id` é o SHA-256 do token do cookie; o token em si nunca é gravado.
    await queryRunner.query(`
      CREATE TABLE sessoes (
        id text PRIMARY KEY,
        usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
        criada_em timestamptz NOT NULL,
        expira_em timestamptz NOT NULL,
        ultima_atividade_em timestamptz NOT NULL,
        mfa text NULL,
        dados jsonb NULL
      )`);
    await queryRunner.query(
      'CREATE INDEX sessoes_usuario ON sessoes (usuario_id)',
    );
    await queryRunner.query(
      'CREATE INDEX sessoes_expira ON sessoes (expira_em)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE sessoes');
    await queryRunner.query('DROP TABLE usuarios_perfis');
    await queryRunner.query('DROP TABLE usuarios');
  }
}
