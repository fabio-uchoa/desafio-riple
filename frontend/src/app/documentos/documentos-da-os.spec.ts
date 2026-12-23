import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Documentos, SituacaoDosDocumentos, Termo } from './documentos.api';
import { DocumentosDaOs } from './documentos-da-os';
import { HORAS_REJEITADAS, NA_ETAPA, RST_REJEITADO } from './documentos-de-teste';

const ROTA = '/api/fechamento/p-12/ordens/os-2';
const ERRO_422 = { status: 422, statusText: 'Unprocessable Entity' };

const OS = {
  os: { id: 'os-2', numero: '2/2026' },
  periodo: { id: 'p-12', nome: 'dezembro de 2026', inicio: '2026-11-21', fim: '2026-12-20' },
  projeto: 'PRJ-001 Portal de Serviços',
  cliente: 'Secretaria Fictícia',
  contrato: '0001/2026',
  fornecedor: 'Alfa Sistemas Ltda',
  unidade: 'Gerência de Sistemas',
  fechamento: {
    id: 'f-1',
    minutos: 5760,
    valor: '9600.00',
    por: 'Ana Souza',
    em: '2026-12-22',
    hora: '10:15',
  },
  sugestao: {
    tipo: 'total' as const,
    dataEmissao: '2026-12-23',
    dataEntrega: '2026-12-20',
    objeto: 'Serviços técnicos do projeto PRJ-001.',
    entregas: 'Horas de Analista de Sistemas no projeto PRJ-001.',
    indiceAtraso: null,
    local: 'São Paulo',
  },
};
const TERMO: Termo = {
  tipo: 'parcial',
  dataEmissao: '2026-12-23',
  dataEntrega: '2026-12-19',
  objeto: 'Manutenção do portal de serviços.',
  entregas: 'Correções do cadastro.\nRelatórios novos.',
  indiceAtraso: '12.50',
  local: 'São Paulo',
  versao: 2,
  emitidoPor: 'Ana Souza',
  emitidoEm: '2026-12-23',
  assinadoPor: null,
  assinadoEm: null,
  assinadoHora: null,
};
/** A OS com os documentos nesta situação. */
const com = (d: SituacaoDosDocumentos, termo: Termo | null = null): Documentos => ({
  ...OS,
  ...d,
  termo,
});
const A_DISPONIBILIZAR = com(NA_ETAPA.horas_a_disponibilizar);
const A_VALIDAR = com(NA_ETAPA.rst_a_validar);
const A_EMITIR = com(NA_ETAPA.termo_a_emitir);
const A_ASSINAR = com(NA_ETAPA.termo_a_assinar, TERMO);
const ASSINADO = com(NA_ETAPA.concluido, {
  ...TERMO,
  assinadoPor: 'Ana Souza',
  assinadoEm: '2026-12-24',
  assinadoHora: '14:20',
});

