import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { semearComOrdens } from '../src/database/seed.js';
import type { Usuario } from '../src/acesso/usuarios.repositorio.js';
import { DocumentosService } from '../src/documentos/documentos.service.js';
import { GeradorDePdf } from '../src/documentos/pdf.js';
import {
  abrirSessao,
  abrirSessaoDoAdmin,
  comoAdmin,
} from './helpers/acesso.js';
import { comCookie } from './helpers/apontamentos.js';
import { criarApp } from './helpers/app.js';
import { limparBanco } from './helpers/banco.js';
import { fecharOs2 } from './helpers/fechamento.js';
import { paginasDe, textoDoPdf } from './helpers/pdf.js';

const INEXISTENTE = '00000000-0000-4000-8000-000000000000';
const MOTIVO = 'A Carla esqueceu de lançar o dia 10.';
const DATA = expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/);

/** O que o gestor preenche; horas e valor não estão aqui, porque vêm do fechamento. */
const CAMPOS = {
  tipo: 'total',
  dataEmissao: '2026-12-23',
  dataEntrega: '2026-12-20',
  objeto: 'Análise e desenvolvimento do Portal de Serviços.',
  entregas: 'Telas de cadastro e de consulta.\nDuas APIs de integração.',
  indiceAtraso: null as string | null,
  local: 'São Paulo',
};

