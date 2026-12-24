import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { ADMIN, comSessao, FORNECEDOR } from '../acesso/sessao-de-teste';
import { SituacaoDosDocumentos } from '../documentos/documentos.api';
import { HORAS_REJEITADAS, NA_ETAPA } from '../documentos/documentos-de-teste';
import { Periodo } from './fechamento.api';
import { PeriodosDoFornecedor } from './fornecedor';
import { OsDoFornecedor, PainelDoFornecedor } from './fornecedor.api';

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const JANEIRO: Periodo = {
  id: id(1),
  nome: 'janeiro de 2027',
  inicio: '2026-12-21',
  fim: '2027-01-20',
  terminou: false,
  futuro: false,
  fechado: false,
};
const DEZEMBRO: Periodo = {
  id: id(2),
  nome: 'dezembro de 2026',
  inicio: '2026-11-21',
  fim: '2026-12-20',
  terminou: true,
  futuro: false,
  fechado: false,
};

const FECHADA: OsDoFornecedor = {
  os: { id: 'os2', numero: '2/2026', situacao: 'ativa' },
  projeto: 'PRJ-001 Portal de Serviços',
  fornecedor: 'Alfa Sistemas Ltda',
  pendentes: 0,
  minutos: 5760,
  valor: '9600.00',
  fechadaEm: '2026-12-22',
  reabertaEm: null,
  documentos: NA_ETAPA.horas_a_disponibilizar,
};
const ABERTA: OsDoFornecedor = {
  os: { id: 'os5', numero: '5/2026', situacao: 'ativa' },
  projeto: 'PRJ-001 Portal de Serviços',
  fornecedor: 'Alfa Sistemas Ltda',
  pendentes: 1,
  minutos: 480,
  valor: null,
  fechadaEm: null,
  reabertaEm: '2026-12-21',
  documentos: null,
};
const PAINEL: PainelDoFornecedor = {
  fornecedor: 'Alfa Sistemas Ltda',
  fornecedores: [],
  periodos: [JANEIRO, DEZEMBRO],
  periodo: DEZEMBRO,
  ordens: [FECHADA, ABERTA],
  total: {
    ordens: 2,
    fechadas: 1,
    minutos: 5760,
    valor: '9600.00',
    emAberto: { minutos: 480, pendentes: 1 },
  },
};
const PESSOAS = [{ id: 'p3', nome: 'Carla Dias', minutos: 480 }];