describe('DocumentosDaOs', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'faturamento/:periodoId/os/:osId', component: DocumentosDaOs }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/faturamento/p-12/os/os-2');
    el = harness.routeNativeElement as HTMLElement;
  });
  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  const texto = (de: Element | null | undefined) =>
    de?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const pedido = (): TestRequest => http.expectOne(`${ROTA}/documentos`);
  const envio = (): TestRequest => http.expectOne({ method: 'PUT', url: `${ROTA}/termo` });
  const acao = (caminho: string): TestRequest =>
    http.expectOne({ method: 'POST', url: `${ROTA}/${caminho}` });
  const secao = (titulo: string) =>
    Array.from(el.querySelectorAll('section')).find((s) => texto(s.querySelector('h2')) === titulo);
  const campo = (id: string) =>
    el.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`#termo-${id}`)!;
  const botao = (rotulo: string, dentro: ParentNode = el) =>
    Array.from(dentro.querySelectorAll('button')).find((b) => texto(b).startsWith(rotulo));
  const ficha = (dentro: ParentNode) =>
    Array.from(dentro.querySelectorAll('.ficha > div')).map((d) => [
      texto(d.querySelector('dt')),
      texto(d.querySelector('dd')),
    ]);

  async function assentar(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
    await harness.fixture.whenStable();
  }
  async function montar(dados = A_DISPONIBILIZAR): Promise<void> {
    pedido().flush(dados);
    await assentar();
  }
  async function clicar(rotulo: string, dentro: ParentNode = el): Promise<void> {
    const alvo = botao(rotulo, dentro);
    if (!alvo) throw new Error(`não achei o botão ${rotulo}`);
    alvo.click();
    await assentar();
  }
  /** O selo e as frases de cada documento, na ordem da página. */
  const situacoes = () =>
    ['Relatório de horas', 'Relatório de serviços técnicos (RST)', 'Termo de aceite'].map((t) => {
      const s = secao(t)!;
      return [texto(s.querySelector('.situacao')), texto(s.querySelector('.secao-cabecalho + p'))];
    });
  const status = () => texto(el.querySelector('.documentos__status'));
  async function preencher(valores: Record<string, string>): Promise<void> {
    for (const [id, valor] of Object.entries(valores)) {
      const c = campo(id);
      c.value = valor;
      c.dispatchEvent(new Event(c instanceof HTMLSelectElement ? 'change' : 'input'));
    }
    await assentar();
  }

  it('mostra a OS, o período e os números do fechamento, e volta para o mesmo período', async () => {
    expect(el.querySelector('[aria-busy="true"]')).toBeTruthy();
    await montar();
    expect(texto(el.querySelector('h1'))).toBe('Documentos da OS 2/2026');
    expect(texto(el.querySelector('.cabecalho-pagina p'))).toBe(
      'dezembro de 2026, de 21/11/2026 a 20/12/2026',
    );
    expect(ficha(el)).toEqual([
      ['Fornecedor', 'Alfa Sistemas Ltda Contrato 0001/2026'],
      ['Projeto', 'PRJ-001 Portal de Serviços Secretaria Fictícia'],
      ['Horas e valor fechados', '96:00 h R$ 9.600,00'],
      ['Fechada por', 'Ana Souza 22/12/2026 às 10:15'],
    ]);
    expect(el.querySelector('.voltar')?.getAttribute('href')).toBe('/faturamento?periodo=p-12');
  });

  it('baixa o relatório de horas com o nome que a API manda', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    let baixado = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      baixado = this.download;
    });
    await montar();
    await clicar('Baixar PDF', secao('Relatório de horas'));
    // Um segundo clique enquanto o arquivo não chega não pede outro.
    await clicar('Gerando', secao('Relatório de horas'));
    http.expectOne(`${ROTA}/relatorio-de-horas`).flush(new Blob(['%PDF']), {
      headers: { 'Content-Disposition': 'attachment; filename="relatorio-2026-12.pdf"' },
    });
    await assentar();
    expect(baixado).toBe('relatorio-2026-12.pdf');
    expect(botao('Baixar PDF', secao('Relatório de horas'))).toBeTruthy();
  });

  /** O servidor não manda o arquivo, e a mensagem dele aparece com o foco. */
  async function recusarArquivo(caminho: string, codigo: string): Promise<void> {
    const mensagem = `Recusado: ${codigo}.`;
    http
      .expectOne(`${ROTA}/${caminho}`)
      .flush(new Blob([JSON.stringify({ codigo, mensagem })]), ERRO_422);
    await vi.waitFor(() => expect(texto(el.querySelector('[role="alert"]'))).toBe(mensagem));
    await assentar();
    expect(document.activeElement).toBe(el.querySelector('[role="alert"]'));
  }

  it('se o arquivo não vier, diz por quê, com o foco na mensagem', async () => {
    await montar();
    await clicar('Baixar PDF', secao('Relatório de horas'));
    await recusarArquivo('relatorio-de-horas', 'ERRO_INTERNO');
    http.expectNone(`${ROTA}/documentos`);
  });

  it('se o arquivo não está mais lá, a página mostra o que há agora', async () => {
    await montar(A_VALIDAR);
    await clicar('Baixar PDF', secao('Relatório de serviços técnicos (RST)'));
    await recusarArquivo('rst', 'RST_NAO_ENVIADO');
    pedido().flush(A_DISPONIBILIZAR);
    await assentar();
    expect(texto(el.querySelector('[role="alert"]'))).toBe('Recusado: RST_NAO_ENVIADO.');
    expect(botao('Disponibilizar ao fornecedor')!.disabled).toBe(false);
  });

  it.each([
    [
      A_DISPONIBILIZAR,
      ['Falta disponibilizar', '', ''],
      ['Disponibilizar ao fornecedor'],
      ['relatório de horas'],
    ],
    [
      com(HORAS_REJEITADAS),
      ['Rejeitado', '', ''],
      ['Disponibilizar de novo'],
      ['relatório de horas'],
    ],
    [
      com(NA_ETAPA.horas_a_validar),
      ['Aguardando o fornecedor', '', ''],
      [],
      ['relatório de horas'],
    ],
    [
      com(NA_ETAPA.rst_a_enviar),
      ['Aprovado', 'Aguardando o fornecedor', ''],
      [],
      ['relatório de horas'],
    ],
    [
      com(RST_REJEITADO),
      ['Aprovado', 'Rejeitado', ''],
      [],
      ['relatório de horas', 'relatório de serviços técnicos'],
    ],
    [
      A_VALIDAR,
      ['Aprovado', 'Falta validar', ''],
      ['Aprovar o RST', 'Rejeitar o RST'],
      ['relatório de horas', 'relatório de serviços técnicos'],
    ],
    [
      A_EMITIR,
      ['Aprovado', 'Aprovado', 'Falta emitir'],
      ['Emitir termo'],
      ['relatório de horas', 'relatório de serviços técnicos'],
    ],
    [
      A_ASSINAR,
      ['Aprovado', 'Aprovado', 'Falta assinar'],
      ['Assinar termo', 'Corrigir termo'],
      ['relatório de horas', 'relatório de serviços técnicos', 'termo de aceite'],
    ],
    [
      ASSINADO,
      ['Aprovado', 'Aprovado', 'Assinado'],
      [],
      ['relatório de horas', 'relatório de serviços técnicos', 'termo de aceite'],
    ],
  ])('em $etapa, só aparece o botão de quem é a vez', async (dados, selos, acoes, arquivos) => {
    await montar(dados);
    expect(situacoes().map(([selo]) => selo)).toEqual(selos);
    const botoes = Array.from(el.querySelectorAll('button')).map((b) => texto(b));
    expect(botoes.filter((b) => !b.startsWith('Baixar PDF'))).toEqual(acoes);
    expect(botoes.filter((b) => b.startsWith('Baixar PDF'))).toEqual(
      arquivos.map((a) => `Baixar PDF do ${a}`),
    );
  });

  it('diz quem fez o quê em cada documento', async () => {
    await montar(ASSINADO);
    expect(situacoes().map(([, frase]) => frase)).toEqual([
      'Conta do Fornecedor aprovou em 23/12/2026 às 11:00.',
      'rst-dezembro.pdf (120 KB), enviado por Conta do Fornecedor em 23/12/2026 às 11:30.',
      'Ana Souza assinou em 24/12/2026 às 14:20. O fornecedor já pode baixar o termo.',
    ]);
    expect(texto(secao('Relatório de serviços técnicos (RST)'))).toContain(
      'Ana Souza aprovou em 23/12/2026 às 14:10.',
    );
  });

  it('disponibiliza o relatório do fechamento que está na tela, uma vez só', async () => {
    await montar();
    await clicar('Disponibilizar ao fornecedor');
    expect(botao('Disponibilizar ao fornecedor')!.disabled).toBe(true);
    const pedidoDeEnvio = acao('relatorio-de-horas/disponibilizar');
    expect(pedidoDeEnvio.request.body).toEqual({ fechamentoId: 'f-1', relatorioId: null });
    pedidoDeEnvio.flush(null);
    await assentar();
    pedido().flush(com(NA_ETAPA.horas_a_validar));
    await assentar();
    expect(status()).toBe('Relatório de horas disponibilizado ao fornecedor.');
    expect(situacoes()[0]).toEqual([
      'Aguardando o fornecedor',
      'Disponibilizado em 23/12/2026. O fornecedor aprova, ou rejeita com motivo.',
    ]);
    expect(document.activeElement?.id).toBe('titulo-relatorio');
  });

  it('rejeitado pelo fornecedor, mostra o motivo e o que dá para fazer', async () => {
    await montar(com(HORAS_REJEITADAS));
    const relatorio = texto(secao('Relatório de horas'));
    expect(relatorio).toContain(
      'Conta do Fornecedor rejeitou em 23/12/2026 às 15:00: “Faltam 8 horas.”',
    );
    expect(relatorio).toContain(
      'Se as horas estiverem erradas, peça ao administrador para reabrir a OS no Faturamento',
    );
    const frase = secao('Relatório de horas')!.querySelector('.secao-cabecalho + p')!;
    expect(getComputedStyle(frase).whiteSpace).toBe('pre-line');
    await clicar('Disponibilizar de novo');
    expect(acao('relatorio-de-horas/disponibilizar').request.body).toEqual({
      fechamentoId: 'f-1',
      relatorioId: 'relatorio-1',
    });
  });

  it('aprova o RST e segue para o termo', async () => {
    await montar(A_VALIDAR);
    await clicar('Aprovar');
    await clicar('Sim, aprovar');
    const resposta = acao('rst/responder');
    expect(resposta.request.body).toEqual({ id: 'rst-1', aprovado: true, motivo: '' });
    resposta.flush(null);
    await assentar();
    pedido().flush(A_EMITIR);
    await assentar();
    expect(status()).toBe('RST aprovado. Agora emita o termo de aceite.');
    expect(document.activeElement?.id).toBe('titulo-termo');
    expect(botao('Emitir termo')).toBeTruthy();
  });

  it('rejeita o RST com motivo', async () => {
    await montar(A_VALIDAR);
    await clicar('Rejeitar');
    const motivo = el.querySelector<HTMLTextAreaElement>('#motivo-rejeicao')!;
    motivo.value = 'Sem a assinatura do responsável.';
    motivo.dispatchEvent(new Event('input'));
    await clicar('Confirmar rejeição');
    const resposta = acao('rst/responder');
    expect(resposta.request.body).toEqual({
      id: 'rst-1',
      aprovado: false,
      motivo: 'Sem a assinatura do responsável.',
    });
    resposta.flush(null);
    await assentar();
    pedido().flush(com(RST_REJEITADO));
    await assentar();
    expect(status()).toBe('RST rejeitado. O fornecedor já pode enviar outro.');
    expect(texto(secao('Relatório de serviços técnicos (RST)'))).toContain(
      'O fornecedor precisa enviar outro.',
    );
  });

  it('para emitir, o formulário já vem preenchido e leva o fechamento que a tela mostrou', async () => {
    await montar(A_EMITIR);
    expect(botao('Cancelar')).toBeUndefined();
    expect(texto(secao('Termo de aceite'))).toContain('As horas (96:00 h) e o valor (R$ 9.600,00)');
    expect(campo('objeto').value).toBe(OS.sugestao.objeto);
    await preencher({ tipo: 'parcial', objeto: '  Manutenção do portal.  ', atraso: '12,5' });
    await clicar('Emitir termo');
    expect(botao('Emitir termo')!.disabled).toBe(true);
    const pedidoDeEnvio = envio();
    expect(pedidoDeEnvio.request.body).toEqual({
      fechamentoId: 'f-1',
      versao: 0,
      ...OS.sugestao,
      tipo: 'parcial',
      objeto: 'Manutenção do portal.',
      indiceAtraso: '12.5',
    });
    pedidoDeEnvio.flush({ versao: 1 });
    await assentar();
    pedido().flush(A_ASSINAR);
    await assentar();
    expect(status()).toBe('Termo de aceite emitido. Falta assinar.');
    expect(el.querySelector('form')).toBeNull();
    expect(document.activeElement?.id).toBe('titulo-termo');
  });

  it('emitido, mostra o termo e o que falta', async () => {
    await montar(A_ASSINAR);
    const termo = secao('Termo de aceite')!;
    expect(ficha(termo)).toEqual([
      ['Aceite', 'Parcial'],
      ['Emissão', '23/12/2026'],
      ['Entrega', '19/12/2026'],
      ['Índice de atraso', '12,50%'],
      ['Objeto dos serviços', 'Manutenção do portal de serviços.'],
      ['Entregas', 'Correções do cadastro. Relatórios novos.'],
    ]);
    expect(texto(termo)).toContain('o fornecedor ainda não vê o termo');
    expect(texto(termo)).toContain('Versão 2, emitida por Ana Souza em 23/12/2026.');
  });

  it('assinar pede confirmação, diz que é simulado e vale para a versão da tela', async () => {
    await montar(A_ASSINAR);
    await clicar('Assinar termo');
    const pergunta = el.querySelector('.confirmacao');
    expect(document.activeElement).toBe(pergunta);
    expect(texto(pergunta)).toContain('Depois de assinado, o termo não muda mais');
    expect(texto(pergunta)).toContain('A assinatura aqui é simulada: nada vai para o SEI.');
    await clicar('Voltar');
    expect(document.activeElement?.id).toBe('assinar-termo');

    await clicar('Assinar termo');
    // O segundo clique de um duplo clique em "Assinar termo" não confirma.
    botao('Sim, assinar')!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
    await assentar();
    http.expectNone(`${ROTA}/termo/assinar`);
    await clicar('Sim, assinar');
    const assinatura = acao('termo/assinar');
    expect(assinatura.request.body).toEqual({ versao: 2 });
    assinatura.flush(null);
    await assentar();
    pedido().flush(ASSINADO);
    await assentar();
    expect(status()).toBe('Termo de aceite assinado. O fornecedor já pode baixar.');
    expect(document.activeElement?.id).toBe('titulo-termo');
  });

  it('corrigir abre com o que foi emitido e manda a versão que a tela mostrou', async () => {
    await montar(A_ASSINAR);
    await clicar('Corrigir termo');
    expect(document.activeElement?.id).toBe('termo-tipo');
    expect(botao('Assinar termo')).toBeUndefined();
    expect(campo('tipo').value).toBe('parcial');
    expect(campo('atraso').value).toBe('12,50');
    await preencher({ atraso: '' });
    await clicar('Salvar correção');
    const pedidoDeEnvio = envio();
    expect(pedidoDeEnvio.request.body).toMatchObject({ versao: 2, indiceAtraso: null });
    pedidoDeEnvio.flush({ versao: 3 });
    await assentar();
    pedido().flush(com(NA_ETAPA.termo_a_assinar, { ...TERMO, versao: 3, indiceAtraso: null }));
    await assentar();
    expect(status()).toBe('Termo de aceite corrigido.');
    expect(texto(secao('Termo de aceite'))).toContain('Sem atraso');
  });

  it('cancelar a correção volta ao termo sem enviar nada', async () => {
    await montar(A_ASSINAR);
    await clicar('Corrigir termo');
    await preencher({ objeto: 'Texto que não vai ser salvo.' });
    await clicar('Cancelar');
    expect(texto(secao('Termo de aceite'))).toContain('Manutenção do portal de serviços.');
    expect(document.activeElement?.id).toBe('corrigir-termo');
  });

  it('campos que não valem não saem da tela, e o foco vai para o primeiro', async () => {
    await montar(A_EMITIR);
    await preencher({ emissao: '', objeto: 'Curto demais', atraso: '101', local: ' ' });
    await clicar('Emitir termo');
    expect(Array.from(el.querySelectorAll('.campo__erro')).map((e) => texto(e))).toEqual([
      'Informe a data de emissão.',
      'Informe o local.',
      'Objeto: escreva pelo menos 20 caracteres.',
      'Use um número de 0 a 100, com até duas casas. Exemplo: 12,5.',
    ]);
    expect(document.activeElement?.id).toBe('termo-emissao');

    await preencher({
      emissao: '2026-12-23',
      objeto: 'a'.repeat(2001),
      atraso: '100',
      local: 'Santos',
    });
    expect(Array.from(el.querySelectorAll('.campo__erro')).map((e) => texto(e))).toEqual([
      'Objeto: escreva até 2.000 caracteres.',
    ]);
  });

  it('com a rede fora, o que foi escrito não se perde', async () => {
    await montar(A_EMITIR);
    await preencher({ objeto: 'Manutenção do portal de serviços.' });
    await clicar('Emitir termo');
    envio().error(new ProgressEvent('error'));
    await assentar();
    expect(texto(el.querySelector('form [role="alert"]'))).toContain('falar com o servidor');
    expect(campo('objeto').value).toBe('Manutenção do portal de serviços.');
    expect(botao('Emitir termo')!.disabled).toBe(false);
  });

  it('com a rede fora, a página fica como estava, para tentar de novo', async () => {
    await montar();
    await clicar('Disponibilizar ao fornecedor');
    acao('relatorio-de-horas/disponibilizar').error(new ProgressEvent('error'));
    await assentar();
    expect(texto(el.querySelector('[role="alert"]'))).toContain('falar com o servidor');
    expect(document.activeElement).toBe(el.querySelector('[role="alert"]'));
    await clicar('Disponibilizar ao fornecedor');
    expect(el.querySelector('[role="alert"]')).toBeNull();
    acao('relatorio-de-horas/disponibilizar');
  });

  it('se outro gestor assinou no meio da correção, a página explica e mostra o termo', async () => {
    await montar(A_ASSINAR);
    await clicar('Corrigir termo');
    await clicar('Salvar correção');
    const mensagem = 'Nada foi salvo. Na OS 2/2026, o termo de aceite já foi assinado.';
    envio().flush({ codigo: 'DO_FORA_DA_ETAPA', mensagem }, ERRO_422);
    await assentar();
    pedido().flush(ASSINADO);
    await assentar();
    expect(texto(el.querySelector('[role="alert"]'))).toBe(mensagem);
    expect(document.activeElement).toBe(el.querySelector('[role="alert"]'));
    expect(el.querySelector('form')).toBeNull();
    expect(situacoes()[2][0]).toBe('Assinado');
  });

  it('se o fornecedor trocou o RST, a resposta aberta não vale para o novo', async () => {
    await montar(A_VALIDAR);
    await clicar('Aprovar');
    await clicar('Sim, aprovar');
    const mensagem = 'Nada foi salvo. O documento da OS 2/2026 mudou depois que você abriu a tela.';
    acao('rst/responder').flush({ codigo: 'DO_ALTERADO_AGORA', mensagem }, ERRO_422);
    await assentar();
    const rst = { ...NA_ETAPA.rst_a_validar.rst!, id: 'rst-2', arquivo: 'novo.pdf' };
    pedido().flush(com({ ...NA_ETAPA.rst_a_validar, rst }));
    await assentar();
    expect(texto(el.querySelector('[role="alert"]'))).toBe(mensagem);
    expect(situacoes()[1][1]).toContain('novo.pdf');
    expect(botao('Sim, aprovar')).toBeUndefined();
    await clicar('Aprovar');
    await clicar('Sim, aprovar');
    expect(acao('rst/responder').request.body).toMatchObject({ id: 'rst-2' });
  });

  it('se a OS foi reaberta enquanto a página estava aberta, só sobra a explicação', async () => {
    await montar();
    await clicar('Disponibilizar ao fornecedor');
    const corpo = { codigo: 'FE_NAO_FECHADO', mensagem: 'A OS 2/2026 não está fechada.' };
    acao('relatorio-de-horas/disponibilizar').flush(corpo, ERRO_422);
    await assentar();
    pedido().flush(corpo, ERRO_422);
    await assentar();
    expect(Array.from(el.querySelectorAll('[role="alert"] p')).map((p) => texto(p))).toEqual([
      'A OS 2/2026 não está fechada.',
    ]);
    expect(secao('Relatório de horas')).toBeUndefined();
    await clicar('Tentar de novo');
    await montar();
    expect(botao('Disponibilizar ao fornecedor')!.disabled).toBe(false);
  });
});
