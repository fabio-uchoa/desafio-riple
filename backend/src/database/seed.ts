import { DataSource } from 'typeorm';
import { OrdensServicoService } from '../ordens-servico/ordens-servico.service.js';
import type { EntradaOs } from '../ordens-servico/dto.js';
import { ApontamentosService } from '../apontamentos/apontamentos.service.js';
import { AprovacaoService } from '../apontamentos/aprovacao.service.js';
import {
  lerPessoaAgindo,
  type Lancador,
  type PessoaAgindo,
} from '../apontamentos/pessoa-agindo.js';
import { semearPeriodos } from './periodos.js';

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

type Linha = { id: string };

// Limpa e insere sempre o mesmo conjunto fictício (sem OS). Rodar duas vezes dá o mesmo resultado.
export async function semear(ds: DataSource): Promise<void> {
  await semearCadeia(ds);
}

// Cadeia + as seis OS de exemplo, criadas depois que a transação da cadeia foi confirmada.
export async function semearComOrdens(ds: DataSource): Promise<void> {
  const ids = await semearCadeia(ds);
  await semearOrdens(ds, ids);
  await semearApontamentos(ds);
}

interface IdsCadeia {
  unidade: string;
  projetos: Record<string, string>;
  esps: Record<string, string>;
  contratos: Record<string, string>;
  itens: Record<string, Record<string, string>>;
  pessoas: Record<string, string>;
}

