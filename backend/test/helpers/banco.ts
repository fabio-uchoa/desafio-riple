import { DataSource } from 'typeorm';
import { abrirSessaoDoAdmin } from './acesso.js';

const TABELAS = [
  'apontamentos_alteracoes',
  'apontamentos',
  'relatorios_horas',
  'relatorios_servicos',
  'termos_aceite',
  'fechamentos_itens',
  'fechamentos',
  'periodos_fechamentos',
  'periodos',
  'sessoes',
  'usuarios_perfis',
  'usuarios',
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
  if (ds.options.database !== 'riple_test') {
    throw new Error(
      `limparBanco só roda no banco riple_test (recebeu ${String(ds.options.database)})`,
    );
  }
  await ds.query(
    `TRUNCATE ${TABELAS.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`,
  );
  await abrirSessaoDoAdmin(ds);
}
