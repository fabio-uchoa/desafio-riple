import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { abrirSessao } from './helpers/acesso.js';
import { criarApp } from './helpers/app.js';
import { inserirApontamento } from './helpers/apontamentos.js';
import { PapeisDeExemplo1766440000000 } from '../src/database/migrations/1766440000000-papeis-de-exemplo.js';
import { PeriodosFechados1766490000000 } from '../src/database/migrations/1766490000000-periodos-fechados.js';
import { RetiraRstEnviadoPorEngano1766500000000 } from '../src/database/migrations/1766500000000-retira-rst-enviado-por-engano.js';
import { SaidaNoDiaSeguinte1766520000000 } from '../src/database/migrations/1766520000000-saida-no-dia-seguinte.js';
import { LancadoPorOutraPessoa1766530000000 } from '../src/database/migrations/1766530000000-lancado-por-outra-pessoa.js';
import { AlmocoDoDia1766510000000 } from '../src/database/migrations/1766510000000-almoco-do-dia.js';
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

  describe('apontamentos', () => {
    async function cenario(): Promise<{
      pessoa: string;
      gestor: string;
      item: string;
      outroItem: string;
    }> {
      const [{ id: unidade }] = await ds.query(
        `INSERT INTO unidades (nome, tipo) VALUES ('Diretoria Teste', 'diretoria') RETURNING id`,
      );
      const [{ id: pessoa }] = await ds.query(
        `INSERT INTO pessoas (nome, email, unidade_id) VALUES ('Pessoa Teste', 'p@exemplo.test', $1) RETURNING id`,
        [unidade],
      );
      const [{ id: gestor }] = await ds.query(
        `INSERT INTO pessoas (nome, email, unidade_id, papel) VALUES ('Gestora Teste', 'g@exemplo.test', $1, 'gestor') RETURNING id`,
        [unidade],
      );
      const [{ id: fornecedor }] = await ds.query(
        `INSERT INTO fornecedores (cnpj, razao_social) VALUES ('11111111000111', 'Fornecedor Fictício') RETURNING id`,
      );
      const [{ id: contrato }] = await ds.query(
        `INSERT INTO contratos (numero, fornecedor_id, vigencia_inicio, vigencia_fim)
         VALUES ('10/2026', $1, '2026-01-01', '2026-12-31') RETURNING id`,
        [fornecedor],
      );
      const itensContrato: string[] = [];
      for (const perfil of ['Analista', 'Tester']) {
        const [{ id }] = await ds.query(
          `INSERT INTO itens_contrato (contrato_id, perfil, horas, valor_unitario)
           VALUES ($1, $2, 100, 50) RETURNING id`,
          [contrato, perfil],
        );
        itensContrato.push(id);
      }
      const [{ id: cliente }] = await ds.query(
        `INSERT INTO clientes (nome) VALUES ('Cliente Fictício') RETURNING id`,
      );
      const [{ id: esp }] = await ds.query(
        `INSERT INTO esps (numero, cliente_id, valor_total) VALUES ('ESP-1', $1, 100000) RETURNING id`,
        [cliente],
      );
      const [{ id: projeto }] = await ds.query(
        `INSERT INTO projetos (codigo, nome) VALUES ('PRJ-1', 'Projeto Fictício') RETURNING id`,
      );
      const [{ id: os }] = await ds.query(
        `INSERT INTO ordens_servico
           (numero, processo_sei, contrato_id, projeto_id, esp_id, unidade_id, vigencia_inicio, vigencia_fim)
         VALUES ('12/2026', '359.00000001/2026-11', $1, $2, $3, $4, '2026-02-01', '2026-06-30') RETURNING id`,
        [contrato, projeto, esp, unidade],
      );
      const itens: string[] = [];
      for (const ic of itensContrato) {
        const [{ id }] = await ds.query(
          `INSERT INTO itens_os (os_id, item_contrato_id, horas, valor_unitario)
           VALUES ($1, $2, 40, 50) RETURNING id`,
          [os, ic],
        );
        itens.push(id);
      }
      return { pessoa, gestor, item: itens[0], outroItem: itens[1] };
    }

    it('aceita um apontamento válido', async () => {
      const c = await cenario();
      const id = await inserirApontamento(ds, {
        pessoaId: c.pessoa,
        itemOsId: c.item,
        data: '2026-03-10',
        minutos: 90,
      });
      expect(id).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('recusa minutos 0 e 1201', async () => {
      const c = await cenario();
      for (const minutos of [0, 1201]) {
        await expect(
          inserirApontamento(ds, {
            pessoaId: c.pessoa,
            itemOsId: c.item,
            data: '2026-03-10',
            minutos,
          }),
        ).rejects.toMatchObject({ code: '23514' });
      }
    });

    describe('entrada e saída', () => {
      it.each([
        ['08:00', '17:00', 480],
        ['08:00', '14:00', 360],
        ['08:00', '14:01', 301],
        [undefined, undefined, 90],
      ])('aceita %s às %s com %i minutos', async (entrada, saida, minutos) => {
        const c = await cenario();
        const id = await inserirApontamento(ds, {
          pessoaId: c.pessoa,
          itemOsId: c.item,
          data: '2026-03-10',
          minutos,
          entrada,
          saida,
        });
        expect(id).toMatch(/^[0-9a-f-]{36}$/);
      });

      it.each([
        ['mais de 1 h de almoço', '08:00', '17:00', 479],
        ['minutos além do horário', '08:00', '14:00', 361],
        ['saída antes da entrada', '17:00', '08:00', 480],
        ['só a entrada', '08:00', undefined, 60],
        ['só a saída', undefined, '09:00', 60],
      ])('recusa %s', async (_caso, entrada, saida, minutos) => {
        const c = await cenario();
        await expect(
          inserirApontamento(ds, {
            pessoaId: c.pessoa,
            itemOsId: c.item,
            data: '2026-03-10',
            minutos,
            entrada,
            saida,
          }),
        ).rejects.toMatchObject({ code: '23514' });
      });
    });

    it('o almoço gravado confere com o horário e com os minutos', async () => {
      const c = await cenario();
      const id = await inserirApontamento(ds, {
        pessoaId: c.pessoa,
        itemOsId: c.item,
        data: '2026-03-10',
        entrada: '08:00',
        saida: '17:00',
        minutos: 480,
      });
      await expect(
        ds.query('UPDATE apontamentos SET almoco_minutos = 0 WHERE id = $1', [
          id,
        ]),
      ).rejects.toMatchObject({ code: '23514' });
    });

    it('num banco já em uso, o almoço descontado antes é o que fica gravado', async () => {
      const c = await cenario();
      const base = { pessoaId: c.pessoa, itemOsId: c.item, data: '2026-03-10' };
      await inserirApontamento(ds, {
        ...base,
        entrada: '08:00',
        saida: '17:00',
        minutos: 480,
      });
      await inserirApontamento(ds, {
        ...base,
        entrada: '17:00',
        saida: '18:00',
        minutos: 60,
      });
      await inserirApontamento(ds, { ...base, minutos: 90 });
      const minutos = () =>
        ds.query('SELECT minutos FROM apontamentos ORDER BY minutos');
      const antes = await minutos();
      const qr = ds.createQueryRunner();
      const migration = new AlmocoDoDia1766510000000();
      // A mais nova é desfeita antes, como na linha de comando.
      const maisNova = new SaidaNoDiaSeguinte1766520000000();
      try {
        await maisNova.down(qr);
        await migration.down(qr);
        await migration.up(qr);
        await maisNova.up(qr);
      } finally {
        await qr.release();
      }
      expect(await minutos()).toEqual(antes);
      expect(
        await ds.query(
          'SELECT minutos, almoco_minutos AS almoco FROM apontamentos ORDER BY minutos',
        ),
      ).toEqual([
        { minutos: 60, almoco: 0 },
        { minutos: 90, almoco: 0 },
        { minutos: 480, almoco: 60 },
      ]);
    });

    it('desfazer a saída no dia seguinte tira só o horário que vira o dia', async () => {
      const c = await cenario();
      const base = { pessoaId: c.pessoa, itemOsId: c.item, data: '2026-03-10' };
      await inserirApontamento(ds, {
        ...base,
        entrada: '08:00',
        saida: '10:00',
        minutos: 120,
      });
      await inserirApontamento(ds, {
        ...base,
        entrada: '22:00',
        saida: '02:00',
        minutos: 240,
      });
      const lancados = () =>
        ds.query(
          'SELECT hora_entrada AS entrada, hora_saida AS saida, minutos FROM apontamentos ORDER BY minutos',
        );
      const qr = ds.createQueryRunner();
      const migration = new SaidaNoDiaSeguinte1766520000000();
      try {
        await migration.down(qr);
        expect(await lancados()).toEqual([
          { entrada: '08:00:00', saida: '10:00:00', minutos: 120 },
          { entrada: null, saida: null, minutos: 240 },
        ]);
      } finally {
        await migration.up(qr);
        await qr.release();
      }
    });

    it('desfazer e refazer o registro de quem lançou mantém os lançamentos', async () => {
      const c = await cenario();
      const id = await inserirApontamento(ds, {
        pessoaId: c.pessoa,
        itemOsId: c.item,
        data: '2026-03-10',
        minutos: 90,
      });
      const lancadoPor = (quem: string) =>
        ds.query('UPDATE apontamentos SET lancado_por = $1 WHERE id = $2', [
          quem,
          id,
        ]);
      await lancadoPor(c.gestor);
      const qr = ds.createQueryRunner();
      const migration = new LancadoPorOutraPessoa1766530000000();
      try {
        await migration.down(qr);
      } finally {
        await migration.up(qr);
        await qr.release();
      }
      expect(
        await ds.query('SELECT id, minutos, lancado_por FROM apontamentos'),
      ).toEqual([{ id, minutos: 90, lancado_por: null }]);
      // Voltou com a trava: a própria pessoa fica nula, e não com o nome dela.
      await expect(lancadoPor(c.pessoa)).rejects.toThrow(
        /apontamentos_lancado_por_outra_pessoa/,
      );
    });

    it('recusa recusado sem motivo', async () => {
      const c = await cenario();
      await expect(
        ds.query(
          `INSERT INTO apontamentos
             (pessoa_id, item_os_id, data, minutos, atividade, situacao, decidido_por, decidido_em)
           VALUES ($1, $2, '2026-03-10', 60, 'Atividade', 'recusado', $3, now())`,
          [c.pessoa, c.item, c.gestor],
        ),
      ).rejects.toMatchObject({ code: '23514' });
    });

    it('recusa aprovado sem decidido_por', async () => {
      const c = await cenario();
      await expect(
        ds.query(
          `INSERT INTO apontamentos
             (pessoa_id, item_os_id, data, minutos, atividade, situacao)
           VALUES ($1, $2, '2026-03-10', 60, 'Atividade', 'aprovado')`,
          [c.pessoa, c.item],
        ),
      ).rejects.toMatchObject({ code: '23514' });
    });

    it('recusa aprovado com decidido_em e sem decidido_por', async () => {
      const c = await cenario();
      await expect(
        ds.query(
          `INSERT INTO apontamentos
             (pessoa_id, item_os_id, data, minutos, atividade, situacao, decidido_em)
           VALUES ($1, $2, '2026-03-10', 60, 'Atividade', 'aprovado', now())`,
          [c.pessoa, c.item],
        ),
      ).rejects.toMatchObject({ code: '23514' });
    });

    it('a view soma pendente e aprovado e ignora recusado', async () => {
      const c = await cenario();
      const base = { pessoaId: c.pessoa, itemOsId: c.item, data: '2026-03-10' };
      await inserirApontamento(ds, { ...base, minutos: 60 });
      await inserirApontamento(ds, {
        ...base,
        minutos: 30,
        situacao: 'aprovado',
        decididoPor: c.gestor,
      });
      await inserirApontamento(ds, {
        ...base,
        minutos: 120,
        situacao: 'recusado',
        decididoPor: c.gestor,
      });

      const linhas: { item_os_id: string; minutos: string }[] = await ds.query(
        `SELECT item_os_id, minutos FROM consumo_itens_os`,
      );
      const porItem = Object.fromEntries(
        linhas.map((l) => [l.item_os_id, Number(l.minutos)]),
      );
      expect(porItem[c.item]).toBe(90);
      expect(porItem[c.outroItem]).toBe(0);
    });

    describe('fechamento', () => {
      const periodo = async (inicio: string, fim: string): Promise<string> =>
        (
          await ds.query(
            'INSERT INTO periodos (inicio, fim) VALUES ($1, $2) RETURNING id',
            [inicio, fim],
          )
        )[0].id;
      const fechamento = async (p: string, gestor: string): Promise<string> =>
        (
          await ds.query(
            `INSERT INTO fechamentos (periodo_id, os_id, fechado_por, minutos, valor)
             SELECT $1, id, $2, 0, 0 FROM ordens_servico RETURNING id`,
            [p, gestor],
          )
        )[0].id;

      it('períodos encostam, mas não se sobrepõem nem terminam antes de começar', async () => {
        await periodo('2026-02-21', '2026-03-20');
        await periodo('2026-03-21', '2026-04-20');
        await expect(periodo('2026-04-20', '2026-05-20')).rejects.toMatchObject(
          { code: '23P01' },
        );
        await expect(periodo('2026-06-20', '2026-06-01')).rejects.toMatchObject(
          { code: '23514' },
        );
      });

      it('retira só o arquivo do fechamento marcado', async () => {
        const { gestor } = await cenario();
        const { usuarioId } = await abrirSessao(ds, ['gestor_fornecedor']);
        const outro = await fechamento(
          await periodo('2026-02-21', '2026-03-20'),
          gestor,
        );
        await ds.query(
          `INSERT INTO fechamentos (id, periodo_id, os_id, fechado_por, minutos, valor)
           SELECT $1, $2, id, $3, 0, 0 FROM ordens_servico`,
          [
            'c869a173-6632-432a-98c3-5e9d894ee040',
            await periodo('2026-03-21', '2026-04-20'),
            gestor,
          ],
        );
        await ds.query(
          `INSERT INTO relatorios_servicos (fechamento_id, arquivo, conteudo, enviado_por)
           SELECT id, 'original.pdf', $1, $2 FROM fechamentos`,
          [Buffer.from('%PDF-original'), usuarioId],
        );
        const qr = ds.createQueryRunner();
        try {
          await new RetiraRstEnviadoPorEngano1766500000000().up(qr);
        } finally {
          await qr.release();
        }
        const linhas: { id: string; arquivo: string; original: boolean }[] =
          await ds.query(
            `SELECT fechamento_id AS id, arquivo,
                    position('original'::bytea IN conteudo) > 0 AS original
               FROM relatorios_servicos ORDER BY arquivo`,
          );
        expect(linhas).toEqual([
          {
            id: 'c869a173-6632-432a-98c3-5e9d894ee040',
            arquivo: 'arquivo-retirado.pdf',
            original: false,
          },
          { id: outro, arquivo: 'original.pdf', original: true },
        ]);
      });

      it('um só fechamento em vigor por OS e período', async () => {
        const { gestor } = await cenario();
        const p = await periodo('2026-02-21', '2026-03-20');
        await fechamento(p, gestor);
        await expect(fechamento(p, gestor)).rejects.toMatchObject({
          code: '23505',
        });
      });

      describe('documentos', () => {
        let gestor: string;
        let conta: string;
        let f: string;
        const RESPONDIDO = '2026-03-22T12:00:00Z';

        beforeEach(async () => {
          gestor = (await cenario()).gestor;
          f = await fechamento(
            await periodo('2026-02-21', '2026-03-20'),
            gestor,
          );
          conta = (await abrirSessao(ds, ['gestor_fornecedor'])).usuarioId;
        });

        const inserir = (tabela: string, linha: Record<string, unknown>) => {
          const nomes = Object.keys(linha);
          return ds.query(
            `INSERT INTO ${tabela} (${nomes.join(', ')})
             VALUES (${nomes.map((_, i) => `$${i + 1}`).join(', ')})`,
            Object.values(linha),
          );
        };
        /** As recusas do banco, uma mudança por vez, e depois a linha que vale, uma por fechamento. */
        async function conferir(
          tabela: string,
          linha: Record<string, unknown>,
          invalidas: Record<string, unknown>[],
          valida: Record<string, unknown>,
        ) {
          for (const mudanca of invalidas) {
            await expect(
              inserir(tabela, { ...linha, ...mudanca }),
              JSON.stringify(mudanca),
            ).rejects.toMatchObject({ code: '23514' });
          }
          await inserir(tabela, { ...linha, ...valida });
          await expect(inserir(tabela, linha)).rejects.toMatchObject({
            code: '23505',
          });
        }
        /** A resposta vem inteira, e o motivo só acompanha a rejeição. */
        const respostas = (quem: string) => {
          const respondida = {
            respondido_por: quem,
            respondido_em: RESPONDIDO,
          };
          return {
            invalidas: [
              { aprovado: true },
              respondida,
              { motivo: 'Faltam horas.' },
              { ...respondida, aprovado: false },
              { ...respondida, aprovado: false, motivo: '  ' },
              { ...respondida, aprovado: true, motivo: 'Tudo certo.' },
            ],
            valida: { ...respondida, aprovado: false, motivo: 'Faltam horas.' },
          };
        };

        it('o relatório de horas é um por fechamento, com a resposta inteira', async () => {
          const { invalidas, valida } = respostas(conta);
          await conferir(
            'relatorios_horas',
            {
              fechamento_id: f,
              identificacao: '{}',
              disponibilizado_por: gestor,
            },
            invalidas,
            valida,
          );
        });

        it('o RST é um por fechamento, com arquivo e com a resposta inteira', async () => {
          const { invalidas, valida } = respostas(gestor);
          await conferir(
            'relatorios_servicos',
            {
              fechamento_id: f,
              arquivo: 'RST.pdf',
              conteudo: Buffer.from('%PDF-'),
              enviado_por: conta,
            },
            [
              ...invalidas,
              { arquivo: ' ' },
              { arquivo: 'x'.repeat(201) },
              { conteudo: Buffer.alloc(0) },
              { conteudo: Buffer.alloc(10 * 1024 * 1024 + 1) },
            ],
            valida,
          );
        });

        it('o termo é um por fechamento, e a assinatura tem quem e quando', async () => {
          await conferir(
            'termos_aceite',
            {
              fechamento_id: f,
              versao: 1,
              identificacao: '{}',
              tipo: 'total',
              data_emissao: '2026-03-21',
              data_entrega: '2026-03-20',
              objeto: 'Objeto com vinte caracteres.',
              entregas: 'Entregas com vinte caracteres.',
              local: 'São Paulo',
              emitido_por: gestor,
            },
            [
              { versao: 0 },
              { tipo: 'provisorio' },
              { objeto: `${'x'.repeat(19)}     ` },
              { entregas: 'curto' },
              { indice_atraso: 100.01 },
              { local: ' ' },
              { assinado_em: RESPONDIDO },
              { assinado_por: gestor },
            ],
            { indice_atraso: 100 },
          );
        });
      });

      it('só o lançamento aprovado pode ter fechamento', async () => {
        const c = await cenario();
        const f = await fechamento(
          await periodo('2026-02-21', '2026-03-20'),
          c.gestor,
        );
        const base = { pessoaId: c.pessoa, itemOsId: c.item, minutos: 60 };
        const vincular = (id: string) =>
          ds.query('UPDATE apontamentos SET fechamento_id = $1 WHERE id = $2', [
            f,
            id,
          ]);
        const data = '2026-03-10';
        const pendente = await inserirApontamento(ds, { ...base, data });
        await expect(vincular(pendente)).rejects.toMatchObject({
          code: '23514',
        });
        await vincular(
          await inserirApontamento(ds, {
            ...base,
            data,
            situacao: 'aprovado',
            decididoPor: c.gestor,
          }),
        );
      });
    });

    it('papel aceita só gestor e alocada', async () => {
      const c = await cenario();
      const [{ papel }] = await ds.query(
        `SELECT papel FROM pessoas WHERE id = $1`,
        [c.pessoa],
      );
      expect(papel).toBe('alocada');
      await expect(
        ds.query(`UPDATE pessoas SET papel = 'chefe' WHERE id = $1`, [
          c.pessoa,
        ]),
      ).rejects.toMatchObject({ code: '23514' });
    });
  });

  describe('alterações de apontamento', () => {
    it('recusa justificativa com menos de 20 caracteres, sem contar as pontas', async () => {
      const [{ def }] = await ds.query(
        `SELECT string_agg(pg_get_constraintdef(oid), ' ') AS def FROM pg_constraint
          WHERE conrelid = 'apontamentos_alteracoes'::regclass AND contype = 'c'`,
      );
      expect(def).toContain('btrim(justificativa)');
      // O CHECK vale antes das chaves estrangeiras: ids quaisquer bastam.
      const inserir = (justificativa: string) =>
        ds.query(
          `INSERT INTO apontamentos_alteracoes
             (apontamento_id, alterado_por, justificativa, antes, depois)
           VALUES (gen_random_uuid(), gen_random_uuid(), $1, '{}', '{}')`,
          [justificativa],
        );
      await expect(inserir(`${'a'.repeat(19)}   `)).rejects.toMatchObject({
        code: '23514',
      });
      await expect(inserir('a'.repeat(20))).rejects.toMatchObject({
        code: '23503',
      });
    });
  });

  describe('exclusão de apontamento', () => {
    it('apagar um lançamento com alterações é barrado, e só o recusado pode ser marcado', async () => {
      const [{ acao }] = await ds.query(
        `SELECT confdeltype AS acao FROM pg_constraint
          WHERE conrelid = 'apontamentos_alteracoes'::regclass
            AND confrelid = 'apontamentos'::regclass`,
      );
      expect(acao).toBe('a');
      const [{ def }] = await ds.query(
        `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
          WHERE conname = 'apontamentos_excluido_recusado'`,
      );
      expect(def).toContain('recusado');
    });
  });

  it('num banco já em uso, a conta de administrador sem pessoa ganha uma no topo', async () => {
    const [{ id: topo }] = await ds.query(
      `INSERT INTO unidades (nome, tipo) VALUES ('Diretoria Teste', 'diretoria') RETURNING id`,
    );
    await ds.query(
      `INSERT INTO unidades (nome, tipo, unidade_mae_id) VALUES ('Gerência Teste', 'gerencia', $1)`,
      [topo],
    );
    const qr = ds.createQueryRunner();
    const migration = new PeriodosFechados1766490000000();
    try {
      await migration.down(qr);
      await migration.up(qr);
    } finally {
      await qr.release();
    }
    // `limparBanco` deixa uma conta de administrador, criada sem pessoa.
    expect(
      await ds.query(
        `SELECT p.nome, p.papel, p.unidade_id AS unidade
           FROM usuarios u JOIN pessoas p ON p.id = u.pessoa_id`,
      ),
    ).toEqual([{ nome: 'Conta de teste', papel: 'gestor', unidade: topo }]);
  });

  describe('papéis de exemplo', () => {
    async function pessoas(): Promise<Record<string, string>> {
      const [{ id: unidade }] = await ds.query(
        `INSERT INTO unidades (nome, tipo) VALUES ('Diretoria Teste', 'diretoria') RETURNING id`,
      );
      for (const [nome, email] of [
        ['Ana Souza', 'ana.souza@exemplo.test'],
        ['Diego Alves', 'diego.alves@exemplo.test'],
        ['Bruno Lima', 'bruno.lima@exemplo.test'],
      ]) {
        // Sem papel: a coluna assume o padrão, como num banco povoado antes dela.
        await ds.query(
          `INSERT INTO pessoas (nome, email, unidade_id) VALUES ($1, $2, $3)`,
          [nome, email, unidade],
        );
      }
      const linhas: { nome: string; papel: string }[] = await ds.query(
        'SELECT nome, papel FROM pessoas',
      );
      return Object.fromEntries(linhas.map((l) => [l.nome, l.papel]));
    }

    it('up promove os gestores de exemplo e down os devolve', async () => {
      expect(await pessoas()).toEqual({
        'Ana Souza': 'alocada',
        'Diego Alves': 'alocada',
        'Bruno Lima': 'alocada',
      });
      const migration = new PapeisDeExemplo1766440000000();
      const qr = ds.createQueryRunner();
      try {
        await migration.up(qr);
        const depois: { nome: string; papel: string }[] = await ds.query(
          'SELECT nome, papel FROM pessoas',
        );
        expect(
          Object.fromEntries(depois.map((l) => [l.nome, l.papel])),
        ).toEqual({
          'Ana Souza': 'gestor',
          'Diego Alves': 'gestor',
          'Bruno Lima': 'alocada',
        });
        await migration.down(qr);
        const volta: { papel: string }[] = await ds.query(
          'SELECT papel FROM pessoas',
        );
        expect(volta.every((l) => l.papel === 'alocada')).toBe(true);
      } finally {
        await qr.release();
      }
    });
  });
});
