import { MigrationInterface, QueryRunner } from 'typeorm';

export class PeriodosFechados1766490000000 implements MigrationInterface {
  name = 'PeriodosFechados1766490000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // O período fechado por inteiro (DN-46), no mesmo formato do fechamento de cada OS: reaberto,
    // continua aqui como histórico, e o período pode fechar de novo.
    await queryRunner.query(`
      CREATE TABLE periodos_fechamentos (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        periodo_id uuid NOT NULL REFERENCES periodos (id),
        fechado_por uuid NOT NULL REFERENCES pessoas (id),
        fechado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
        reaberto_por uuid NULL REFERENCES pessoas (id),
        reaberto_em timestamptz NULL,
        justificativa_reabertura text NULL
          CHECK (length(btrim(justificativa_reabertura)) BETWEEN 20 AND 500),
        CONSTRAINT periodos_fechamentos_reabertura_completa
          CHECK (num_nulls(reaberto_por, reaberto_em, justificativa_reabertura) IN (0, 3))
      )`);
    await queryRunner.query(`
      CREATE UNIQUE INDEX periodos_fechamentos_um_em_vigor
          ON periodos_fechamentos (periodo_id) WHERE reaberto_em IS NULL`);

    // Aprovar, fechar e reabrir ficam registrados com a pessoa que fez. As contas de administrador
    // criadas antes não tinham pessoa: ganham uma, numa unidade do topo. O alcance não sai dela (RN-37).
    await queryRunner.query(`
      INSERT INTO pessoas (nome, email, unidade_id, papel)
      SELECT u.nome, u.email, topo.id, 'gestor'
        FROM usuarios u
        JOIN usuarios_perfis p ON p.usuario_id = u.id AND p.perfil = 'administrador'
        CROSS JOIN (SELECT id FROM unidades WHERE unidade_mae_id IS NULL
                     ORDER BY criado_em, nome DESC, id LIMIT 1) topo
       WHERE u.pessoa_id IS NULL
          ON CONFLICT (email) DO NOTHING`);
    await queryRunner.query(`
      UPDATE usuarios u SET pessoa_id = pe.id
        FROM pessoas pe, usuarios_perfis p
       WHERE pe.email = u.email AND u.pessoa_id IS NULL
         AND p.usuario_id = u.id AND p.perfil = 'administrador'`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // As pessoas dos administradores ficam: podem já ter aprovado ou fechado alguma coisa.
    await queryRunner.query('DROP TABLE IF EXISTS periodos_fechamentos');
  }
}
