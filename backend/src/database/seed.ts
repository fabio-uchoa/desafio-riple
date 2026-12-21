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

type Linha = { id: string };

// Limpa e insere sempre o mesmo conjunto fictício. Rodar duas vezes dá o mesmo resultado.
export async function semear(ds: DataSource): Promise<void> {
  await ds.transaction(async (m) => {
    const id = async (sql: string, params: unknown[]): Promise<string> => {
      const linhas: Linha[] = await m.query(`${sql} RETURNING id`, params);
      return linhas[0].id;
    };

    await m.query(
      `TRUNCATE ${TABELAS.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`,
    );

    const novaUnidade = (nome: string, tipo: string, mae: string | null) =>
      id(
        'INSERT INTO unidades (nome, tipo, unidade_mae_id) VALUES ($1, $2, $3)',
        [nome, tipo, mae],
      );
    const diretoriaTi = await novaUnidade(
      'Diretoria de Tecnologia',
      'diretoria',
      null,
    );
    const gerencia = await novaUnidade(
      'Gerência de Sistemas',
      'gerencia',
      diretoriaTi,
    );
    const coordenadoria = await novaUnidade(
      'Coordenadoria de Apoio',
      'coordenadoria',
      gerencia,
    );
    const diretoriaAdm = await novaUnidade(
      'Diretoria Administrativa',
      'diretoria',
      null,
    );

    const pessoas: [string, string, string][] = [
      ['Ana Souza', 'ana.souza@exemplo.test', diretoriaTi],
      ['Bruno Lima', 'bruno.lima@exemplo.test', gerencia],
      ['Carla Dias', 'carla.dias@exemplo.test', coordenadoria],
      ['Diego Alves', 'diego.alves@exemplo.test', diretoriaAdm],
    ];
    for (const [nome, email, unidade] of pessoas) {
      await m.query(
        'INSERT INTO pessoas (nome, email, unidade_id) VALUES ($1, $2, $3)',
        [nome, email, unidade],
      );
    }

    const alfa = await id(
      'INSERT INTO fornecedores (cnpj, razao_social, ativo) VALUES ($1, $2, $3)',
      ['11111111000111', 'Alfa Sistemas Ltda', true],
    );
    const beta = await id(
      'INSERT INTO fornecedores (cnpj, razao_social, ativo) VALUES ($1, $2, $3)',
      ['22222222000122', 'Beta Serviços Ltda', false],
    );

    const novoContrato = (numero: string, fornecedor: string) =>
      id(
        `INSERT INTO contratos (numero, fornecedor_id, vigencia_inicio, vigencia_fim)
         VALUES ($1, $2, '2026-01-01', '2027-12-31')`,
        [numero, fornecedor],
      );
    const contrato1 = await novoContrato('0001', alfa);
    const contrato2 = await novoContrato('0002', beta);

    const itens: [string, string, string, string][] = [
      [contrato1, 'Analista de Sistemas', '1000', '100.00'],
      [contrato1, 'Desenvolvedor', '2000', '80.00'],
      [contrato1, 'Gerente de Projetos', '500', '150.00'],
      [contrato2, 'Suporte', '100', '50.00'],
    ];
    for (const [contrato, perfil, horas, valor] of itens) {
      await m.query(
        `INSERT INTO itens_contrato (contrato_id, perfil, horas, valor_unitario)
         VALUES ($1, $2, $3, $4)`,
        [contrato, perfil, horas, valor],
      );
    }

    const cliente = await id('INSERT INTO clientes (nome) VALUES ($1)', [
      'Secretaria Exemplo',
    ]);
    const esp1 = await id(
      'INSERT INTO esps (numero, cliente_id, valor_total) VALUES ($1, $2, $3)',
      ['ESP-001', cliente, '200000.00'],
    );
    const esp2 = await id(
      'INSERT INTO esps (numero, cliente_id, valor_total) VALUES ($1, $2, $3)',
      ['ESP-002', cliente, '50000.00'],
    );

    const projeto = await id(
      `INSERT INTO projetos (codigo, nome, permite_apontamento_sem_os)
       VALUES ($1, $2, $3)`,
      ['PRJ-001', 'Portal de Serviços', false],
    );
    for (const esp of [esp1, esp2]) {
      await m.query(
        'INSERT INTO projetos_esps (projeto_id, esp_id) VALUES ($1, $2)',
        [projeto, esp],
      );
    }
  });
}
