import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { comSessao, FORNECEDOR } from '../acesso/sessao-de-teste';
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
};
const ABERTA: OsDoFornecedor = {
  os: { id: 'os5', numero: '5/2026', situacao: 'ativa' },
  projeto: 'PRJ-001 Portal de Serviços',
  pendentes: 1,
  minutos: 480,
  valor: null,
  fechadaEm: null,
  reabertaEm: '2026-12-21',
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
      ['2/2026 PRJ-001 Portal de Serviços', '0', '96:00 h', 'R$ 9.600,00', 'Fechada em 22/12/2026'],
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

  it('é só consulta: não há botão de fechar nem de reabrir', async () => {
    await montar();
    expect(Array.from(el.querySelectorAll('button')).map((b) => texto(b))).toEqual([
      'Detalhar a OS 2/2026',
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
});
