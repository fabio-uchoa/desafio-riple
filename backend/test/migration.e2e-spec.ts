import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';

const TABELAS = [
  'unidades',
  'pessoas',
  'fornecedores',
  'contratos',
  'itens_contrato',
  'clientes',
  'esps',
  'projetos',
  'projetos_esps',
  'ordens_servico',
  'itens_os',
  'alocacoes',
  'esp_movimentacoes',
];

describe('Migration da cadeia (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;

  beforeAll(async () => {
    app = await criarApp();
    ds = app.get(DataSource);
  });

  beforeEach(async () => {
    await limparBanco(ds);
  });

  afterAll(async () => {
    await app.close();
  });

  it('cria as tabelas da cadeia', async () => {
    const linhas: { table_name: string }[] = await ds.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    const nomes = linhas.map((l) => l.table_name);
    expect(nomes).toEqual(expect.arrayContaining(TABELAS));
  });

  it('recusa número de OS fora do formato', async () => {
    const [{ id: unidade }] = await ds.query(
      `INSERT INTO unidades (nome, tipo) VALUES ('Diretoria Teste', 'diretoria') RETURNING id`,
    );
    const [{ id: fornecedor }] = await ds.query(
      `INSERT INTO fornecedores (cnpj, razao_social) VALUES ('11111111000111', 'Fornecedor Fictício') RETURNING id`,
    );
    const [{ id: contrato }] = await ds.query(
      `INSERT INTO contratos (numero, fornecedor_id, vigencia_inicio, vigencia_fim)
       VALUES ('10/2026', $1, '2026-01-01', '2026-12-31') RETURNING id`,
      [fornecedor],
    );
    const [{ id: cliente }] = await ds.query(
      `INSERT INTO clientes (nome) VALUES ('Cliente Fictício') RETURNING id`,
    );
    const [{ id: esp }] = await ds.query(
      `INSERT INTO esps (numero, cliente_id, valor_total) VALUES ('ESP-1', $1, 1000) RETURNING id`,
      [cliente],
    );
    const [{ id: projeto }] = await ds.query(
      `INSERT INTO projetos (codigo, nome) VALUES ('PRJ-1', 'Projeto Fictício') RETURNING id`,
    );

    await expect(
      ds.query(
        `INSERT INTO ordens_servico
           (numero, processo_sei, contrato_id, projeto_id, esp_id, unidade_id, vigencia_inicio, vigencia_fim)
         VALUES ('12-2026', '359.00000001/2026-11', $1, $2, $3, $4, '2026-02-01', '2026-06-30')`,
        [contrato, projeto, esp, unidade],
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });
});
