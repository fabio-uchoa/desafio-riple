import { DataSource } from 'typeorm';

const TABELAS = [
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
];

export async function limparBanco(ds: DataSource): Promise<void> {
  await ds.query(
    `TRUNCATE ${TABELAS.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`,
  );
}
