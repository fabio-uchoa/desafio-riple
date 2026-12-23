import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Documentos, Termo } from './documentos.api';
import { DocumentosDaOs } from './documentos-da-os';

const ROTA = '/api/fechamento/p-12/ordens/os-2';
const ERRO_422 = { status: 422, statusText: 'Unprocessable Entity' };

const DADOS: Documentos = {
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
  termo: null,
  sugestao: {
    tipo: 'total',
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
  recebidoPor: null,
  recebidoEm: null,
  recebidoHora: null,
};
const EMITIDO: Documentos = { ...DADOS, termo: TERMO };
const RECEBIDO: Documentos = {
  ...DADOS,
  termo: {
    ...TERMO,
    recebidoPor: 'Conta do Fornecedor',
    recebidoEm: '2026-12-24',
    recebidoHora: '14:10',
  },
};

describe('DocumentosDaOs', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'fechamento/:periodoId/os/:osId', component: DocumentosDaOs }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/fechamento/p-12/os/os-2');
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
  async function montar(dados = DADOS): Promise<void> {
    pedido().flush(dados);
    await assentar();
  }
  async function clicar(rotulo: string, dentro: ParentNode = el): Promise<void> {
    const alvo = botao(rotulo, dentro);
    if (!alvo) throw new Error(`não achei o botão ${rotulo}`);
    alvo.click();
    await assentar();
  }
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
    expect(el.querySelector('.voltar')?.getAttribute('href')).toBe('/fechamento?periodo=p-12');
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

  it('se o arquivo não vier, diz por quê, com o foco na mensagem', async () => {
    await montar();
    await clicar('Baixar PDF', secao('Relatório de horas'));
    const corpo = { codigo: 'FE_NAO_FECHADO', mensagem: 'A OS 2/2026 não está fechada.' };
    http.expectOne(`${ROTA}/relatorio-de-horas`).flush(new Blob([JSON.stringify(corpo)]), ERRO_422);
    await vi.waitFor(() =>
      expect(texto(el.querySelector('[role="alert"]'))).toBe('A OS 2/2026 não está fechada.'),
    );
    await assentar();
    expect(document.activeElement).toBe(el.querySelector('[role="alert"]'));
  });

  it('sem termo, o formulário já vem preenchido e o envio leva o fechamento que a tela mostrou', async () => {
    await montar();
    expect(botao('Baixar PDF', secao('Termo de aceite'))).toBeUndefined();
    expect(botao('Cancelar')).toBeUndefined();
    expect(texto(secao('Termo de aceite'))).toContain('As horas (96:00 h) e o valor (R$ 9.600,00)');
    expect(campo('objeto').value).toBe(DADOS.sugestao.objeto);
    await preencher({ tipo: 'parcial', objeto: '  Manutenção do portal.  ', atraso: '12,5' });
    await clicar('Emitir termo');
    expect(botao('Emitir termo')!.disabled).toBe(true);
    const pedidoDeEnvio = envio();
    expect(pedidoDeEnvio.request.body).toEqual({
      fechamentoId: 'f-1',
      versao: 0,
      ...DADOS.sugestao,
      tipo: 'parcial',
      objeto: 'Manutenção do portal.',
      indiceAtraso: '12.5',
    });
    pedidoDeEnvio.flush({ versao: 1 });
    await assentar();
    pedido().flush(EMITIDO);
    await assentar();
    expect(texto(el.querySelector('[role="status"]'))).toBe('Termo de aceite emitido.');
    expect(el.querySelector('form')).toBeNull();
    expect(document.activeElement?.id).toBe('titulo-termo');
  });

  it('emitido, mostra o termo e quem falta agir', async () => {
    await montar(EMITIDO);
    const termo = secao('Termo de aceite')!;
    expect(ficha(termo)).toEqual([
      ['Aceite', 'Parcial'],
      ['Emissão', '23/12/2026'],
      ['Entrega', '19/12/2026'],
      ['Índice de atraso', '12,50%'],
      ['Objeto dos serviços', 'Manutenção do portal de serviços.'],
      ['Entregas', 'Correções do cadastro. Relatórios novos.'],
    ]);
    expect(texto(termo)).toContain('Aguardando o fornecedor');
    expect(texto(termo)).toContain('Versão 2, emitida por Ana Souza em 23/12/2026.');
    expect(botao('Baixar PDF', termo)).toBeTruthy();
  });

  it('corrigir abre com o que foi emitido e manda a versão que a tela mostrou', async () => {
    await montar(EMITIDO);
    await clicar('Corrigir termo');
    expect(document.activeElement?.id).toBe('termo-tipo');
    expect(campo('tipo').value).toBe('parcial');
    expect(campo('atraso').value).toBe('12,50');
    await preencher({ atraso: '' });
    await clicar('Salvar correção');
    const pedidoDeEnvio = envio();
    expect(pedidoDeEnvio.request.body).toMatchObject({ versao: 2, indiceAtraso: null });
    pedidoDeEnvio.flush({ versao: 3 });
    await assentar();
    pedido().flush({ ...EMITIDO, termo: { ...TERMO, versao: 3, indiceAtraso: null } });
    await assentar();
    expect(texto(el.querySelector('[role="status"]'))).toBe('Termo de aceite corrigido.');
    expect(texto(secao('Termo de aceite'))).toContain('Sem atraso');
  });

  it('cancelar a correção volta ao termo sem enviar nada', async () => {
    await montar(EMITIDO);
    await clicar('Corrigir termo');
    await preencher({ objeto: 'Texto que não vai ser salvo.' });
    await clicar('Cancelar');
    expect(texto(secao('Termo de aceite'))).toContain('Manutenção do portal de serviços.');
    expect(document.activeElement?.id).toBe('corrigir-termo');
  });

  it('recebido pelo fornecedor, não dá mais para corrigir', async () => {
    await montar(RECEBIDO);
    expect(texto(secao('Termo de aceite'))).toContain(
      'Conta do Fornecedor confirmou o recebimento em 24/12/2026 às 14:10.',
    );
    expect(botao('Corrigir termo')).toBeUndefined();
    expect(botao('Baixar PDF', secao('Termo de aceite'))).toBeTruthy();
  });

  it('campos que não valem não saem da tela, e o foco vai para o primeiro', async () => {
    await montar();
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
    await montar();
    await preencher({ objeto: 'Manutenção do portal de serviços.' });
    await clicar('Emitir termo');
    envio().error(new ProgressEvent('error'));
    await assentar();
    expect(texto(el.querySelector('form [role="alert"]'))).toContain('falar com o servidor');
    expect(campo('objeto').value).toBe('Manutenção do portal de serviços.');
    expect(botao('Emitir termo')!.disabled).toBe(false);
  });

  it('se o fornecedor confirmou no meio da correção, a página explica e mostra o termo atual', async () => {
    await montar(EMITIDO);
    await clicar('Corrigir termo');
    await clicar('Salvar correção');
    const mensagem = 'O fornecedor já confirmou o recebimento do termo da OS 2/2026.';
    envio().flush({ codigo: 'TA_RECEBIDO', mensagem }, ERRO_422);
    await assentar();
    pedido().flush(RECEBIDO);
    await assentar();
    expect(texto(el.querySelector('[role="alert"]'))).toBe(mensagem);
    expect(document.activeElement).toBe(el.querySelector('[role="alert"]'));
    expect(el.querySelector('form')).toBeNull();
    expect(texto(secao('Termo de aceite'))).toContain('Recebido');
  });

  it('se a OS foi fechada de novo, os números mudam, o texto fica e dá para emitir', async () => {
    await montar();
    await preencher({ objeto: 'Manutenção do portal de serviços.' });
    await clicar('Emitir termo');
    const mensagem = 'A OS 2/2026 foi fechada de novo depois que você abriu a tela.';
    envio().flush({ codigo: 'FE_ALTERADO_AGORA', mensagem }, ERRO_422);
    await assentar();
    const fechamento = { ...DADOS.fechamento, id: 'f-2', minutos: 5820, valor: '9700.00' };
    pedido().flush({ ...DADOS, fechamento });
    await assentar();
    expect(texto(el.querySelector('[role="alert"]'))).toBe(mensagem);
    expect(texto(secao('Termo de aceite'))).toContain('97:00 h');
    expect(campo('objeto').value).toBe('Manutenção do portal de serviços.');
    await clicar('Emitir termo');
    expect(envio().request.body).toMatchObject({ fechamentoId: 'f-2' });
  });

  it('se a OS foi reaberta enquanto a página estava aberta, só sobra a explicação', async () => {
    await montar();
    await clicar('Emitir termo');
    const corpo = { codigo: 'FE_NAO_FECHADO', mensagem: 'A OS 2/2026 não está fechada.' };
    envio().flush(corpo, ERRO_422);
    await assentar();
    pedido().flush(corpo, ERRO_422);
    await assentar();
    expect(Array.from(el.querySelectorAll('[role="alert"] p')).map((p) => texto(p))).toEqual([
      'A OS 2/2026 não está fechada.',
    ]);
    expect(el.querySelector('form')).toBeNull();
    await clicar('Tentar de novo');
    await montar();
    expect(el.querySelector('form')).toBeTruthy();
  });
});
