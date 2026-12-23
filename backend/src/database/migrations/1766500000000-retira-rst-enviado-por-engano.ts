import { MigrationInterface, QueryRunner } from 'typeorm';

/** O fechamento, já reaberto, que recebeu no site um arquivo pessoal no lugar do RST. */
const FECHAMENTO = 'c869a173-6632-432a-98c3-5e9d894ee040';

/** Uma página em branco: a tabela guarda o RST de todo fechamento que chegou a essa etapa. */
const PDF_EM_BRANCO = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj
trailer<</Root 1 0 R>>
%%EOF
`;

/** Apaga do banco o conteúdo e o nome do arquivo. Em qualquer outro banco, não acha nada. */
export class RetiraRstEnviadoPorEngano1766500000000 implements MigrationInterface {
  name = 'RetiraRstEnviadoPorEngano1766500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE relatorios_servicos
          SET arquivo = 'arquivo-retirado.pdf', conteudo = $2
        WHERE fechamento_id = $1`,
      [FECHAMENTO, Buffer.from(PDF_EM_BRANCO, 'latin1')],
    );
  }

  async down(): Promise<void> {
    // Sem volta, de propósito.
  }
}
