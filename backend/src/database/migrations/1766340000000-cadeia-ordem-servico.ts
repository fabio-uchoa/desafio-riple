import { MigrationInterface, QueryRunner } from 'typeorm';

export class CadeiaOrdemServico1766340000000 implements MigrationInterface {
  name = 'CadeiaOrdemServico1766340000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE unidades (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        nome text NOT NULL,
        tipo text NOT NULL CHECK (tipo IN ('diretoria','superintendencia','gerencia','coordenadoria','assessoria','departamento','secao')),
        unidade_mae_id uuid NULL REFERENCES unidades (id)
      )`);
    await queryRunner.query(`
      CREATE TABLE pessoas (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        nome text NOT NULL,
        email text NOT NULL UNIQUE,
        unidade_id uuid NOT NULL REFERENCES unidades (id)
      )`);
    await queryRunner.query(`
      CREATE TABLE fornecedores (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        cnpj text NOT NULL UNIQUE CHECK (cnpj ~ '^\\d{14}$'),
        razao_social text NOT NULL,
        ativo boolean NOT NULL DEFAULT true
      )`);
    await queryRunner.query(`
      CREATE TABLE contratos (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        numero text NOT NULL UNIQUE,
        fornecedor_id uuid NOT NULL REFERENCES fornecedores (id),
        vigencia_inicio date NOT NULL,
        vigencia_fim date NOT NULL,
        CHECK (vigencia_fim >= vigencia_inicio)
      )`);
    await queryRunner.query(`
      CREATE TABLE itens_contrato (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        contrato_id uuid NOT NULL REFERENCES contratos (id),
        perfil text NOT NULL,
        horas numeric(15,6) NOT NULL CHECK (horas > 0),
        valor_unitario numeric(14,2) NOT NULL CHECK (valor_unitario >= 0)
      )`);
    await queryRunner.query(`
      CREATE TABLE clientes (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        nome text NOT NULL UNIQUE
      )`);
    await queryRunner.query(`
      CREATE TABLE esps (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        numero text NOT NULL UNIQUE,
        cliente_id uuid NOT NULL REFERENCES clientes (id),
        valor_total numeric(14,2) NOT NULL CHECK (valor_total >= 0),
        valor_comprometido numeric(14,2) NOT NULL DEFAULT 0 CHECK (valor_comprometido >= 0)
      )`);
    await queryRunner.query(`
      CREATE TABLE projetos (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        codigo text NOT NULL UNIQUE,
        nome text NOT NULL,
        permite_apontamento_sem_os boolean NOT NULL DEFAULT true
      )`);
    await queryRunner.query(`
      CREATE TABLE projetos_esps (
        projeto_id uuid NOT NULL REFERENCES projetos (id),
        esp_id uuid NOT NULL REFERENCES esps (id),
        criado_em timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (projeto_id, esp_id)
      )`);
    await queryRunner.query(`
      CREATE TABLE ordens_servico (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        numero text NOT NULL UNIQUE CHECK (numero ~ '^(0|[1-9][0-9]*)/[0-9]{4}$'),
        processo_sei text NOT NULL CHECK (processo_sei ~ '^359\\.\\d{8}/\\d{4}-\\d{2}$'),
        contrato_id uuid NOT NULL REFERENCES contratos (id),
        projeto_id uuid NOT NULL REFERENCES projetos (id),
        esp_id uuid NOT NULL REFERENCES esps (id),
        unidade_id uuid NOT NULL REFERENCES unidades (id),
        vigencia_inicio date NOT NULL,
        vigencia_fim date NOT NULL,
        situacao text NOT NULL DEFAULT 'ativa' CHECK (situacao IN ('ativa','suspensa','concluida','cancelada'))
      )`);
    await queryRunner.query(`
      CREATE TABLE itens_os (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        os_id uuid NOT NULL REFERENCES ordens_servico (id) ON DELETE CASCADE,
        item_contrato_id uuid NOT NULL REFERENCES itens_contrato (id),
        horas numeric(15,6) NOT NULL CHECK (horas > 0),
        valor_unitario numeric(14,2) NOT NULL,
        UNIQUE (os_id, item_contrato_id)
      )`);
    await queryRunner.query(`
      CREATE TABLE alocacoes (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        item_os_id uuid NOT NULL REFERENCES itens_os (id) ON DELETE CASCADE,
        pessoa_id uuid NOT NULL REFERENCES pessoas (id),
        UNIQUE (item_os_id, pessoa_id)
      )`);
    await queryRunner.query(`
      CREATE TABLE esp_movimentacoes (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        criado_em timestamptz NOT NULL DEFAULT now(),
        esp_id uuid NOT NULL REFERENCES esps (id),
        os_id uuid NULL REFERENCES ordens_servico (id),
        tipo text NOT NULL CHECK (tipo IN ('criacao_os','edicao_os','cancelamento_os')),
        valor numeric(14,2) NOT NULL,
        saldo_anterior numeric(14,2) NOT NULL,
        saldo_novo numeric(14,2) NOT NULL
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const t of [
      'esp_movimentacoes',
      'alocacoes',
      'itens_os',
      'ordens_servico',
      'projetos_esps',
      'projetos',
      'esps',
      'clientes',
      'itens_contrato',
      'contratos',
      'fornecedores',
      'pessoas',
      'unidades',
    ]) {
      await queryRunner.query(`DROP TABLE ${t}`);
    }
  }
}
