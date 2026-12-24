import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { semearComOrdens } from '../src/database/seed.js';
import type { Perfil } from '../src/acesso/permissoes.js';
import type { Usuario } from '../src/acesso/usuarios.repositorio.js';
import { PassosService } from '../src/documentos/passos.service.js';
import { GeradorDePdf } from '../src/documentos/pdf.js';
import type {
  Etapa,
  SituacaoDosDocumentos,
} from '../src/documentos/situacao.js';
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
const HORA = expect.stringMatching(/^\d{2}:\d{2}$/);
const UUID = expect.stringMatching(/^[0-9a-f-]{36}$/);

const APROVADO = { aprovado: true, motivo: '' };
const REJEITADO = { aprovado: false, motivo: 'Faltam as horas do dia 10.' };
const DEZ_MB = 10 * 1024 * 1024;
const RST = Buffer.from('%PDF-1.7\nServiços de dezembro.\n%%EOF\n');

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
  let chefe: string;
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
    chefe = await contaDa('Administrador de Teste', 'administrador');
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
  async function contaDa(nome: string, perfil: Perfil) {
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
  const postar = (rota: string, corpo: object, quem: string): request.Test =>
    comCookie(app, quem).post(rota).send(corpo);
  /** `relatorioId` é o relatório que estava na tela; nulo quando ainda não havia. */
  const disponibilizar = (
    fechamentoId: string,
    relatorioId: string | null = null,
    quem = ana,
  ) =>
    postar(
      doGestor('relatorio-de-horas/disponibilizar'),
      { fechamentoId, relatorioId },
      quem,
    );
  const responderRelatorio = (id: string, resposta = APROVADO, quem = alfa) =>
    postar(
      doFornecedor('relatorio-de-horas/responder'),
      { id, ...resposta },
      quem,
    );
  /** `rstId` é o RST que estava na tela; vazio quando ainda não havia. */
  const enviarRst = ({
    rstId = '',
    arquivo = RST,
    nome = 'Relatório de dezembro.pdf',
    quem = alfa,
  } = {}): request.Test =>
    comCookie(app, quem)
      .put(doFornecedor('rst'))
      .field('rstId', rstId)
      .attach('arquivo', arquivo, nome);
  const responderRst = (id: string, resposta = APROVADO, quem = ana) =>
    postar(doGestor('rst/responder'), { id, ...resposta }, quem);
  const assinar = (versao: number, quem = ana) =>
    postar(doGestor('termo/assinar'), { versao }, quem);
  const reabrir = (fechamentoId: string) =>
    postar(doGestor('reabrir'), { fechamentoId, justificativa: MOTIVO }, chefe);
  const recusa = (res: request.Response) => [res.status, res.body.codigo];
  const linhaDo = async (rota: string, quem: string) =>
    (await get(rota, quem).query({ periodo: dezembro }).expect(200)).body
      .ordens[0];

  /** Os documentos da OS, como cada lado os vê na lista. */
  const paraGestor = async (): Promise<SituacaoDosDocumentos> =>
    (await linhaDo('/api/fechamento', ana)).fechamento.documentos;
  const paraFornecedor = async (): Promise<SituacaoDosDocumentos> =>
    (await linhaDo('/api/fornecedor/periodos', alfa)).documentos;

  /** Fecha a OS e leva os documentos até a etapa, como as duas pessoas fariam. */
  async function ate(etapa: Etapa): Promise<string> {
    const id = await fechar();
    const passos: [Etapa, () => Promise<unknown>][] = [
      ['horas_a_validar', () => disponibilizar(id).expect(204)],
      [
        'rst_a_enviar',
        async () =>
          responderRelatorio((await paraFornecedor()).relatorio!.id).expect(
            204,
          ),
      ],
      ['rst_a_validar', () => enviarRst().expect(204)],
      [
        'termo_a_emitir',
        async () => responderRst((await paraGestor()).rst!.id).expect(204),
      ],
      ['termo_a_assinar', () => emitir(id).expect(200)],
      [
        'concluido',
        async () => assinar((await paraGestor()).termo!.versao).expect(204),
      ],
    ];
    const fim = passos.findIndex(([e]) => e === etapa) + 1;
    for (const [, dar] of passos.slice(0, fim)) await dar();
    expect((await paraGestor()).etapa).toBe(etapa);
    return id;
  }

  /** Baixa o arquivo e devolve o texto que foi para dentro dele. */
  async function baixar(rota: string, quem = ana) {
    const gerar = vi.spyOn(app.get(GeradorDePdf), 'gerar');
    const res = await get(rota, quem).responseType('blob').expect(200);
    const texto = textoDoPdf(gerar.mock.calls.at(-1)![0]);
    return { res, texto };
  }
  const semHora = (texto: string) =>
    texto.replace(/gerado em .*/, 'gerado em ...');
  /** Com o período fechado, a OS ainda muda de número, de processo SEI e de unidade. */
  const editarOs = () =>
    ds.query(
      `UPDATE ordens_servico SET numero = '99/2026', processo_sei = '359.99999999/2026-99'
        WHERE id = $1`,
      [os2],
    );

  describe('relatório de horas', () => {
    it('nenhum documento existe com a OS aberta no período', async () => {
      for (const [rota, quem] of [
        [doGestor('documentos'), ana],
        [doGestor('relatorio-de-horas'), ana],
        [doGestor('rst'), ana],
        [doGestor('termo'), ana],
        [doFornecedor('relatorio-de-horas'), alfa],
        [doFornecedor('rst'), alfa],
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

    it('o gestor pode só baixar; o fornecedor vê o mesmo, depois de disponibilizado', async () => {
      const id = await fechar();
      const daAna = await baixar(doGestor('relatorio-de-horas'));
      expect((await paraGestor()).etapa).toBe('horas_a_disponibilizar');
      expect(
        recusa(await get(doFornecedor('relatorio-de-horas'), alfa)),
      ).toEqual([422, 'RH_NAO_DISPONIVEL']);
      await disponibilizar(id).expect(204);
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

  describe('validação do relatório de horas', () => {
    it('o gestor disponibiliza, o fornecedor aprova, e os dois veem quem e quando', async () => {
      const id = await fechar();
      const nada = {
        etapa: 'horas_a_disponibilizar',
        relatorio: null,
        rst: null,
        termo: null,
      };
      expect(await paraGestor()).toEqual(nada);
      expect(await paraFornecedor()).toEqual(nada);

      await disponibilizar(id).expect(204);
      const disponivel = {
        ...nada,
        etapa: 'horas_a_validar',
        relatorio: { id: UUID, em: DATA, resposta: null },
      };
      expect(await paraGestor()).toEqual(disponivel);
      expect(await paraFornecedor()).toEqual(disponivel);

      const { relatorio } = await paraFornecedor();
      await responderRelatorio(relatorio!.id).expect(204);
      const aprovado = {
        ...nada,
        etapa: 'rst_a_enviar',
        relatorio: {
          id: UUID,
          em: DATA,
          resposta: {
            aprovado: true,
            por: 'Conta de teste',
            em: DATA,
            hora: HORA,
            motivo: null,
          },
        },
      };
      expect(await paraGestor()).toEqual(aprovado);
      expect(await paraFornecedor()).toEqual(aprovado);
      const { body } = await get(doGestor('documentos')).expect(200);
      expect(body).toMatchObject(aprovado);
    });

    it('aprovado, não volta atrás', async () => {
      const id = await ate('rst_a_enviar');
      const { relatorio } = await paraFornecedor();
      for (const pedido of [
        responderRelatorio(relatorio!.id, REJEITADO),
        disponibilizar(id, relatorio!.id),
      ]) {
        const res = await pedido;
        expect(recusa(res)).toEqual([422, 'DO_FORA_DA_ETAPA']);
        expect(res.body.mensagem).toBe(
          'Nada foi salvo. Na OS 2/2026, falta o fornecedor enviar o RST.',
        );
      }
      expect((await paraGestor()).relatorio).toEqual(relatorio);
    });

    it('rejeitar pede motivo, tira o relatório do fornecedor e devolve a vez ao gestor', async () => {
      const id = await ate('horas_a_validar');
      const { relatorio } = await paraFornecedor();
      const rejeitar = (motivo: string) =>
        responderRelatorio(relatorio!.id, { aprovado: false, motivo });
      for (const semLetra of ['', '   ', '\u200B', '\u0000\n']) {
        expect(recusa(await rejeitar(semLetra))).toEqual([
          422,
          'DO_MOTIVO_OBRIGATORIO',
        ]);
      }
      await rejeitar('x'.repeat(501)).expect(400);
      await rejeitar(`  ${REJEITADO.motivo}  `).expect(204);

      const rejeitado = await paraGestor();
      expect(rejeitado).toMatchObject({
        etapa: 'horas_a_disponibilizar',
        relatorio: {
          resposta: { ...REJEITADO, por: 'Conta de teste', em: DATA },
        },
      });
      expect(await paraFornecedor()).toEqual(rejeitado);
      const res = await get(doFornecedor('relatorio-de-horas'), alfa);
      expect(recusa(res)).toEqual([422, 'RH_NAO_DISPONIVEL']);
      expect(res.body.mensagem).toBe(
        'O relatório de horas da OS 2/2026 foi rejeitado. Aguarde o gestor disponibilizar outro.',
      );

      await disponibilizar(id, rejeitado.relatorio!.id).expect(204);
      expect(await paraGestor()).toMatchObject({
        etapa: 'horas_a_validar',
        relatorio: { resposta: null },
      });
    });

    it('o motivo guarda as linhas e perde o que não se vê', async () => {
      await ate('horas_a_validar');
      const { relatorio } = await paraFornecedor();
      await responderRelatorio(relatorio!.id, {
        aprovado: false,
        motivo: '\u0000Faltam\u200B as horas:\r\n- dia 10\u00A0inteiro',
      }).expect(204);
      expect((await paraGestor()).relatorio!.resposta!.motivo).toBe(
        'Faltam as horas:\n- dia 10 inteiro',
      );
    });

    it('a resposta vale para o relatório que o fornecedor viu', async () => {
      const id = await ate('horas_a_validar');
      const velho = (await paraFornecedor()).relatorio!.id;
      await responderRelatorio(velho, REJEITADO).expect(204);
      await disponibilizar(id, (await paraGestor()).relatorio!.id).expect(204);
      const res = await responderRelatorio(velho);
      expect(recusa(res)).toEqual([422, 'DO_ALTERADO_AGORA']);
      expect(res.body.mensagem).toBe(
        'Nada foi salvo. O documento da OS 2/2026 mudou depois que você abriu a tela: confira o atual.',
      );
      expect((await paraGestor()).etapa).toBe('horas_a_validar');
    });

    it('disponibilizar numa tela antiga não apaga a rejeição que o gestor não leu', async () => {
      const id = await ate('horas_a_validar');
      const enviado = (await paraGestor()).relatorio!.id;
      await responderRelatorio(enviado, REJEITADO).expect(204);
      const rejeitado = await paraGestor();
      // Uma tela aberta antes do envio, e outra aberta enquanto o fornecedor conferia.
      for (const visto of [null, enviado]) {
        expect(recusa(await disponibilizar(id, visto))).toEqual([
          422,
          'DO_ALTERADO_AGORA',
        ]);
      }
      expect(await paraGestor()).toEqual(rejeitado);
      await disponibilizar(id, rejeitado.relatorio!.id).expect(204);
    });

    it('o relatório disponibilizado não muda se a OS for editada; o seguinte sai com os dados novos', async () => {
      const id = await ate('horas_a_validar');
      const recebido = await baixar(doFornecedor('relatorio-de-horas'), alfa);
      const { relatorio } = await paraFornecedor();
      await editarOs();
      for (const [rota, quem] of [
        [doFornecedor('relatorio-de-horas'), alfa],
        [doGestor('relatorio-de-horas'), ana],
      ]) {
        const { texto } = await baixar(rota, quem);
        expect(semHora(texto)).toBe(semHora(recebido.texto));
      }

      await responderRelatorio(relatorio!.id, REJEITADO).expect(204);
      const conferido = await baixar(doGestor('relatorio-de-horas'));
      expect(conferido.texto).toContain('OS 99/2026');
      expect(conferido.texto).toContain('359.99999999/2026-99');
      const { body } = await get(doGestor('documentos')).expect(200);
      await disponibilizar(id, body.relatorio.id).expect(204);
      const seguinte = await baixar(doFornecedor('relatorio-de-horas'), alfa);
      expect(semHora(seguinte.texto)).toBe(semHora(conferido.texto));
    });

    it('só disponibiliza o fechamento que a tela mostrou', async () => {
      const velho = await fechar();
      await reabrir(velho).expect(200);
      expect(recusa(await disponibilizar(velho))).toEqual([
        422,
        'FE_NAO_FECHADO',
      ]);
      const novo = await fechar();
      expect(recusa(await disponibilizar(velho))).toEqual([
        422,
        'FE_ALTERADO_AGORA',
      ]);
      await disponibilizar(novo).expect(204);
    });

    it('aprovar e rejeitar ao mesmo tempo: só uma resposta vale', async () => {
      await ate('horas_a_validar');
      const { id } = (await paraFornecedor()).relatorio!;
      const respostas = await Promise.all([
        responderRelatorio(id),
        responderRelatorio(id, REJEITADO),
      ]);
      const resultados = respostas.map(recusa);
      expect(resultados).toContainEqual([204, undefined]);
      expect(resultados).toContainEqual([422, 'DO_FORA_DA_ETAPA']);
    });

    it('se a OS é reaberta no mesmo instante, o documento que deixou de valer não muda', async () => {
      const id = await ate('horas_a_validar');
      const { relatorio } = await paraFornecedor();
      await reabrir(id).expect(200);
      const antes = await ds.query('SELECT * FROM relatorios_horas');
      const conta = await um(
        'SELECT id FROM usuarios WHERE fornecedor_id IS NOT NULL LIMIT 1',
      );
      // O pedido chegou com a OS fechada, e a reabertura terminou antes de ele gravar.
      await expect(
        app
          .get(PassosService)
          .responderRelatorio({ id: conta } as Usuario, id, {
            id: relatorio!.id,
            ...APROVADO,
          }),
      ).rejects.toMatchObject({ response: { codigo: 'FE_NAO_FECHADO' } });
      expect(await ds.query('SELECT * FROM relatorios_horas')).toEqual(antes);
    });
  });

  describe('RST', () => {
    it.each(['horas_a_disponibilizar', 'horas_a_validar'] as const)(
      'não entra antes do relatório de horas aprovado (%s)',
      async (etapa) => {
        await ate(etapa);
        expect(recusa(await enviarRst())).toEqual([422, 'DO_FORA_DA_ETAPA']);
        for (const [rota, quem] of [
          [doFornecedor('rst'), alfa],
          [doGestor('rst'), ana],
        ]) {
          expect(recusa(await get(rota, quem))).toEqual([
            422,
            'RST_NAO_ENVIADO',
          ]);
        }
      },
    );

    it('os dois baixam o arquivo que o fornecedor enviou, com o nome do período', async () => {
      await ate('rst_a_validar');
      const enviado = {
        etapa: 'rst_a_validar',
        rst: {
          id: UUID,
          arquivo: 'Relatório de dezembro.pdf',
          bytes: RST.length,
          por: 'Conta de teste',
          em: DATA,
          hora: HORA,
          resposta: null,
        },
      };
      expect(await paraGestor()).toMatchObject(enviado);
      expect(await paraFornecedor()).toMatchObject(enviado);
      for (const [rota, quem] of [
        [doFornecedor('rst'), alfa],
        [doGestor('rst'), ana],
      ]) {
        const res = await get(rota, quem).responseType('blob').expect(200);
        expect(res.body).toEqual(RST);
        expect(res.headers).toMatchObject({
          'content-type': 'application/pdf',
          'content-disposition':
            'attachment; filename="rst-2026-12-os-2-2026.pdf"',
          'x-content-type-options': 'nosniff',
        });
      }
    });

    it('só aceita PDF, de até 10 MB', async () => {
      await ate('rst_a_enviar');
      for (const pedido of [
        enviarRst({ arquivo: Buffer.from('<html>%PDF</html>') }),
        enviarRst({ arquivo: Buffer.alloc(0) }),
        comCookie(app, alfa).put(doFornecedor('rst')).field('rstId', ''),
        comCookie(app, alfa)
          .put(doFornecedor('rst'))
          .send({ rstId: '', arquivo: 'x' }),
      ]) {
        expect(recusa(await pedido)).toEqual([422, 'RST_NAO_E_PDF']);
      }
      const de = (bytes: number) => Buffer.concat([RST], bytes);
      await enviarRst({ arquivo: de(DEZ_MB + 1) }).expect(413);
      expect((await paraGestor()).rst).toBeNull();
      await enviarRst({ arquivo: de(DEZ_MB) }).expect(204);
      expect((await paraGestor()).rst!.bytes).toBe(DEZ_MB);
    });

    it('o envio diz que RST estava na tela', async () => {
      await ate('rst_a_enviar');
      const formulario = () => comCookie(app, alfa).put(doFornecedor('rst'));
      for (const pedido of [
        formulario(),
        formulario().attach('arquivo', RST, 'RST.pdf'),
        enviarRst({ rstId: 'abc' }),
      ]) {
        expect(recusa(await pedido)).toEqual([400, 'ENTRADA_INVALIDA']);
      }
      expect((await paraGestor()).rst).toBeNull();
    });

    it('o que passa disso é recusado sem ser lido até o fim', async () => {
      await ate('rst_a_enviar');
      for (const pedido of [
        enviarRst({ rstId: ' '.repeat(101) }),
        enviarRst().field('outro', 'x'),
        enviarRst().attach('arquivo', RST, 'Outro.pdf'),
      ]) {
        const { status, body } = await pedido;
        expect([status, body.mensagem]).toEqual([400, 'Requisição inválida.']);
      }
      expect((await paraGestor()).rst).toBeNull();
    });

    it('do nome do arquivo ficam só as letras que se veem', async () => {
      await ate('rst_a_enviar');
      await enviarRst({
        nome: `C:\\Documentos\\RST\u200B ação.pdf`,
      }).expect(204);
      const { rst } = await paraGestor();
      expect(rst!.arquivo).toBe('RST ação.pdf');
      await enviarRst({
        rstId: rst!.id,
        nome: `${'x'.repeat(300)}.pdf`,
      }).expect(204);
      const { arquivo } = (await paraGestor()).rst!;
      expect(arquivo).toHaveLength(200);
      expect(arquivo).toMatch(/x\.pdf$/);
    });

    it('o fornecedor troca o arquivo até o gestor validar, e a resposta vale para o que o gestor viu', async () => {
      await ate('rst_a_validar');
      const velho = (await paraGestor()).rst!.id;
      const outro = Buffer.concat([RST, Buffer.from('Corrigido.')]);
      await enviarRst({
        rstId: velho,
        arquivo: outro,
        nome: 'RST corrigido.pdf',
      }).expect(204);
      expect(recusa(await responderRst(velho))).toEqual([
        422,
        'DO_ALTERADO_AGORA',
      ]);
      const { rst } = await paraGestor();
      expect(rst).toMatchObject({ arquivo: 'RST corrigido.pdf' });

      await responderRst(rst!.id).expect(204);
      const aprovado = (await paraGestor()).rst!.id;
      expect(recusa(await enviarRst({ rstId: aprovado }))).toEqual([
        422,
        'DO_FORA_DA_ETAPA',
      ]);
      const res = await get(doGestor('rst')).responseType('blob').expect(200);
      expect(res.body).toEqual(outro);
    });

    it('o envio de uma tela antiga não troca o arquivo que a pessoa não viu', async () => {
      await ate('rst_a_validar');
      const { rst } = await paraFornecedor();
      const daOutraAba = await enviarRst({ nome: 'Rascunho.pdf' });
      expect(recusa(daOutraAba)).toEqual([422, 'DO_ALTERADO_AGORA']);
      expect((await paraFornecedor()).rst).toEqual(rst);
    });

    it('dois envios ao mesmo tempo: só um vale', async () => {
      await ate('rst_a_enviar');
      const respostas = await Promise.all([
        enviarRst({ nome: 'Um.pdf' }),
        enviarRst({ nome: 'Dois.pdf' }),
      ]);
      const resultados = respostas.map(recusa);
      expect(resultados).toContainEqual([204, undefined]);
      expect(resultados).toContainEqual([422, 'DO_ALTERADO_AGORA']);
      const valeu = respostas[0].status === 204 ? 'Um.pdf' : 'Dois.pdf';
      expect((await paraGestor()).rst!.arquivo).toBe(valeu);
    });

    it('quem ia trocar o arquivo lê a rejeição antes de enviar outro', async () => {
      await ate('rst_a_validar');
      const { id } = (await paraFornecedor()).rst!;
      await responderRst(id, REJEITADO).expect(204);
      const rejeitado = await paraFornecedor();
      expect(recusa(await enviarRst({ rstId: id }))).toEqual([
        422,
        'DO_ALTERADO_AGORA',
      ]);
      expect(await paraFornecedor()).toEqual(rejeitado);
      expect(rejeitado.rst!.resposta!.motivo).toBe(REJEITADO.motivo);
    });

    it('rejeitado com motivo, volta para o fornecedor, que envia outro', async () => {
      await ate('rst_a_validar');
      const { id } = (await paraGestor()).rst!;
      expect(
        recusa(await responderRst(id, { aprovado: false, motivo: '' })),
      ).toEqual([422, 'DO_MOTIVO_OBRIGATORIO']);
      await responderRst(id, REJEITADO).expect(204);
      expect(await paraFornecedor()).toMatchObject({
        etapa: 'rst_a_enviar',
        rst: { resposta: { ...REJEITADO, por: 'Ana Souza', em: DATA } },
      });
      expect(recusa(await responderRst(id))).toEqual([422, 'DO_FORA_DA_ETAPA']);
      const { rst } = await paraFornecedor();
      await enviarRst({ rstId: rst!.id }).expect(204);
      expect(await paraFornecedor()).toMatchObject({
        etapa: 'rst_a_validar',
        rst: { resposta: null },
      });
    });
  });

  describe('termo de aceite', () => {
    it('a tela recebe os dados da OS, os números do fechamento e as sugestões', async () => {
      const id = await fechar();
      const { body } = await get(doGestor('documentos')).expect(200);
      expect(body).toEqual({
        etapa: 'horas_a_disponibilizar',
        relatorio: null,
        rst: null,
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
          hora: HORA,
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

    it.each([
      'horas_a_disponibilizar',
      'horas_a_validar',
      'rst_a_enviar',
      'rst_a_validar',
    ] as const)('só sai depois do RST validado (%s)', async (etapa) => {
      const id = await ate(etapa);
      expect(recusa(await emitir(id))).toEqual([422, 'DO_FORA_DA_ETAPA']);
      expect((await paraGestor()).etapa).toBe(etapa);
    });

    it('leva as horas e o valor do fechamento, mesmo que o pedido traga outros', async () => {
      const id = await ate('termo_a_emitir');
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
      const id = await ate('termo_a_assinar');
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
        assinadoPor: null,
        assinadoEm: null,
        assinadoHora: null,
      });
    });

    it('sai com os dados da OS de quando foi emitido, mesmo que ela seja editada depois', async () => {
      const id = await ate('termo_a_assinar');
      const emitido = await baixar(doGestor('termo'));
      await editarOs();
      const depois = await baixar(doGestor('termo'));
      expect(semHora(depois.texto)).toBe(semHora(emitido.texto));

      await emitir(id, { versao: 1 }).expect(200);
      const corrigido = await baixar(doGestor('termo'));
      expect(corrigido.texto).toContain('OS 99/2026');
      expect(corrigido.texto).toContain('359.99999999/2026-99');
    });

    it('objeto e entregas têm pelo menos 20 caracteres, sem contar as pontas', async () => {
      const id = await ate('termo_a_emitir');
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
        const id = await ate('termo_a_emitir');
        const res = await emitir(id, {
          [campo]: `Cadastro ${simbolo} consulta do portal`,
        });
        expect(recusa(res)).toEqual([422, 'TA_SIMBOLO']);
        expect(res.body.mensagem).toContain(`“${simbolo}”`);
      },
    );

    it('guarda o texto como ele sai no PDF, sem espaço estranho nem caractere invisível', async () => {
      const id = await ate('termo_a_emitir');
      await emitir(id, {
        entregas:
          'Telas:\r\n•\tManutenc\u0327a\u0303o do\u00A0portal\u200B de serviços',
      }).expect(200);
      const { termo } = (await get(doGestor('documentos')).expect(200)).body;
      expect(termo.entregas).toBe('Telas:\n• Manutenção do portal de serviços');
    });

    it('só vale para o fechamento que a tela mostrou', async () => {
      const velho = await ate('termo_a_emitir');
      await reabrir(velho).expect(200);
      expect(recusa(await emitir(velho))).toEqual([422, 'FE_NAO_FECHADO']);
      const novo = await ate('termo_a_emitir');
      expect(recusa(await emitir(velho))).toEqual([422, 'FE_ALTERADO_AGORA']);
      await emitir(novo).expect(200);
    });

    it('dois gestores ao mesmo tempo: só um emite', async () => {
      const id = await ate('termo_a_emitir');
      const respostas = await Promise.all([
        emitir(id, { local: 'Santos' }),
        emitir(id, { local: 'Campinas' }),
      ]);
      const resultados = respostas.map(recusa);
      expect(resultados).toContainEqual([200, undefined]);
      expect(resultados).toContainEqual([422, 'TA_ALTERADO_AGORA']);
    });

    it('emitir e reabrir ao mesmo tempo: nenhum termo fica valendo', async () => {
      const id = await ate('termo_a_emitir');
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

  describe('assinatura', () => {
    it('o fornecedor só vê o termo depois de assinado', async () => {
      await ate('termo_a_assinar');
      expect((await paraGestor()).termo).toEqual({
        versao: 1,
        emitidoEm: DATA,
        assinadoPor: null,
        assinadoEm: null,
      });
      expect(await paraFornecedor()).toMatchObject({
        etapa: 'termo_a_assinar',
        termo: null,
      });
      expect(recusa(await get(doFornecedor('termo'), alfa))).toEqual([
        422,
        'TA_NAO_ASSINADO',
      ]);
      const rascunho = await baixar(doGestor('termo'));
      expect(rascunho.texto).toContain('Ainda sem assinatura.');

      await assinar(1).expect(204);
      const assinado = {
        etapa: 'concluido',
        termo: {
          versao: 1,
          emitidoEm: DATA,
          assinadoPor: 'Ana Souza',
          assinadoEm: DATA,
        },
      };
      expect(await paraGestor()).toMatchObject(assinado);
      expect(await paraFornecedor()).toMatchObject(assinado);
      const { texto } = await baixar(doFornecedor('termo'), alfa);
      expect(texto).toMatch(
        /Assinado no sistema em \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}/,
      );
      const daAna = await baixar(doGestor('termo'));
      expect(semHora(daAna.texto)).toBe(semHora(texto));
    });

    it('assinado, o termo não muda nem se assina de novo', async () => {
      const id = await ate('concluido');
      const antes = await ds.query('SELECT * FROM termos_aceite');
      for (const pedido of [
        emitir(id, { versao: 1 }),
        assinar(1),
        enviarRst(),
      ]) {
        const res = await pedido;
        expect(recusa(res)).toEqual([422, 'DO_FORA_DA_ETAPA']);
        expect(res.body.mensagem).toBe(
          'Nada foi salvo. Na OS 2/2026, o termo de aceite já foi assinado.',
        );
      }
      expect(await ds.query('SELECT * FROM termos_aceite')).toEqual(antes);
    });

    it('assina só a versão que está na tela', async () => {
      const id = await ate('termo_a_assinar');
      await emitir(id, { versao: 1, tipo: 'parcial' }).expect(200);
      expect(recusa(await assinar(1))).toEqual([422, 'TA_ALTERADO_AGORA']);
      await assinar(2).expect(204);
    });

    it('sem termo emitido, não há o que assinar', async () => {
      await ate('termo_a_emitir');
      expect(recusa(await assinar(1))).toEqual([422, 'DO_FORA_DA_ETAPA']);
    });

    it('reaberta, os documentos ficam no histórico, o caminho recomeça e a versão continua', async () => {
      const id = await ate('concluido');
      await reabrir(id).expect(200);
      for (const rota of ['relatorio-de-horas', 'rst', 'termo']) {
        expect(recusa(await get(doFornecedor(rota), alfa))).toEqual([
          422,
          'FE_NAO_FECHADO',
        ]);
      }
      const novo = await fechar();
      expect(await paraGestor()).toEqual({
        etapa: 'horas_a_disponibilizar',
        relatorio: null,
        rst: null,
        termo: null,
      });
      const { body } = await get(
        `/api/fechamento/${dezembro}/ordens/${os2}`,
      ).expect(200);
      expect(body.historico).toMatchObject([
        { id, documentos: { etapa: 'concluido', termo: { versao: 1 } } },
      ]);

      await disponibilizar(novo).expect(204);
      await responderRelatorio((await paraFornecedor()).relatorio!.id).expect(
        204,
      );
      await enviarRst().expect(204);
      await responderRst((await paraGestor()).rst!.id).expect(204);
      const emissao = await emitir(novo).expect(200);
      expect(emissao.body).toEqual({ versao: 2 });
      expect(recusa(await assinar(1))).toEqual([422, 'TA_ALTERADO_AGORA']);
      await assinar(2).expect(204);
    });
  });

  describe('quem pode', () => {
    it('o gestor de outra unidade não vê nem muda nada', async () => {
      const id = await ate('rst_a_validar');
      const { rst } = await paraGestor();
      const pedidos = [
        ...['documentos', 'relatorio-de-horas', 'rst', 'termo'].map((rota) =>
          get(doGestor(rota), diego),
        ),
        disponibilizar(id, null, diego),
        responderRst(rst!.id, APROVADO, diego),
        emitir(id, {}, diego),
        assinar(1, diego),
      ];
      for (const pedido of pedidos) {
        expect(recusa(await pedido)).toEqual([422, 'FE_FORA_DA_UNIDADE']);
      }
    });

    it('para outro fornecedor, a OS responde como a que não existe', async () => {
      await ate('horas_a_validar');
      const { relatorio } = await paraFornecedor();
      await responderRelatorio(relatorio!.id, APROVADO, gama).expect(404);
      expect((await paraFornecedor()).etapa).toBe('horas_a_validar');
      await responderRelatorio(relatorio!.id).expect(204);
      await enviarRst({ quem: gama }).expect(404);
      expect((await paraFornecedor()).rst).toBeNull();
      for (const rota of ['relatorio-de-horas', 'rst', 'termo']) {
        await get(doFornecedor(rota), gama).expect(404);
        await get(doFornecedor(rota, INEXISTENTE), gama).expect(404);
      }
    });

    it('o administrador faz a parte dos dois lados, e o nome dele fica nas respostas', async () => {
      const [{ usuarioId }]: { usuarioId: string }[] = await ds.query(
        `SELECT usuario_id AS "usuarioId" FROM usuarios_perfis up
           JOIN usuarios u ON u.id = up.usuario_id
          WHERE up.perfil = 'administrador' AND u.pessoa_id IS NOT NULL`,
      );
      await ds.query(
        `UPDATE usuarios SET nome = 'Administrador' WHERE id = $1`,
        [usuarioId],
      );
      const id = await fechar();
      await disponibilizar(id, null, chefe).expect(204);
      const { relatorio } = await paraFornecedor();
      await responderRelatorio(relatorio!.id, APROVADO, chefe).expect(204);
      await enviarRst({ quem: chefe }).expect(204);
      const { rst } = await paraFornecedor();
      await responderRst(rst!.id, APROVADO, chefe).expect(204);
      await emitir(id, {}, chefe).expect(200);
      await assinar(1, chefe).expect(204);

      const fim = await paraFornecedor();
      expect(fim).toMatchObject({
        etapa: 'concluido',
        relatorio: { resposta: { por: 'Administrador' } },
        rst: { por: 'Administrador' },
      });
      for (const rota of ['relatorio-de-horas', 'rst', 'termo']) {
        await get(doFornecedor(rota), chefe).expect(200);
      }
    });

    it('fora o administrador, cada rota é de um perfil só', async () => {
      await ate('concluido');
      await abrirSessaoDoAdmin(ds);
      const gestor = [
        ['get', doGestor('documentos')],
        ['get', doGestor('relatorio-de-horas')],
        ['post', doGestor('relatorio-de-horas/disponibilizar')],
        ['get', doGestor('rst')],
        ['post', doGestor('rst/responder')],
        ['get', doGestor('termo')],
        ['put', doGestor('termo')],
        ['post', doGestor('termo/assinar')],
      ];
      const fornecedor = [
        ['get', doFornecedor('relatorio-de-horas')],
        ['post', doFornecedor('relatorio-de-horas/responder')],
        ['get', doFornecedor('rst')],
        ['put', doFornecedor('rst')],
        ['get', doFornecedor('termo')],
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
