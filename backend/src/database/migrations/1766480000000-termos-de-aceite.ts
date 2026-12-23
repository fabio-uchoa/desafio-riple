import { MigrationInterface, QueryRunner } from 'typeorm';

export class TermosDeAceite1766480000000 implements MigrationInterface {
  name = 'TermosDeAceite1766480000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // Um termo por fechamento (RN-47): reaberta a OS, ele continua com o fechamento antigo, como
    // histórico. `versao` conta por OS e período, para o termo do fechamento seguinte não repetir o
    // número. Horas e valor não se repetem aqui; vêm do fechamento. `identificacao` guarda o
    // número, o processo SEI e a unidade da OS de quando o termo foi emitido, porque ela ainda pode
    // ser editada. `recebido_por` é a conta do fornecedor, que não tem pessoa ligada.
    await queryRunner.query(`
      CREATE TABLE termos_aceite (
        fechamento_id uuid PRIMARY KEY REFERENCES fechamentos (id),
        versao integer NOT NULL CHECK (versao >= 1),
        identificacao jsonb NOT NULL,
        tipo text NOT NULL CHECK (tipo IN ('total', 'parcial')),
        data_emissao date NOT NULL,
        data_entrega date NOT NULL,
        objeto text NOT NULL CHECK (length(btrim(objeto)) BETWEEN 20 AND 2000),
        entregas text NOT NULL CHECK (length(btrim(entregas)) BETWEEN 20 AND 2000),
        indice_atraso numeric(5,2) NULL CHECK (indice_atraso BETWEEN 0 AND 100),
        local text NOT NULL CHECK (length(btrim(local)) BETWEEN 1 AND 80),
        emitido_por uuid NOT NULL REFERENCES pessoas (id),
        emitido_em timestamptz NOT NULL DEFAULT clock_timestamp(),
        recebido_por uuid NULL REFERENCES usuarios (id),
        recebido_em timestamptz NULL,
        CONSTRAINT termos_aceite_recebimento_completo
          CHECK (num_nulls(recebido_por, recebido_em) IN (0, 2))
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS termos_aceite');
  }
}
