import { MigrationInterface, QueryRunner } from 'typeorm';

const GESTORES_DE_EXEMPLO = [
  'ana.souza@exemplo.test',
  'diego.alves@exemplo.test',
];

export class PapeisDeExemplo1766440000000 implements MigrationInterface {
  name = 'PapeisDeExemplo1766440000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // Banco povoado antes da coluna papel (todos 'alocada'): sem isso não haveria gestor.
    await queryRunner.query(
      `UPDATE pessoas SET papel = 'gestor' WHERE email = ANY($1)`,
      [GESTORES_DE_EXEMPLO],
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE pessoas SET papel = 'alocada' WHERE email = ANY($1)`,
      [GESTORES_DE_EXEMPLO],
    );
  }
}
