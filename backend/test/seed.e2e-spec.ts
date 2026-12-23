import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { semearComOrdens } from '../src/database/seed.js';
import { AprovacaoService } from '../src/apontamentos/aprovacao.service.js';
import type { PessoaAgindo } from '../src/apontamentos/pessoa-agindo.js';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';

describe('Dados de exemplo (e2e)', () => {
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

  it('semear cria a cadeia de exemplo', async () => {
    await semearComOrdens(ds);

    const itens = await ds.query(
      `SELECT count(*)::int AS n FROM itens_contrato i
         JOIN contratos c ON c.id = i.contrato_id WHERE c.numero = $1`,
      ['0001'],
    );
    expect(itens[0].n).toBe(3);

    const gama = await ds.query(
      `SELECT count(*)::int AS n FROM itens_contrato i
         JOIN contratos c ON c.id = i.contrato_id WHERE c.numero = $1`,
      ['0003'],
    );
    expect(gama[0].n).toBe(2);

    const fornecedores = await ds.query(
      `SELECT count(*)::int AS n FROM fornecedores WHERE ativo`,
    );
    expect(fornecedores[0].n).toBe(2);

    const esps = await ds.query(
      `SELECT count(*)::int AS n FROM projetos_esps pe
         JOIN projetos p ON p.id = pe.projeto_id WHERE p.codigo = $1`,
      ['PRJ-001'],
    );
    expect(esps[0].n).toBe(2);

    const esps2 = await ds.query(
      `SELECT count(*)::int AS n FROM projetos_esps pe
         JOIN projetos p ON p.id = pe.projeto_id WHERE p.codigo = $1`,
      ['PRJ-002'],
    );
    expect(esps2[0].n).toBe(1);

    const soma = await ds.query(
      `SELECT sum(valor_total)::text AS total FROM esps`,
    );
    expect(soma[0].total).toBe('370000.00');
  });

  async function resumo() {
    const q = async (sql: string) => (await ds.query(sql)) as never[];
    return {
      os: await q(`SELECT count(*)::int AS n FROM ordens_servico`),
      situacoes: await q(
        `SELECT situacao, count(*)::int AS n FROM ordens_servico GROUP BY situacao ORDER BY situacao`,
      ),
      esps: await q(
        `SELECT numero, valor_comprometido::text AS v FROM esps ORDER BY numero`,
      ),
      alocacoes: await q(`SELECT count(*)::int AS n FROM alocacoes`),
      fornecedores: await q(`SELECT count(*)::int AS n FROM fornecedores`),
    };
  }

  it('semear cria as seis OS pelas regras da API', async () => {
    await semearComOrdens(ds);
    const r = await resumo();
    expect(r.os).toEqual([{ n: 6 }]);
    expect(r.situacoes).toEqual([
      { situacao: 'ativa', n: 3 },
      { situacao: 'cancelada', n: 1 },
      { situacao: 'concluida', n: 1 },
      { situacao: 'suspensa', n: 1 },
    ]);
    expect(r.esps).toEqual([
      { numero: 'ESP-001', v: '33380.00' },
      { numero: 'ESP-002', v: '0.00' },
      { numero: 'ESP-003', v: '48900.00' },
    ]);
    expect(r.alocacoes).toEqual([{ n: 3 }]);
  });

  it('semear é idempotente', async () => {
    await semearComOrdens(ds);
    const primeira = await resumo();
    await semearComOrdens(ds);

    expect(await resumo()).toEqual(primeira);
    expect(primeira.fornecedores).toEqual([{ n: 3 }]);
  });

  it('papéis das pessoas', async () => {
    await semearComOrdens(ds);
    const linhas: { nome: string; papel: string }[] = await ds.query(
      `SELECT nome, papel FROM pessoas ORDER BY nome`,
    );
    expect(linhas).toEqual([
      { nome: 'Administrador de Teste', papel: 'gestor' },
      { nome: 'Ana Souza', papel: 'gestor' },
      { nome: 'Bruno Lima', papel: 'alocada' },
      { nome: 'Carla Dias', papel: 'alocada' },
      { nome: 'Diego Alves', papel: 'gestor' },
    ]);
  });

  async function pessoa(nome: string): Promise<PessoaAgindo> {
    const l: PessoaAgindo[] = await ds.query(
      `SELECT id, nome, unidade_id AS "unidadeId" FROM pessoas WHERE nome = $1`,
      [nome],
    );
    return l[0];
  }

  async function situacoes(nome: string) {
    const l: { situacao: string; n: number }[] = await ds.query(
      `SELECT a.situacao, count(*)::int AS n FROM apontamentos a
         JOIN pessoas p ON p.id = a.pessoa_id
        WHERE p.nome = $1 GROUP BY a.situacao ORDER BY a.situacao`,
      [nome],
    );
    return Object.fromEntries(l.map((x) => [x.situacao, x.n]));
  }

  it('situações dos lançamentos', async () => {
    await semearComOrdens(ds);
    expect(await situacoes('Carla Dias')).toEqual({
      aprovado: 10,
      pendente: 2,
      recusado: 1,
    });
    expect(await situacoes('Bruno Lima')).toEqual({ aprovado: 1, pendente: 3 });
  });

  it('todos os lançamentos de exemplo têm horário', async () => {
    await semearComOrdens(ds);
    const [{ n }] = await ds.query(
      `SELECT count(*)::int AS n FROM apontamentos
        WHERE hora_entrada IS NULL OR hora_saida IS NULL`,
    );
    expect(n).toBe(0);
    const [{ bruno }] = await ds.query(
      `SELECT sum(a.minutos)::int AS bruno FROM apontamentos a
         JOIN pessoas p ON p.id = a.pessoa_id WHERE p.nome = 'Bruno Lima'`,
    );
    expect(bruno).toBe(1770);
  });

  it('a OS 2/2026 fica com 96.000000 consumidas', async () => {
    await semearComOrdens(ds);
    const l: { c: string }[] = await ds.query(
      `SELECT sum(c.minutos / 60.0)::numeric(15,6)::text AS c
         FROM consumo_itens_os c
         JOIN itens_os io ON io.id = c.item_os_id
         JOIN ordens_servico o ON o.id = io.os_id
        WHERE o.numero = '2/2026'`,
    );
    expect(l[0].c).toBe('96.000000');
  });

  it('Ana vê 5 pendentes e Diego nenhum', async () => {
    await semearComOrdens(ds);
    const servico = new AprovacaoService(ds);
    const fila = async (nome: string) =>
      (await servico.fila(await pessoa(nome), { situacao: 'pendente' }))
        .lancamentos;
    expect(await fila('Ana Souza')).toHaveLength(5);
    expect(await fila('Diego Alves')).toHaveLength(0);
  });

  it('os períodos vão de 21 a 20, sem buraco, e cobrem 2026', async () => {
    await semearComOrdens(ds);
    const [r] = await ds.query(
      `SELECT count(*)::int AS n,
              to_char(min(inicio), 'YYYY-MM-DD') AS inicio,
              to_char(max(fim), 'YYYY-MM-DD') AS fim,
              sum(fim - inicio + 1)::int = max(fim) - min(inicio) + 1 AS "semBuraco"
         FROM periodos`,
    );
    expect(r).toEqual({
      n: 13,
      inicio: '2025-12-21',
      fim: '2027-01-20',
      semBuraco: true,
    });
  });

  it('o seed roda duas vezes seguidas sem erro', async () => {
    await semearComOrdens(ds);
    await semearComOrdens(ds);
    expect(await situacoes('Carla Dias')).toEqual({
      aprovado: 10,
      pendente: 2,
      recusado: 1,
    });
  });
});
