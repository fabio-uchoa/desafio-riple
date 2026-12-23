import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { comSessao, FORNECEDOR } from '../acesso/sessao-de-teste';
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
};
const DEZEMBRO: Periodo = {
  id: id(2),
  nome: 'dezembro de 2026',
  inicio: '2026-11-21',
  fim: '2026-12-20',
  terminou: true,
  futuro: false,
};

const FECHADA: OsDoFornecedor = {
  os: { id: 'os2', numero: '2/2026', situacao: 'ativa' },
  projeto: 'PRJ-001 Portal de Serviços',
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
  pendentes: 1,
  minutos: 480,
  valor: null,
  fechadaEm: null,
  reabertaEm: '2026-12-21',
  documentos: null,
};
const PAINEL: PainelDoFornecedor = {
  fornecedor: 'Alfa Sistemas Ltda',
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

  async function criar(): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        comSessao(FORNECEDOR),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PeriodosDoFornecedor);
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function montar(dados = PAINEL): Promise<void> {
    await criar();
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

    it('envia o RST como arquivo', async () => {
      await abrir(NA_ETAPA.rst_a_enviar);
      const arquivo = new File(['%PDF-'], 'rst.pdf', { type: 'application/pdf' });
      const campo = el.querySelector<HTMLInputElement>('#rst-arquivo')!;
      Object.defineProperty(campo, 'files', { value: [arquivo] });
      campo.dispatchEvent(new Event('change'));
      await clicar('Enviar RST');
      const envio = http.expectOne({ method: 'PUT', url: `${rotaDaOs('os2')}/rst` });
      expect((envio.request.body as FormData).get('arquivo')).toBe(arquivo);
      envio.flush(null);
      await atualizar();
      await responderLista(na(NA_ETAPA.rst_a_validar));
      expect(document.activeElement?.id).toBe('doc-rst');
      expect(texto(document.activeElement)).toContain('O gestor está validando.');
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
      const mensagem = 'O documento da OS 2/2026 foi enviado de novo.';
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

    it('se um arquivo não vier, diz por quê, e o mesmo botão fecha os documentos', async () => {
      await abrir(NA_ETAPA.horas_a_validar);
      await clicar('Baixar PDF', documentos());
      const mensagem = 'O gestor ainda não disponibilizou o relatório de horas da OS 2/2026.';
      http
        .expectOne(`${rotaDaOs('os2')}/relatorio-de-horas`)
        .flush(new Blob([JSON.stringify({ codigo: 'RH_NAO_DISPONIVEL', mensagem })]), ERRO_422);
      await vi.waitFor(() => expect(el.querySelector('[role="alert"]')).toBeTruthy());
      await atualizar();
      expect(texto(el.querySelector('[role="alert"]'))).toBe(mensagem);

      await clicar('Documentos', linhas()[0]);
      expect(documentos()).toBeNull();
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
});