describe('Documentos do período (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let ana: string;
  let diego: string;
  let carla: string;
  let alfa: string;
  let gama: string;
  let dezembro: string;
  let os2: string;
  let os3: string;

  beforeAll(async () => {
    app = await criarApp();
    ds = app.get(DataSource);
  });
  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await limparBanco(ds);
    await semearComOrdens(ds);
    ana = await contaDa('Ana Souza', 'gestor');
    diego = await contaDa('Diego Alves', 'gestor');
    carla = await contaDa('Carla Dias', 'ate');
    alfa = await contaDo('Alfa Sistemas Ltda');
    gama = await contaDo('Gama Tecnologia Ltda');
    dezembro = await um(`SELECT id FROM periodos WHERE fim = '2026-12-20'`);
    os2 = await osDe('2/2026');
    os3 = await osDe('3/2026');
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function um(sql: string, params: unknown[] = []): Promise<string> {
    const linhas: { id: string }[] = await ds.query(sql, params);
    return linhas[0].id;
  }
  const osDe = (numero: string) =>
    um('SELECT id FROM ordens_servico WHERE numero = $1', [numero]);
  async function contaDa(nome: string, perfil: 'gestor' | 'ate') {
    const pessoaId = await um('SELECT id FROM pessoas WHERE nome = $1', [nome]);
    return (await abrirSessao(ds, [perfil], { pessoaId })).cookie;
  }
  async function contaDo(razaoSocial: string): Promise<string> {
    const fornecedorId = await um(
      'SELECT id FROM fornecedores WHERE razao_social = $1',
      [razaoSocial],
    );
    return (await abrirSessao(ds, ['gestor_fornecedor'], { fornecedorId }))
      .cookie;
  }

  const fechar = () =>
    fecharOs2(app, { gestor: ana, periodo: dezembro, os: os2 });
  const doGestor = (rota: string, os = os2) =>
    `/api/fechamento/${dezembro}/ordens/${os}/${rota}`;
  const doFornecedor = (rota: string, os = os2) =>
    `/api/fornecedor/periodos/${dezembro}/ordens/${os}/${rota}`;
  const get = (rota: string, quem = ana): request.Test =>
    comCookie(app, quem).get(rota);
  const emitir = (
    fechamentoId: string,
    mudanca: Record<string, unknown> = {},
    quem = ana,
  ): request.Test =>
    comCookie(app, quem)
      .put(doGestor('termo'))
      .send({ ...CAMPOS, fechamentoId, versao: 0, ...mudanca });
  const receber = (versao: number, quem = alfa): request.Test =>
    comCookie(app, quem)
      .put(doFornecedor('termo/recebimento'))
      .send({ versao });
  const desfazer = (quem = alfa): request.Test =>
    comCookie(app, quem).delete(doFornecedor('termo/recebimento'));
  const reabrir = (fechamentoId: string): request.Test =>
    comCookie(app, ana)
      .post(doGestor('reabrir'))
      .send({ fechamentoId, justificativa: MOTIVO });
  const recusa = (res: request.Response) => [res.status, res.body.codigo];
  const linhaDo = async (rota: string, quem: string) =>
    (await get(rota, quem).query({ periodo: dezembro }).expect(200)).body
      .ordens[0];

  /** Baixa o arquivo e devolve o texto que foi para dentro dele. */
  async function baixar(rota: string, quem = ana) {
    const gerar = vi.spyOn(app.get(GeradorDePdf), 'gerar');
    const res = await get(rota, quem).responseType('blob').expect(200);
    const texto = textoDoPdf(gerar.mock.calls.at(-1)![0]);
    return { res, texto };
  }
  const semHora = (texto: string) =>
    texto.replace(/gerado em .*/, 'gerado em ...');

  describe('relatório de horas', () => {
    it('só existe com a OS fechada no período', async () => {
      for (const [rota, quem] of [
        [doGestor('documentos'), ana],
        [doGestor('relatorio-de-horas'), ana],
        [doGestor('termo'), ana],
        [doFornecedor('relatorio-de-horas'), alfa],
        [doFornecedor('termo'), alfa],
      ]) {
        expect(recusa(await get(rota, quem))).toEqual([422, 'FE_NAO_FECHADO']);
      }
    });

    it('sai em PDF, com as horas por perfil e por pessoa e os totais do fechamento', async () => {
      await fechar();
      const { res, texto } = await baixar(doGestor('relatorio-de-horas'));
      expect(res.headers['content-type']).toBe('application/pdf');
      expect(res.headers['content-disposition']).toBe(
        'attachment; filename="relatorio-de-horas-2026-12-os-2-2026.pdf"',
      );
      expect(res.body.subarray(0, 5).toString()).toBe('%PDF-');
      expect(paginasDe(res.body)).toBe(1);
      for (const trecho of [
        'Relatório de horas',
        'OS 2/2026, dezembro de 2026',
        '21/11/2026 a 20/12/2026',
        'Alfa Sistemas Ltda',
        'PRJ-001 Portal de Serviços',
        'Analista de Sistemas',
        'Carla Dias',
        'R$ 100,00',
        '96:00',
        'R$ 9.600,00',
      ]) {
        expect(texto).toContain(trecho);
      }
      expect(texto).toMatch(/Ana Souza, em \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}/);
    });

    it('é o mesmo para o fornecedor da OS', async () => {
      await fechar();
      const daAna = await baixar(doGestor('relatorio-de-horas'));
      const daAlfa = await baixar(doFornecedor('relatorio-de-horas'), alfa);
      expect(semHora(daAlfa.texto)).toBe(semHora(daAna.texto));
    });

    it('usa o preço do fechamento, mesmo que o da OS mude depois', async () => {
      await fechar();
      await ds.query(
        'UPDATE itens_os SET valor_unitario = 999 WHERE os_id = $1',
        [os2],
      );
      const { texto } = await baixar(doGestor('relatorio-de-horas'));
      expect(texto).toContain('R$ 9.600,00');
      expect(texto).not.toContain('999');
    });
  });

  describe('termo de aceite', () => {
    it('a tela recebe os dados da OS, os números do fechamento e as sugestões', async () => {
      const id = await fechar();
      const { body } = await get(doGestor('documentos')).expect(200);
      expect(body).toEqual({
        os: { id: os2, numero: '2/2026' },
        periodo: {
          id: dezembro,
          nome: 'dezembro de 2026',
          inicio: '2026-11-21',
          fim: '2026-12-20',
        },
        projeto: 'PRJ-001 Portal de Serviços',
        cliente: expect.any(String),
        contrato: expect.any(String),
        fornecedor: 'Alfa Sistemas Ltda',
        unidade: expect.any(String),
        processoSei: expect.stringMatching(/^359\./),
        fechamento: {
          id,
          minutos: 5760,
          valor: '9600.00',
          por: 'Ana Souza',
          em: DATA,
          hora: expect.stringMatching(/^\d{2}:\d{2}$/),
        },
        termo: null,
        sugestao: {
          tipo: 'total',
          dataEmissao: DATA,
          dataEntrega: '2026-12-20',
          objeto:
            'Serviços técnicos do projeto PRJ-001 Portal de Serviços, prestados por Alfa Sistemas Ltda.',
          entregas:
            'Horas de Analista de Sistemas no projeto PRJ-001 Portal de Serviços, conforme o relatório de horas do período.',
          indiceAtraso: null,
          local: 'São Paulo',
        },
      });
    });

    it('leva as horas e o valor do fechamento, mesmo que o pedido traga outros', async () => {
      const id = await fechar();
      expect(recusa(await get(doGestor('termo')))).toEqual([
        422,
        'TA_NAO_EMITIDO',
      ]);
      const { body } = await emitir(id, {
        minutos: 9999,
        valor: '1.00',
      }).expect(200);
      expect(body).toEqual({ versao: 1 });

      const { res, texto } = await baixar(doGestor('termo'));
      expect(res.headers['content-disposition']).toBe(
        'attachment; filename="termo-de-aceite-2026-12-os-2-2026.pdf"',
      );
      expect(res.body.subarray(0, 5).toString()).toBe('%PDF-');
      for (const trecho of [
        'Termo de aceite',
        'Aceite total',
        CAMPOS.objeto,
        CAMPOS.entregas,
        '96:00',
        'R$ 9.600,00',
        'São Paulo, 23 de dezembro de 2026',
        'Ana Souza',
      ]) {
        expect(texto).toContain(trecho);
      }
    });

    it('o gestor corrige, e a versão velha não apaga a nova', async () => {
      const id = await fechar();
      await emitir(id).expect(200);
      const { body } = await emitir(id, {
        versao: 1,
        tipo: 'parcial',
        indiceAtraso: '12.5',
        local: 'Campinas',
      }).expect(200);
      expect(body).toEqual({ versao: 2 });
      expect(recusa(await emitir(id, { versao: 1 }))).toEqual([
        422,
        'TA_ALTERADO_AGORA',
      ]);

      const { termo } = (await get(doGestor('documentos')).expect(200)).body;
      expect(termo).toEqual({
        ...CAMPOS,
        tipo: 'parcial',
        indiceAtraso: '12.50',
        local: 'Campinas',
        versao: 2,
        emitidoPor: 'Ana Souza',
        emitidoEm: DATA,
        recebidoPor: null,
        recebidoEm: null,
        recebidoHora: null,
      });
    });

    it('sai com os dados da OS de quando foi emitido, mesmo que ela seja editada depois', async () => {
      const id = await fechar();
      await emitir(id).expect(200);
      await receber(1).expect(204);
      const recebido = await baixar(doFornecedor('termo'), alfa);
      await ds.query(
        `UPDATE ordens_servico SET numero = '99/2026', processo_sei = '359.99999999/2026-99'
          WHERE id = $1`,
        [os2],
      );
      const depois = await baixar(doFornecedor('termo'), alfa);
      expect(semHora(depois.texto)).toBe(semHora(recebido.texto));

      await desfazer().expect(204);
      await emitir(id, { versao: 1 }).expect(200);
      const corrigido = await baixar(doGestor('termo'));
      expect(corrigido.texto).toContain('OS 99/2026');
      expect(corrigido.texto).toContain('359.99999999/2026-99');
    });

    it('objeto e entregas têm pelo menos 20 caracteres, sem contar as pontas', async () => {
      const id = await fechar();
      for (const campo of ['objeto', 'entregas']) {
        const res = await emitir(id, { [campo]: `  ${'x'.repeat(19)}  ` });
        expect(recusa(res)).toEqual([422, 'TA_TEXTO_CURTO']);
        await emitir(id, { [campo]: '' }).expect(422);
      }
      await emitir(id, { objeto: 'x'.repeat(20) }).expect(200);
    });

    it.each([
      ['tipo', 'provisorio'],
      ['indiceAtraso', '100.01'],
      ['indiceAtraso', '-1'],
      ['indiceAtraso', '1.234'],
      ['dataEntrega', '2026-02-30'],
      ['dataEmissao', ''],
      ['local', '   '],
      ['objeto', 'x'.repeat(2001)],
      ['versao', -1],
    ])('recusa %s com "%s"', async (campo, valor) => {
      const id = await fechar();
      expect(recusa(await emitir(id, { [campo]: valor }))).toEqual([
        400,
        'ENTRADA_INVALIDA',
      ]);
    });

    it.each([
      ['objeto', '→'],
      ['entregas', '\uF0B7'],
      ['local', '😀'],
    ])(
      'recusa em %s o símbolo "%s", que o PDF não desenha',
      async (campo, simbolo) => {
        const id = await fechar();
        const res = await emitir(id, {
          [campo]: `Cadastro ${simbolo} consulta do portal`,
        });
        expect(recusa(res)).toEqual([422, 'TA_SIMBOLO']);
        expect(res.body.mensagem).toContain(`“${simbolo}”`);
      },
    );

    it('guarda o texto como ele sai no PDF, sem espaço estranho nem caractere invisível', async () => {
      const id = await fechar();
      await emitir(id, {
        entregas:
          'Telas:\r\n•\tManutenc\u0327a\u0303o do\u00A0portal\u200B de serviços',
      }).expect(200);
      const { termo } = (await get(doGestor('documentos')).expect(200)).body;
      expect(termo.entregas).toBe('Telas:\n• Manutenção do portal de serviços');
    });

    it('só vale para o fechamento que a tela mostrou', async () => {
      const velho = await fechar();
      await reabrir(velho).expect(200);
      expect(recusa(await emitir(velho))).toEqual([422, 'FE_NAO_FECHADO']);
      const novo = await fechar();
      expect(recusa(await emitir(velho))).toEqual([422, 'FE_ALTERADO_AGORA']);
      await emitir(novo).expect(200);
    });

    it('ao reabrir, o termo fica no histórico e o fechamento novo pede outro', async () => {
      const id = await fechar();
      await emitir(id).expect(200);
      await receber(1).expect(204);
      await reabrir(id).expect(200);
      expect(recusa(await get(doFornecedor('termo'), alfa))).toEqual([
        422,
        'FE_NAO_FECHADO',
      ]);
      await fechar();
      const { termo } = (await get(doGestor('documentos')).expect(200)).body;
      expect(termo).toBeNull();
      const { body } = await get(
        `/api/fechamento/${dezembro}/ordens/${os2}`,
      ).expect(200);
      expect(body.historico).toMatchObject([
        { id, termo: { emitidoEm: DATA, recebidoEm: DATA } },
      ]);
    });

    it('dois gestores ao mesmo tempo: só um emite', async () => {
      const id = await fechar();
      const respostas = await Promise.all([
        emitir(id, { local: 'Santos' }),
        emitir(id, { local: 'Campinas' }),
      ]);
      const resultados = respostas.map(recusa);
      expect(resultados).toContainEqual([200, undefined]);
      expect(resultados).toContainEqual([422, 'TA_ALTERADO_AGORA']);
    });

    it('emitir e reabrir ao mesmo tempo: nenhum termo fica valendo', async () => {
      const id = await fechar();
      const [emissao, reabertura] = await Promise.all([
        emitir(id),
        reabrir(id),
      ]);
      expect(reabertura.status).toBe(200);
      expect([
        [200, undefined],
        [422, 'FE_NAO_FECHADO'],
      ]).toContainEqual(recusa(emissao));
      await fechar();
      const { termo } = (await get(doGestor('documentos')).expect(200)).body;
      expect(termo).toBeNull();
    });
  });

  describe('recebimento pelo fornecedor', () => {
    it('confirma, e os dois lados veem quem recebeu e quando', async () => {
      const id = await fechar();
      expect(recusa(await get(doFornecedor('termo'), alfa))).toEqual([
        422,
        'TA_NAO_EMITIDO',
      ]);
      expect(recusa(await receber(1))).toEqual([422, 'TA_NAO_EMITIDO']);
      expect(
        (await linhaDo('/api/fornecedor/periodos', alfa)).termo,
      ).toBeNull();

      await emitir(id).expect(200);
      const emitido = {
        versao: 1,
        emitidoEm: DATA,
        recebidoPor: null,
        recebidoEm: null,
      };
      expect((await linhaDo('/api/fornecedor/periodos', alfa)).termo).toEqual(
        emitido,
      );
      await baixar(doFornecedor('termo'), alfa);

      await receber(1).expect(204);
      const recebido = {
        ...emitido,
        recebidoPor: 'Conta de teste',
        recebidoEm: DATA,
      };
      expect((await linhaDo('/api/fornecedor/periodos', alfa)).termo).toEqual(
        recebido,
      );
      expect((await linhaDo('/api/fechamento', ana)).fechamento.termo).toEqual(
        recebido,
      );
      const { texto } = await baixar(doGestor('termo'));
      expect(texto).toMatch(
        /Conta de teste, Alfa Sistemas Ltda, em \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}/,
      );
    });

    it('confirmar outra vez não troca quem confirmou', async () => {
      const id = await fechar();
      await emitir(id).expect(200);
      await receber(1).expect(204);
      const [antes] = await ds.query('SELECT * FROM termos_aceite');
      await receber(1, await contaDo('Alfa Sistemas Ltda')).expect(204);
      expect(await ds.query('SELECT * FROM termos_aceite')).toEqual([antes]);
    });

    it('só confirma a versão que viu', async () => {
      const id = await fechar();
      await emitir(id).expect(200);
      await emitir(id, { versao: 1, tipo: 'parcial' }).expect(200);
      expect(recusa(await receber(1))).toEqual([422, 'TA_ALTERADO_AGORA']);
      await receber(2).expect(204);
    });

    it('fechada de novo, a versão continua, e a tela velha não confirma o termo novo', async () => {
      const velho = await fechar();
      await emitir(velho).expect(200);
      await reabrir(velho).expect(200);
      const { body } = await emitir(await fechar()).expect(200);
      expect(body).toEqual({ versao: 2 });
      expect(recusa(await receber(1))).toEqual([422, 'TA_ALTERADO_AGORA']);
      await receber(2).expect(204);
    });

    it('se a OS é reaberta no mesmo instante, o termo que deixou de valer não muda', async () => {
      const documentos = app.get(DocumentosService);
      const id = await fechar();
      await emitir(id).expect(200);
      await receber(1).expect(204);
      await reabrir(id).expect(200);
      const [antes] = await ds.query('SELECT * FROM termos_aceite');
      // O pedido chegou com a OS fechada, e a reabertura terminou antes de ele gravar.
      await documentos.desfazerRecebimento(id);
      await expect(
        documentos.receber({ id: antes.recebido_por } as Usuario, id, 1),
      ).rejects.toMatchObject({ response: { codigo: 'FE_NAO_FECHADO' } });
      expect(await ds.query('SELECT * FROM termos_aceite')).toEqual([antes]);
    });

    it('recebido, o termo não muda; desfeita a confirmação, volta a mudar', async () => {
      const id = await fechar();
      await emitir(id).expect(200);
      await receber(1).expect(204);
      expect(recusa(await emitir(id, { versao: 1 }))).toEqual([
        422,
        'TA_RECEBIDO',
      ]);
      await desfazer().expect(204);
      await desfazer().expect(204);
      expect(
        (await linhaDo('/api/fornecedor/periodos', alfa)).termo.recebidoEm,
      ).toBeNull();
      await emitir(id, { versao: 1 }).expect(200);
    });
  });

  describe('quem pode', () => {
    it('o gestor de outra unidade não vê nem emite', async () => {
      const id = await fechar();
      for (const rota of ['documentos', 'relatorio-de-horas', 'termo']) {
        expect(recusa(await get(doGestor(rota), diego))).toEqual([
          422,
          'FE_FORA_DA_UNIDADE',
        ]);
      }
      expect(recusa(await emitir(id, {}, diego))).toEqual([
        422,
        'FE_FORA_DA_UNIDADE',
      ]);
    });

    it('para outro fornecedor, a OS responde como a que não existe', async () => {
      const id = await fechar();
      await emitir(id).expect(200);
      for (const rota of ['relatorio-de-horas', 'termo']) {
        await get(doFornecedor(rota), gama).expect(404);
        await get(doFornecedor(rota, INEXISTENTE), gama).expect(404);
      }
      await receber(1, gama).expect(404);
      await receber(1).expect(204);
      await desfazer(gama).expect(404);
      expect(
        (await linhaDo('/api/fornecedor/periodos', alfa)).termo.recebidoEm,
      ).not.toBeNull();
    });

    it('cada rota é de um perfil só', async () => {
      const id = await fechar();
      await emitir(id).expect(200);
      await abrirSessaoDoAdmin(ds);
      const gestor = [
        ['get', doGestor('documentos')],
        ['get', doGestor('relatorio-de-horas')],
        ['get', doGestor('termo')],
        ['put', doGestor('termo')],
      ];
      const fornecedor = [
        ['get', doFornecedor('relatorio-de-horas')],
        ['get', doFornecedor('termo')],
        ['put', doFornecedor('termo/recebimento')],
        ['delete', doFornecedor('termo/recebimento')],
      ];
      const chamar = (http: ReturnType<typeof comCookie>, rota: string[]) =>
        http[rota[0] as 'get'](rota[1]);
      for (const rota of [...gestor, ...fornecedor]) {
        await chamar(request.agent(app.getHttpServer()), rota).expect(401);
        await chamar(comoAdmin(app), rota).expect(403);
        await chamar(comCookie(app, carla), rota).expect(403);
      }
      for (const rota of gestor) {
        await chamar(comCookie(app, alfa), rota).expect(403);
      }
      for (const rota of fornecedor) {
        await chamar(comCookie(app, ana), rota).expect(403);
      }
    });

    it('OS e período que não existem respondem 404', async () => {
      await get(doGestor('documentos', INEXISTENTE)).expect(404);
      await get(doGestor('termo', INEXISTENTE)).expect(404);
      await get(doGestor('documentos', 'abc')).expect(400);
      expect(recusa(await get(doGestor('documentos', os3)))).toEqual([
        422,
        'FE_NAO_FECHADO',
      ]);
    });
  });
});
