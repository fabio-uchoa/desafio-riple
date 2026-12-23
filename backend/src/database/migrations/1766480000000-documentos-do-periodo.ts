import { MigrationInterface, QueryRunner } from 'typeorm';

/** A resposta do outro lado: vem inteira, e o motivo só acompanha a rejeição. */
const resposta = (tabela: string, quem: string) => `
        aprovado boolean NULL,
        motivo text NULL CHECK (length(btrim(motivo)) BETWEEN 1 AND 500),
        respondido_por uuid NULL REFERENCES ${quem} (id),
        respondido_em timestamptz NULL,
        CONSTRAINT ${tabela}_resposta_completa
          CHECK (num_nulls(aprovado, respondido_por, respondido_em) IN (0, 3)),
        CONSTRAINT ${tabela}_motivo_da_rejeicao
          CHECK ((aprovado IS FALSE) = (motivo IS NOT NULL))`;

/**
 * Os documentos de um fechamento, na ordem do caminho (RN-48 a RN-50): uma linha por fechamento em
 * cada tabela. Reaberta a OS, eles continuam com o fechamento antigo, como histórico. O `id` do
 * relatório e do RST muda a cada envio e a cada resposta, e quem age sobre um deles diz qual viu.
 * Quem age pelo fornecedor é a conta, que não tem pessoa ligada.
 */
export class DocumentosDoPeriodo1766480000000 implements MigrationInterface {
  name = 'DocumentosDoPeriodo1766480000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // O PDF do relatório não é guardado: as horas e o valor saem do fechamento, que não muda.
    // `identificacao` guarda o número, o processo SEI e a unidade da OS de quando o relatório foi
    // disponibilizado: ela ainda pode ser editada.
    await queryRunner.query(`
      CREATE TABLE relatorios_horas (
        fechamento_id uuid PRIMARY KEY REFERENCES fechamentos (id),
        id uuid NOT NULL DEFAULT gen_random_uuid(),
        identificacao jsonb NOT NULL,
        disponibilizado_por uuid NOT NULL REFERENCES pessoas (id),
        disponibilizado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
        ${resposta('relatorios_horas', 'usuarios')}
      )`);

    // O RST é o arquivo do fornecedor, de até 10 MB.
    await queryRunner.query(`
      CREATE TABLE relatorios_servicos (
        fechamento_id uuid PRIMARY KEY REFERENCES fechamentos (id),
        id uuid NOT NULL DEFAULT gen_random_uuid(),
        arquivo text NOT NULL CHECK (length(btrim(arquivo)) BETWEEN 1 AND 200),
        conteudo bytea NOT NULL CHECK (octet_length(conteudo) BETWEEN 1 AND 10485760),
        enviado_por uuid NOT NULL REFERENCES usuarios (id),
        enviado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
        ${resposta('relatorios_servicos', 'pessoas')}
      )`);

    // `versao` conta por OS e período, para o termo do fechamento seguinte não repetir o número.
    // Horas e valor não se repetem aqui; vêm do fechamento. A `identificacao` é a da emissão.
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
        assinado_por uuid NULL REFERENCES pessoas (id),
        assinado_em timestamptz NULL,
        CONSTRAINT termos_aceite_assinatura_completa
          CHECK (num_nulls(assinado_por, assinado_em) IN (0, 2))
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DROP TABLE IF EXISTS termos_aceite, relatorios_servicos, relatorios_horas',
    );
  }
}