describe('PeriodosDoFornecedor', () => {
  let fixture: ComponentFixture<PeriodosDoFornecedor>;
  let http: HttpTestingController;
  let el: HTMLElement;

  afterEach(() => http.verify());

  async function atualizar(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function criar(conta = FORNECEDOR): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        comSessao(conta),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PeriodosDoFornecedor);
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function montar(dados = PAINEL, conta = FORNECEDOR): Promise<void> {
    await criar(conta);
    pedido().flush(dados);
    await atualizar();
  }

  const pedido = (): TestRequest => http.expectOne((r) => r.url === '/api/fornecedor/periodos');
  const rotaDaOs = (os: string) => `/api/fornecedor/periodos/${DEZEMBRO.id}/ordens/${os}`;
  const texto = (de: Element | null) => de?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const linhas = () => Array.from(el.querySelectorAll<HTMLElement>('.linha-os'));
  async function clicar(rotulo: string, dentro: ParentNode = el): Promise<void> {
    const botao = Array.from(dentro.querySelectorAll('button')).find((b) =>
      texto(b).startsWith(rotulo),
    );
    if (!botao) throw new Error(`não achei o botão ${rotulo}`);
    botao.click();
    await atualizar();
  }

  it('mostra as OS do fornecedor no período, e o valor só da que fechou', async () => {
    await criar();
    expect(el.querySelector('[aria-busy="true"]')).toBeTruthy();
    const primeiro = pedido();
    expect(primeiro.request.params.keys()).toEqual([]);
    primeiro.flush(PAINEL);
    await atualizar();

    expect(texto(el.querySelector('.cabecalho-pagina'))).toContain('Alfa Sistemas Ltda');
    expect(el.querySelector<HTMLSelectElement>('#periodo')!.value).toBe(DEZEMBRO.id);
    const celulas = linhas().map((l) =>
      Array.from(l.querySelectorAll('td[data-rotulo]')).map((c) => texto(c)),
    );
    expect(celulas).toEqual([
      [
        '2/2026 PRJ-001 Portal de Serviços',
        '0',
        '96:00 h',
        'R$ 9.600,00',
        'Fechada em 22/12/2026 aguardando o relatório de horas',
      ],
      [
        '5/2026 PRJ-001 Portal de Serviços',
        '1',
        '8:00 h',
        'Depois de fechar',
        'Aberta reaberta em 21/12/2026',
      ],
    ]);
  });

  it('resume o que fechou e, à parte, o que ainda pode mudar', async () => {
    await montar();
    expect(texto(el.querySelector('.resumo'))).toBe(
      'Fechado: 1 de 2 OS, com 96:00 h e R$ 9.600,00. ' +
        'Em aberto: 8:00 h aprovadas e 1 lançamento aguardando a decisão do gestor.',
    );
  });

  it('com tudo fechado, o resumo não fala em aberto', async () => {
    await montar({
      ...PAINEL,
      ordens: [FECHADA],
      total: { ...PAINEL.total, ordens: 1, emAberto: { minutos: 0, pendentes: 0 } },
    });
    expect(texto(el.querySelector('.resumo'))).toBe(
      'Fechado: 1 de 1 OS, com 96:00 h e R$ 9.600,00.',
    );
  });

  it('não há botão de fechar nem de reabrir, e só a OS fechada tem documentos', async () => {
    await montar();
    expect(Array.from(el.querySelectorAll('button')).map((b) => texto(b))).toEqual([
      'Detalhar a OS 2/2026',
      'Documentos da OS 2/2026',
      'Detalhar a OS 5/2026',
    ]);
  });

  it('o detalhe mostra a conta da OS fechada e, na aberta, só as horas', async () => {
    await montar();
    await clicar('Detalhar', linhas()[0]);
    const item = { itemOsId: 'i1', perfil: 'Analista de Sistemas', pessoas: PESSOAS };
    http
      .expectOne(rotaDaOs('os2'))
      .flush({ itens: [{ ...item, minutos: 5760, valorUnitario: '100.00', valor: '9600.00' }] });
    await atualizar();
    expect(texto(el.querySelector('.detalhe__conta'))).toBe('96:00 h × R$ 100,00 = R$ 9.600,00');

    await clicar('Detalhar', linhas()[1]);
    http
      .expectOne(rotaDaOs('os5'))
      .flush({ itens: [{ ...item, minutos: 480, valorUnitario: null, valor: null }] });
    await atualizar();
    expect(el.querySelectorAll('.linha-detalhe')).toHaveLength(1);
    expect(texto(el.querySelector('.detalhe__conta'))).toBe('8:00 h');
    expect(texto(el.querySelector('.detalhe__pessoa'))).toBe('Carla Dias 8:00 h');

    await clicar('Detalhar', linhas()[1]);
    expect(el.querySelector('.linha-detalhe')).toBeNull();
  });

  it('trocar o período põe a escolha no endereço, fecha o detalhe e pede de novo', async () => {
    await montar();
    await clicar('Detalhar', linhas()[0]);
    http.expectOne(rotaDaOs('os2')).flush({ itens: [] });
    await atualizar();
    const seletor = el.querySelector<HTMLSelectElement>('#periodo')!;
    seletor.value = JANEIRO.id;
    seletor.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(`/?periodo=${JANEIRO.id}`));
    await atualizar();
    const novo = pedido();
    expect(novo.request.params.get('periodo')).toBe(JANEIRO.id);
    expect(linhas()).toHaveLength(0);
    novo.flush({ ...PAINEL, periodo: JANEIRO, ordens: [] });
    await atualizar();
    expect(texto(el.querySelector('.vazio'))).toBe('Nenhuma OS sua em janeiro de 2027.');
    expect(el.querySelector('.linha-detalhe')).toBeNull();
  });

  it('erro na lista e no detalhe dá para tentar de novo', async () => {
    await criar();
    pedido().error(new ProgressEvent('error'));
    await atualizar();
    expect(texto(el.querySelector('[role="alert"]'))).toContain('falar com o servidor');
    await clicar('Tentar de novo');
    pedido().flush(PAINEL);
    await atualizar();

    await clicar('Detalhar', linhas()[0]);
    http.expectOne(rotaDaOs('os2')).error(new ProgressEvent('error'));
    await atualizar();
    await clicar('Tentar de novo');
    http.expectOne(rotaDaOs('os2')).flush({ itens: [] });
    await atualizar();
    expect(texto(el.querySelector('.linha-detalhe'))).toBe('Nenhuma hora aprovada neste período.');
  });

  describe('documentos', () => {
    const ERRO_422 = { status: 422, statusText: 'Unprocessable Entity' };
    const respostaDasHoras = `${rotaDaOs('os2')}/relatorio-de-horas/responder`;
    const documentos = () => el.querySelector('app-documentos-do-fornecedor')!;
    const na = (d: SituacaoDosDocumentos): PainelDoFornecedor => ({
      ...PAINEL,
      ordens: [{ ...FECHADA, documentos: d }, ABERTA],
    });

    async function abrir(d: SituacaoDosDocumentos): Promise<void> {
      await montar(na(d));
      await clicar('Documentos', linhas()[0]);
    }
    async function responderLista(dados: PainelDoFornecedor): Promise<void> {
      pedido().flush(dados);
      await atualizar();
    }
    const botao = (rotulo: string) =>
      Array.from(el.querySelectorAll('button')).find((b) => texto(b).startsWith(rotulo))!;
    /** Escolhe o arquivo e manda; o pedido fica no ar. */
    async function mandarRst(): Promise<TestRequest> {
      const campo = el.querySelector<HTMLInputElement>('#rst-arquivo')!;
      const arquivo = new File(['%PDF-'], 'rst.pdf', { type: 'application/pdf' });
      Object.defineProperty(campo, 'files', { value: [arquivo], configurable: true });
      campo.dispatchEvent(new Event('change'));
      await clicar('Enviar RST');
      const envio = await vi.waitFor(() =>
        http.expectOne({ method: 'PUT', url: `${rotaDaOs('os2')}/rst` }),
      );
      await atualizar();
      return envio;
    }
    const recusarArquivo = async (codigo: string, mensagem: string) => {
      http
        .expectOne(`${rotaDaOs('os2')}/relatorio-de-horas`)
        .flush(new Blob([JSON.stringify({ codigo, mensagem })]), ERRO_422);
      await vi.waitFor(() => expect(el.querySelector('.fechamento__erro')).toBeTruthy());
      await atualizar();
    };

    it('a situação da OS diz o próximo passo, com destaque quando é do fornecedor', async () => {
      const passo = () => linhas()[0].querySelector('td[data-rotulo="Situação"] small + small')!;
      await montar(na(NA_ETAPA.horas_a_validar));
      expect(texto(passo())).toBe('valide o relatório de horas');
      expect(passo().classList).toContain('fechamento__atencao');
      await clicar('Documentos', linhas()[0]);
      await clicar('Aprovar');
      await clicar('Sim, aprovar');
      http.expectOne(respostaDasHoras).flush(null);
      await atualizar();
      await responderLista(na(NA_ETAPA.rst_a_validar));
      expect(texto(passo())).toBe('gestor validando o RST');
      expect(passo().classList).not.toContain('fechamento__atencao');
    });

    it('aprova o relatório que está na tela e segue com a OS aberta', async () => {
      await abrir(NA_ETAPA.horas_a_validar);
      await clicar('Aprovar');
      await clicar('Sim, aprovar');
      expect(el.querySelector<HTMLSelectElement>('#periodo')!.disabled).toBe(true);
      const resposta = http.expectOne({ method: 'POST', url: respostaDasHoras });
      expect(resposta.request.body).toEqual({ id: 'relatorio-1', aprovado: true, motivo: '' });
      resposta.flush(null);
      await atualizar();
      expect(documentos()).toBeTruthy();
      // Até a lista nova chegar, o que está na tela ainda é o de antes.
      expect(el.querySelector<HTMLSelectElement>('#periodo')!.disabled).toBe(true);
      await responderLista(na(NA_ETAPA.rst_a_enviar));
      expect(texto(documentos())).toContain('Conta do Fornecedor aprovou em 23/12/2026');
      expect(document.activeElement?.id).toBe('doc-relatorio');
      expect(el.querySelector<HTMLSelectElement>('#periodo')!.disabled).toBe(false);
    });

    it('rejeita com motivo', async () => {
      await abrir(NA_ETAPA.horas_a_validar);
      await clicar('Rejeitar');
      const motivo = el.querySelector<HTMLTextAreaElement>('#motivo-rejeicao')!;
      motivo.value = 'Faltam 8 horas.';
      motivo.dispatchEvent(new Event('input'));
      await clicar('Confirmar rejeição');
      const resposta = http.expectOne(respostaDasHoras);
      expect(resposta.request.body).toEqual({
        id: 'relatorio-1',
        aprovado: false,
        motivo: 'Faltam 8 horas.',
      });
      resposta.flush(null);
      await atualizar();
      await responderLista(na(HORAS_REJEITADAS));
      expect(texto(documentos())).toContain('“Faltam 8 horas.”');
    });

    it('envia o RST como arquivo, com o que estava na tela', async () => {
      await abrir(NA_ETAPA.rst_a_enviar);
      const envio = await mandarRst();
      const corpo = envio.request.body as FormData;
      expect((corpo.get('arquivo') as File).name).toBe('rst.pdf');
      expect(corpo.get('rstId')).toBe('');
      envio.flush(null);
      await atualizar();
      await responderLista(na(NA_ETAPA.rst_a_validar));
      expect(document.activeElement?.id).toBe('doc-rst');
      expect(texto(document.activeElement)).toContain('O gestor está validando.');

      await clicar('Trocar arquivo');
      const troca = await mandarRst();
      expect((troca.request.body as FormData).get('rstId')).toBe('rst-1');
    });

    it('sair da lista com o arquivo no caminho cancela o envio', async () => {
      await abrir(NA_ETAPA.rst_a_enviar);
      const envio = await mandarRst();
      await TestBed.inject(Router).navigateByUrl(`/?periodo=${JANEIRO.id}`);
      await atualizar();
      expect(envio.cancelled).toBe(true);
      expect(el.querySelector<HTMLSelectElement>('#periodo')!.disabled).toBe(false);
      await responderLista({ ...PAINEL, periodo: JANEIRO, ordens: [] });
      expect(el.querySelector('[role="alert"]')).toBeNull();
    });

    it('com um arquivo no caminho, os documentos abertos são os da OS dele', async () => {
      const outra = { ...FECHADA, os: { ...FECHADA.os, id: 'os7', numero: '7/2026' } };
      const lista = (d: SituacaoDosDocumentos) => ({
        ...PAINEL,
        ordens: [{ ...FECHADA, documentos: d }, outra],
      });
      await montar(lista(NA_ETAPA.rst_a_enviar));
      await clicar('Documentos', linhas()[0]);
      const envio = await mandarRst();
      expect(botao('Documentos da OS 7/2026').disabled).toBe(true);
      envio.flush(null);
      await atualizar();
      await responderLista(lista(NA_ETAPA.rst_a_validar));
      expect(botao('Documentos da OS 7/2026').disabled).toBe(false);
    });

    it('se a rede cair, o que foi escrito fica na tela para tentar de novo', async () => {
      await abrir(NA_ETAPA.horas_a_validar);
      await clicar('Rejeitar');
      const motivo = () => el.querySelector<HTMLTextAreaElement>('#motivo-rejeicao')!;
      motivo().value = 'Faltam 8 horas.';
      motivo().dispatchEvent(new Event('input'));
      await clicar('Confirmar rejeição');
      http.expectOne(respostaDasHoras).error(new ProgressEvent('error'));
      await atualizar();
      expect(texto(el.querySelector('[role="alert"]'))).toContain('falar com o servidor');
      expect(motivo().value).toBe('Faltam 8 horas.');
      await clicar('Confirmar rejeição');
      expect(el.querySelector('[role="alert"]')).toBeNull();
      http.expectOne(respostaDasHoras).flush(null);
      await atualizar();
      await responderLista(na(HORAS_REJEITADAS));
    });

    it('se veio outro relatório, nada é respondido e a tela mostra o atual', async () => {
      await abrir(NA_ETAPA.horas_a_validar);
      await clicar('Aprovar');
      await clicar('Sim, aprovar');
      const mensagem = 'O documento da OS 2/2026 mudou depois que você abriu a tela.';
      http.expectOne(respostaDasHoras).flush({ codigo: 'DO_ALTERADO_AGORA', mensagem }, ERRO_422);
      await atualizar();
      const relatorio = { ...NA_ETAPA.horas_a_validar.relatorio!, id: 'relatorio-2' };
      await responderLista(na({ ...NA_ETAPA.horas_a_validar, relatorio }));
      expect(texto(el.querySelector('[role="alert"]'))).toBe(mensagem);
      expect(document.activeElement).toBe(el.querySelector('[role="alert"]'));
      // A confirmação que estava aberta era para o relatório anterior.
      await expect(clicar('Sim, aprovar')).rejects.toThrow('não achei');
      await clicar('Aprovar');
      await clicar('Sim, aprovar');
      expect(http.expectOne(respostaDasHoras).request.body).toMatchObject({ id: 'relatorio-2' });
    });

    it('se o gestor reabriu a OS, os documentos somem e a mensagem explica', async () => {
      await abrir(NA_ETAPA.horas_a_validar);
      await clicar('Aprovar');
      await clicar('Sim, aprovar');
      const mensagem = 'A OS 2/2026 não está fechada neste período.';
      http.expectOne(respostaDasHoras).flush({ codigo: 'FE_NAO_FECHADO', mensagem }, ERRO_422);
      await atualizar();
      await responderLista({ ...PAINEL, ordens: [ABERTA] });
      expect(texto(el.querySelector('[role="alert"]'))).toBe(mensagem);
      expect(documentos()).toBeNull();
    });

    it('se o arquivo não está mais lá, diz por quê e a tela mostra o que há agora', async () => {
      await abrir(NA_ETAPA.horas_a_validar);
      await clicar('Baixar PDF', documentos());
      const mensagem = 'O relatório de horas da OS 2/2026 foi rejeitado.';
      await recusarArquivo('RH_NAO_DISPONIVEL', mensagem);
      await responderLista(na(HORAS_REJEITADAS));
      expect(texto(el.querySelector('[role="alert"]'))).toBe(mensagem);
      expect(document.activeElement).toBe(el.querySelector('[role="alert"]'));
      expect(texto(documentos())).toContain('“Faltam 8 horas.”');

      await clicar('Documentos', linhas()[0]);
      expect(documentos()).toBeNull();
    });

    it('se um arquivo não vier por outro motivo, a lista não é pedida de novo', async () => {
      await abrir(NA_ETAPA.horas_a_validar);
      await clicar('Baixar PDF', documentos());
      await recusarArquivo('ERRO_INTERNO', 'Erro interno.');
      http.expectNone((r) => r.url === '/api/fornecedor/periodos');
      expect(texto(el.querySelector('[role="alert"]'))).toBe('Erro interno.');
      expect(document.activeElement).toBe(el.querySelector('[role="alert"]'));
    });

    it('a lista que chega no meio de um envio não libera outro', async () => {
      await abrir(NA_ETAPA.rst_a_enviar);
      await clicar('Baixar PDF', documentos());
      const envio = await mandarRst();
      await recusarArquivo('FE_NAO_FECHADO', 'A OS 2/2026 não está fechada neste período.');
      await responderLista(na(NA_ETAPA.rst_a_enviar));
      expect(botao('Enviando...').disabled).toBe(true);
      envio.flush(null);
      await atualizar();
      await responderLista(na(NA_ETAPA.rst_a_validar));
      expect(botao('Trocar arquivo').disabled).toBe(false);
    });

    it('com o detalhe aberto, a lista nova traz também os números novos dele', async () => {
      const responder = async (minutos: number, valor: string) => {
        const item = { itemOsId: 'i1', perfil: 'Analista de Sistemas', pessoas: PESSOAS };
        http
          .expectOne(rotaDaOs('os2'))
          .flush({ itens: [{ ...item, minutos, valorUnitario: '100.00', valor }] });
        await atualizar();
      };
      await abrir(NA_ETAPA.horas_a_validar);
      await clicar('Detalhar', linhas()[0]);
      await responder(5760, '9600.00');
      await clicar('Aprovar');
      await clicar('Sim, aprovar');
      http.expectOne(respostaDasHoras).flush(null);
      await atualizar();
      await responderLista(na(NA_ETAPA.rst_a_enviar));
      await responder(5820, '9700.00');
      expect(texto(el.querySelector('.detalhe__conta'))).toBe('97:00 h × R$ 100,00 = R$ 9.700,00');
    });
  });

  describe('administrador (DN-47)', () => {
    const TODOS: PainelDoFornecedor = {
      ...PAINEL,
      fornecedor: null,
      fornecedores: [
        { id: id(7), nome: 'Alfa Sistemas Ltda' },
        { id: id(8), nome: 'Gama Tecnologia Ltda' },
      ],
      ordens: [
        { ...FECHADA, documentos: NA_ETAPA.horas_a_validar },
        { ...ABERTA, fornecedor: 'Gama Tecnologia Ltda' },
      ],
    };

    it('vê as OS de todos, com o fornecedor em cada linha, e filtra por um', async () => {
      await montar(TODOS, ADMIN);
      expect(texto(el.querySelector('.cabecalho-pagina > div'))).toBe(
        'Visão do fornecedor OS dos contratos de todos os fornecedores',
      );
      expect(linhas().map((l) => texto(l.querySelector('td')))).toEqual([
        '2/2026 PRJ-001 Portal de Serviços Alfa Sistemas Ltda',
        '5/2026 PRJ-001 Portal de Serviços Gama Tecnologia Ltda',
      ]);

      const filtro = el.querySelector<HTMLSelectElement>('#filtro-fornecedor')!;
      filtro.value = id(8);
      filtro.dispatchEvent(new Event('change'));
      await atualizar();
      const filtrado = pedido();
      expect(filtrado.request.params.get('fornecedor')).toBe(id(8));
      filtrado.flush({ ...TODOS, fornecedor: 'Gama Tecnologia Ltda', ordens: [] });
      await atualizar();
      expect(texto(el.querySelector('.cabecalho-pagina'))).toContain('Gama Tecnologia Ltda');
      expect(texto(el.querySelector('.vazio'))).toBe('Nenhuma OS em dezembro de 2026.');
    });

    it('responde pelo fornecedor', async () => {
      await montar(TODOS, ADMIN);
      await clicar('Documentos');
      expect(el.querySelector('app-validar-documento')).toBeTruthy();
    });
  });

  it('a conta do fornecedor não tem o filtro nem o nome dela em cada linha', async () => {
    await montar();
    expect(el.querySelector('#filtro-fornecedor')).toBeNull();
    expect(texto(linhas()[0])).not.toContain('Alfa Sistemas Ltda');
  });
});