async function semearCadeia(ds: DataSource): Promise<IdsCadeia> {
  return ds.transaction(async (m) => {
    const id = async (sql: string, params: unknown[]): Promise<string> => {
      const linhas: Linha[] = await m.query(`${sql} RETURNING id`, params);
      return linhas[0].id;
    };

    await m.query(
      `TRUNCATE ${TABELAS.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`,
    );
    await semearPeriodos(m);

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

    const pessoas: [string, string, string, string][] = [
      ['Ana Souza', 'ana.souza@exemplo.test', diretoriaTi, 'gestor'],
      ['Bruno Lima', 'bruno.lima@exemplo.test', gerencia, 'alocada'],
      ['Carla Dias', 'carla.dias@exemplo.test', coordenadoria, 'alocada'],
      ['Diego Alves', 'diego.alves@exemplo.test', diretoriaAdm, 'gestor'],
      ['Administrador de Teste', 'admin@exemplo.test', diretoriaTi, 'gestor'],
    ];
    const idsPessoas: Record<string, string> = {};
    for (const [nome, email, unidade, papel] of pessoas) {
      idsPessoas[nome] = await id(
        'INSERT INTO pessoas (nome, email, unidade_id, papel) VALUES ($1, $2, $3, $4)',
        [nome, email, unidade, papel],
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
    const gama = await id(
      'INSERT INTO fornecedores (cnpj, razao_social, ativo) VALUES ($1, $2, $3)',
      ['33333333000133', 'Gama Tecnologia Ltda', true],
    );

    const novoContrato = (
      numero: string,
      fornecedor: string,
      inicio = '2026-01-01',
      fim = '2027-12-31',
    ) =>
      id(
        `INSERT INTO contratos (numero, fornecedor_id, vigencia_inicio, vigencia_fim)
         VALUES ($1, $2, $3, $4)`,
        [numero, fornecedor, inicio, fim],
      );
    const contrato1 = await novoContrato('0001', alfa);
    const contrato2 = await novoContrato('0002', beta);
    const contrato3 = await novoContrato(
      '0003',
      gama,
      '2026-03-01',
      '2028-02-28',
    );

    const itens: [string, string, string, string][] = [
      [contrato1, 'Analista de Sistemas', '1000', '100.00'],
      [contrato1, 'Desenvolvedor', '2000', '80.00'],
      [contrato1, 'Gerente de Projetos', '500', '150.00'],
      [contrato2, 'Suporte', '100', '50.00'],
      [contrato3, 'Desenvolvedor', '1500', '85.00'],
      [contrato3, 'Gerente de Projetos', '300', '160.00'],
    ];
    const idsItens: Record<string, Record<string, string>> = {};
    for (const [contrato, perfil, horas, valor] of itens) {
      (idsItens[contrato] ??= {})[perfil] = await id(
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
    const esp3 = await id(
      'INSERT INTO esps (numero, cliente_id, valor_total) VALUES ($1, $2, $3)',
      ['ESP-003', cliente, '120000.00'],
    );

    const novoProjeto = (codigo: string, nome: string) =>
      id(
        `INSERT INTO projetos (codigo, nome, permite_apontamento_sem_os)
         VALUES ($1, $2, $3)`,
        [codigo, nome, false],
      );
    const projeto1 = await novoProjeto('PRJ-001', 'Portal de Serviços');
    const projeto2 = await novoProjeto('PRJ-002', 'Sistema de Protocolo');
    for (const [projeto, esp] of [
      [projeto1, esp1],
      [projeto1, esp2],
      [projeto2, esp3],
    ]) {
      await m.query(
        'INSERT INTO projetos_esps (projeto_id, esp_id) VALUES ($1, $2)',
        [projeto, esp],
      );
    }

    return {
      unidade: gerencia,
      projetos: { 'PRJ-001': projeto1, 'PRJ-002': projeto2 },
      esps: { 'ESP-001': esp1, 'ESP-002': esp2, 'ESP-003': esp3 },
      contratos: { '0001': contrato1, '0002': contrato2, '0003': contrato3 },
      itens: {
        '0001': idsItens[contrato1],
        '0002': idsItens[contrato2],
        '0003': idsItens[contrato3],
      },
      pessoas: idsPessoas,
    };
  });
}

interface ModeloOs {
  numero: string;
  projeto: string;
  esp: string;
  contrato: string;
  sei: string;
  inicio: string;
  fim: string;
  itens: [string, number][];
  alocar?: [string, string][];
  depois?: 'cancelada' | 'concluida' | 'suspensa';
}

const ORDENS: ModeloOs[] = [
  {
    numero: '1/2026',
    projeto: 'PRJ-001',
    esp: 'ESP-001',
    contrato: '0001',
    sei: '359.00000001/2026-01',
    inicio: '2026-01-01',
    fim: '2026-06-30',
    itens: [
      ['Analista de Sistemas', 100],
      ['Desenvolvedor', 40],
    ],
    depois: 'cancelada',
  },
  {
    numero: '2/2026',
    projeto: 'PRJ-001',
    esp: 'ESP-001',
    contrato: '0001',
    sei: '359.00000002/2026-02',
    inicio: '2026-02-01',
    fim: '2026-12-31',
    itens: [
      ['Analista de Sistemas', 120],
      ['Desenvolvedor', 7.25],
    ],
    alocar: [['Analista de Sistemas', 'Carla Dias']],
  },
  {
    numero: '3/2026',
    projeto: 'PRJ-002',
    esp: 'ESP-003',
    contrato: '0003',
    sei: '359.00000003/2026-03',
    inicio: '2026-04-01',
    fim: '2027-03-31',
    itens: [['Desenvolvedor', 200]],
    alocar: [['Desenvolvedor', 'Bruno Lima']],
  },
  {
    numero: '4/2026',
    projeto: 'PRJ-001',
    esp: 'ESP-001',
    contrato: '0001',
    sei: '359.00000004/2026-04',
    inicio: '2026-03-01',
    fim: '2026-10-31',
    itens: [['Desenvolvedor', 160]],
    depois: 'concluida',
  },
  {
    numero: '5/2026',
    projeto: 'PRJ-001',
    esp: 'ESP-001',
    contrato: '0001',
    sei: '359.00000005/2026-05',
    inicio: '2026-06-01',
    fim: '2027-06-30',
    itens: [['Analista de Sistemas', 80]],
    depois: 'suspensa',
  },
  {
    numero: '6/2026',
    projeto: 'PRJ-002',
    esp: 'ESP-003',
    contrato: '0003',
    sei: '359.00000006/2026-06',
    inicio: '2026-09-01',
    fim: '2027-08-31',
    itens: [
      ['Desenvolvedor', 300],
      ['Gerente de Projetos', 40],
    ],
    alocar: [['Desenvolvedor', 'Bruno Lima']],
  },
];

// As OS passam pelo serviço da API: compromisso da ESP, histórico e regras ficam coerentes.
async function semearOrdens(ds: DataSource, ids: IdsCadeia): Promise<void> {
  const servico = new OrdensServicoService(ds);
  for (const o of ORDENS) {
    const entrada: EntradaOs = {
      numero: o.numero,
      processoSei: o.sei,
      contratoId: ids.contratos[o.contrato],
      projetoId: ids.projetos[o.projeto],
      espId: ids.esps[o.esp],
      unidadeId: ids.unidade,
      vigenciaInicio: o.inicio,
      vigenciaFim: o.fim,
      itens: o.itens.map(([perfil, horas]) => ({
        itemContratoId: ids.itens[o.contrato][perfil],
        horas,
      })),
    };
    const { id: osId } = await servico.criar(entrada);
    for (const [perfil, pessoa] of o.alocar ?? []) {
      const linhas: { id: string }[] = await ds.query(
        'SELECT id FROM itens_os WHERE os_id = $1 AND item_contrato_id = $2',
        [osId, ids.itens[o.contrato][perfil]],
      );
      await servico.alocar(osId, linhas[0].id, ids.pessoas[pessoa]);
    }
    if (o.depois) await servico.mudarSituacao(osId, o.depois);
  }
}

const ATIVIDADES_CARLA = [
  'Ajuste no relatório de horas',
  'Correção de validação no formulário',
  'Levantamento de requisitos da tela de consulta',
  'Revisão do modelo de dados',
  'Testes de regressão do cadastro',
  'Documentação do fluxo de aprovação',
];

async function pessoaAgindo(
  ds: DataSource,
  nome: string,
): Promise<PessoaAgindo> {
  const [{ id }]: Linha[] = await ds.query(
    'SELECT id FROM pessoas WHERE nome = $1',
    [nome],
  );
  return (await lerPessoaAgindo(ds, id))!;
}

async function itemDaOs(
  ds: DataSource,
  numero: string,
  perfil: string,
): Promise<string> {
  const linhas: Linha[] = await ds.query(
    `SELECT io.id FROM itens_os io
       JOIN ordens_servico o ON o.id = io.os_id
       JOIN itens_contrato ic ON ic.id = io.item_contrato_id
      WHERE o.numero = $1 AND ic.perfil = $2`,
    [numero, perfil],
  );
  return linhas[0].id;
}

/** Cada pessoa dos exemplos lança as próprias horas. */
const propria = (p: PessoaAgindo): Lancador => ({ dono: p, quem: p });

const nuncaAlterado = (id: string) => ({ id, versao: 0 });

// Lançamentos de exemplo nas três situações, pelos mesmos serviços da API.
async function semearApontamentos(ds: DataSource): Promise<void> {
  const lancamentos = new ApontamentosService(ds);
  const aprovacao = new AprovacaoService(ds);
  const ana = await pessoaAgindo(ds, 'Ana Souza');
  const carla = await pessoaAgindo(ds, 'Carla Dias');
  const bruno = await pessoaAgindo(ds, 'Bruno Lima');

  // Carla: 12 dias úteis de 8 h (08:00 às 17:00, menos o almoço), de 30/11 a 15/12/2026.
  const analista = await itemDaOs(ds, '2/2026', 'Analista de Sistemas');
  const dias = [
    '2026-11-30',
    '2026-12-01',
    '2026-12-02',
    '2026-12-03',
    '2026-12-04',
    '2026-12-07',
    '2026-12-08',
    '2026-12-09',
    '2026-12-10',
    '2026-12-11',
    '2026-12-14',
    '2026-12-15',
  ];
  const idsCarla: string[] = [];
  for (const [i, data] of dias.entries()) {
    const { id } = await lancamentos.lancar(propria(carla), {
      itemOsId: analista,
      data,
      entrada: '08:00',
      saida: '17:00',
      atividade: ATIVIDADES_CARLA[i % ATIVIDADES_CARLA.length],
    });
    idsCarla.push(id);
  }
  await aprovacao.aprovar(ana, idsCarla.slice(0, 10).map(nuncaAlterado));
  const recusado = await lancamentos.lancar(propria(carla), {
    itemOsId: analista,
    data: '2026-12-16',
    entrada: '08:00',
    saida: '12:00',
    atividade: 'Ajustes diversos',
  });
  await aprovacao.recusar(ana, recusado.id, {
    motivo: 'Falta detalhar a atividade.',
    versao: 0,
  });

  // Bruno: um aprovado e três pendentes, em duas OS.
  const dev3 = await itemDaOs(ds, '3/2026', 'Desenvolvedor');
  const dev6 = await itemDaOs(ds, '6/2026', 'Desenvolvedor');
  const aprovado = await lancamentos.lancar(propria(bruno), {
    itemOsId: dev3,
    data: '2026-12-14',
    entrada: '09:00',
    saida: '18:00',
    atividade: 'Implementação da consulta de protocolos',
  });
  await aprovacao.aprovar(ana, [nuncaAlterado(aprovado.id)]);
  await lancamentos.lancar(propria(bruno), {
    itemOsId: dev3,
    data: '2026-12-15',
    entrada: '09:00',
    saida: '18:00',
    atividade: 'Correção de erro na busca por número',
  });
  await lancamentos.lancar(propria(bruno), {
    itemOsId: dev3,
    data: '2026-12-16',
    entrada: '08:00',
    saida: '15:30',
    atividade: 'Testes automatizados do cadastro',
  });
  await lancamentos.lancar(propria(bruno), {
    itemOsId: dev6,
    data: '2026-12-17',
    entrada: '08:00',
    saida: '16:00',
    atividade: 'Ajuste de layout na tela inicial',
  });
}
