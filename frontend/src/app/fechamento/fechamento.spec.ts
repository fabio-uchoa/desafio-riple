import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { Conta, Sessao } from '../acesso/sessao';
import { ADMIN, comSessao, GESTOR } from '../acesso/sessao-de-teste';
import { SituacaoDosDocumentos } from '../documentos/documentos.api';
import { HORAS_REJEITADAS, NA_ETAPA } from '../documentos/documentos-de-teste';
import { Fechamento } from './fechamento';
import { Consolidado, DetalheDaOs, OsNoPeriodo, Painel, Periodo } from './fechamento.api';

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
const FEVEREIRO: Periodo = {
  id: id(3),
  nome: 'fevereiro de 2027',
  inicio: '2027-01-21',
  fim: '2027-02-20',
  terminou: false,
  futuro: true,
  fechado: false,
};

const ALFA = { id: 'f1', razaoSocial: 'Alfa Sistemas Ltda' };
const GAMA = { id: 'f2', razaoSocial: 'Gama Tecnologia Ltda' };

const OS1: OsNoPeriodo = {
  os: { id: 'os1', numero: '1/2026', situacao: 'concluida' },
  projeto: 'PRJ-001 Portal de Serviços',
  fornecedor: ALFA,
  pendentes: 0,
  minutos: 600,
  valor: '1000.00',
  fechamento: {
    id: 'f1',
    por: 'Ana Souza',
    em: '2026-12-22',
    documentos: NA_ETAPA.horas_a_disponibilizar,
  },
  reabertura: null,
};
const OS2: OsNoPeriodo = {
  os: { id: 'os2', numero: '2/2026', situacao: 'ativa' },
  projeto: 'PRJ-001 Portal de Serviços',
  fornecedor: ALFA,
  pendentes: 2,
  minutos: 4800,
  valor: '8000.00',
  fechamento: null,
  reabertura: null,
};
const OS3: OsNoPeriodo = {
  os: { id: 'os3', numero: '3/2026', situacao: 'suspensa' },
  projeto: 'PRJ-002 Agenda',
  fornecedor: GAMA,
  pendentes: 0,
  minutos: 5760,
  valor: '9600.00',
  fechamento: null,
  reabertura: null,
};

const CONSOLIDADO: Consolidado = {
  fornecedores: [
    {
      fornecedor: ALFA,
      ordens: 2,
      fechadas: 1,
      minutos: 600,
      valor: '1000.00',
      emAberto: { minutos: 4800, valor: '8000.00', pendentes: 2 },
    },
    {
      fornecedor: GAMA,
      ordens: 1,
      fechadas: 1,
      minutos: 5760,
      valor: '9600.00',
      emAberto: { minutos: 0, valor: '0.00', pendentes: 0 },
    },
  ],
  total: {
    ordens: 3,
    fechadas: 2,
    minutos: 6360,
    valor: '10600.00',
    emAberto: { minutos: 4800, valor: '8000.00', pendentes: 2 },
  },
};

const DETALHE: DetalheDaOs = {
  historico: [],
  itens: [
    {
      itemOsId: 'i1',
      perfil: 'Analista de Sistemas',
      valorUnitario: '100.00',
      minutos: 5760,
      valor: '9600.00',
      pessoas: [
        { id: 'p2', nome: 'Bruno Lima', minutos: 2880 },
        { id: 'p3', nome: 'Carla Dias', minutos: 2880 },
      ],
    },
  ],
};

/** A OS1 com os documentos nesta situação. */
const fechadaCom = (documentos: SituacaoDosDocumentos): OsNoPeriodo => ({
  ...OS1,
  fechamento: { ...OS1.fechamento!, documentos },
});

const DIEGO: Conta = { ...GESTOR, id: 'u-diego', nome: 'Diego Alves' };
const ERRO_422 = { status: 422, statusText: 'Unprocessable Entity' };

const OPCOES: Painel['opcoes'] = {
  os: ['1/2026', '2/2026', '3/2026'],
  projetos: [
    { id: id(8), nome: 'PRJ-001 Portal de Serviços' },
    { id: id(9), nome: 'PRJ-002 Agenda' },
  ],
};

describe('Faturamento', () => {
  let fixture: ComponentFixture<Fechamento>;
  let http: HttpTestingController;
  let el: HTMLElement;

  function configurar(conta: Conta): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        comSessao(conta),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  afterEach(() => http.verify());

  /** Quem abre a tela em `montar`. */
  let conta = GESTOR;
  beforeEach(() => (conta = GESTOR));

  const painel = (
    ordens = [OS1, OS2, OS3],
    periodo: Periodo | null = DEZEMBRO,
    consolidado = CONSOLIDADO,
  ): Painel => ({
    periodos: periodo ? [FEVEREIRO, JANEIRO, DEZEMBRO] : [],
    periodo,
    ordens,
    consolidado,
    opcoes: OPCOES,
  });

  function pedidoDoPainel(): TestRequest {
    return http.expectOne((r) => r.url === '/api/fechamento' && r.method === 'GET');
  }

  const rotaDaOs = (os: string, periodo = DEZEMBRO) => `/api/fechamento/${periodo.id}/ordens/${os}`;

  async function atualizar(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function criar(): Promise<void> {
    fixture = TestBed.createComponent(Fechamento);
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function montar(dados = painel()): Promise<void> {
    configurar(conta);
    await criar();
    pedidoDoPainel().flush(dados);
    await atualizar();
  }

  const texto = (de: Element | null) => de?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const linhas = () => Array.from(el.querySelectorAll<HTMLElement>('.linha-os'));

  function botao(rotulo: string, dentro: ParentNode = el): HTMLButtonElement {
    const achado = Array.from(dentro.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      texto(b).startsWith(rotulo),
    );
    if (!achado) throw new Error(`não achei o botão ${rotulo}`);
    return achado;
  }

  async function clicar(rotulo: string, dentro: ParentNode = el): Promise<void> {
    botao(rotulo, dentro).click();
    await atualizar();
  }

  it('abre no período que a API escolhe e mostra cada OS com pendentes, horas e valor', async () => {
    configurar(GESTOR);
    await criar();
    expect(el.querySelector('[aria-busy="true"]')).toBeTruthy();
    const pedido = pedidoDoPainel();
    expect(pedido.request.params.keys()).toEqual([]);
    pedido.flush(painel());
    await atualizar();

    const seletor = el.querySelector<HTMLSelectElement>('#periodo')!;
    expect(seletor.selectedOptions[0].textContent?.trim()).toBe(
      'dezembro de 2026 (21/11/2026 a 20/12/2026)',
    );
    const celulas = (l: HTMLElement) =>
      Array.from(l.querySelectorAll('td[data-rotulo]')).map((c) => texto(c));
    expect(linhas()).toHaveLength(3);
    expect(celulas(linhas()[1])).toEqual([
      '2/2026 PRJ-001 Portal de Serviços Alfa Sistemas Ltda',
      '2 impedem fechar',
      '80:00 h',
      'R$ 8.000,00',
      'Aberta',
    ]);
    expect(celulas(linhas()[0])).toEqual([
      '1/2026 PRJ-001 Portal de Serviços Alfa Sistemas Ltda',
      '0',
      '10:00 h',
      'R$ 1.000,00',
      'Fechada por Ana Souza em 22/12/2026 disponibilize o relatório de horas',
    ]);
  });

  it('um período que ainda não começou não aparece no seletor', async () => {
    await montar();
    const opcoes = Array.from(el.querySelectorAll('#periodo option')).map((o) => texto(o));
    expect(opcoes).toEqual([
      'janeiro de 2027 (21/12/2026 a 20/01/2027)',
      'dezembro de 2026 (21/11/2026 a 20/12/2026)',
    ]);
  });

  it('trocar o período põe a escolha no endereço e pede de novo', async () => {
    await montar();
    const seletor = el.querySelector<HTMLSelectElement>('#periodo')!;
    seletor.value = JANEIRO.id;
    seletor.dispatchEvent(new Event('change'));
    await atualizar();
    expect(TestBed.inject(Router).url).toContain(`periodo=${JANEIRO.id}`);
    const pedido = pedidoDoPainel();
    expect(pedido.request.params.get('periodo')).toBe(JANEIRO.id);
    pedido.flush(painel([OS2], JANEIRO));
    await atualizar();
    expect(linhas()).toHaveLength(1);
  });

  it('abre no período do endereço, e ignora um que não faz sentido', async () => {
    configurar(GESTOR);
    await TestBed.inject(Router)
      .navigateByUrl('/?periodo=x')
      .catch(() => undefined);
    await criar();
    const pedido = pedidoDoPainel();
    expect(pedido.request.params.has('periodo')).toBe(false);
    pedido.flush(painel());
  });

  it('com pendentes não há Fechar: a linha leva aos pendentes daquela OS no período', async () => {
    await montar();
    expect(() => botao('Fechar', linhas()[1])).toThrow();
    const link = linhas()[1].querySelector<HTMLAnchorElement>('a')!;
    expect(texto(link)).toBe('Ver pendentes da OS 2/2026');
    expect(decodeURIComponent(link.getAttribute('href')!)).toBe(
      '/aprovacao?os=2/2026&inicio=2026-11-21&fim=2026-12-20',
    );
  });

  it('a OS fechada não tem Fechar nem pendentes para ver, e leva aos documentos dela', async () => {
    await montar();
    expect(() => botao('Fechar', linhas()[0])).toThrow();
    const links = Array.from(linhas()[0].querySelectorAll('a'));
    expect(links.map((a) => [texto(a), a.getAttribute('href')])).toEqual([
      ['Documentos da OS 1/2026', `/faturamento/${DEZEMBRO.id}/os/os1`],
    ]);
    expect(texto(linhas()[2])).not.toContain('Documentos');
  });

  it('a situação diz o próximo passo dos documentos, com destaque quando é do gestor', async () => {
    const naLista = [
      HORAS_REJEITADAS,
      NA_ETAPA.rst_a_enviar,
      NA_ETAPA.rst_a_validar,
      NA_ETAPA.concluido,
    ].map((d, i) => ({ ...fechadaCom(d), os: { ...OS1.os, id: `os${i}` } }));
    await montar(painel(naLista));
    const proximos = linhas().map((l) => {
      const situacao = l.querySelector('td[data-rotulo="Situação"]')!;
      expect(texto(situacao)).toContain('Fechada por Ana Souza em 22/12/2026');
      const passo = Array.from(situacao.querySelectorAll('small')).at(-1)!;
      return [texto(passo), passo.classList.contains('fechamento__atencao')];
    });
    expect(proximos).toEqual([
      ['relatório de horas rejeitado', true],
      ['aguardando o RST', false],
      ['valide o RST', true],
      ['termo assinado em 24/12/2026', false],
    ]);
  });

  it('fechar pede confirmação com os totais e envia os que a tela mostrou', async () => {
    await montar();
    await clicar('Fechar', linhas()[2]);
    const confirmacao = el.querySelector<HTMLElement>('.confirmacao')!;
    expect(texto(confirmacao)).toContain(
      'Fechar a OS 3/2026 em dezembro de 2026, com 96:00 h e R$ 9.600,00?',
    );
    expect(texto(confirmacao)).toContain('nada do período pode ser lançado, alterado nem excluído');
    expect(texto(confirmacao)).not.toContain('ainda não terminou');
    expect(document.activeElement).toBe(confirmacao);

    await clicar('Sim, fechar', confirmacao);
    expect(botao('Sim, fechar').disabled).toBe(true);
    const pedido = http.expectOne({ method: 'POST', url: rotaDaOs('os3') });
    expect(pedido.request.body).toEqual({ minutos: 5760, valor: '9600.00' });
    pedido.flush({ id: 'f1' }, { status: 201, statusText: 'Created' });
    await atualizar();
    pedidoDoPainel().flush(painel([{ ...OS3, fechamento: OS1.fechamento }]));
    await atualizar();
    expect(texto(el.querySelector('[role="status"]'))).toBe(
      'OS 3/2026 fechada em dezembro de 2026.',
    );
    expect(el.querySelector('.confirmacao')).toBeNull();
    expect(texto(linhas()[0])).toContain('Fechada');
    expect(document.activeElement).toBe(el.querySelector('#titulo-fechamento'));
  });

  it('num período que ainda não terminou, a confirmação avisa dos dias que faltam', async () => {
    await montar(painel([OS3], JANEIRO));
    await clicar('Fechar', linhas()[0]);
    expect(texto(el.querySelector('.confirmacao'))).toContain(
      'O período ainda não terminou: até 20/01/2027 ninguém lança horas nesta OS.',
    );
  });

  it('voltar da confirmação não envia nada e devolve o foco ao Fechar', async () => {
    await montar();
    await clicar('Fechar', linhas()[2]);
    await clicar('Voltar');
    expect(el.querySelector('.confirmacao')).toBeNull();
    expect(document.activeElement).toBe(botao('Fechar', linhas()[2]));
  });

  it('recusado pela API: mostra a mensagem, com o foco nela, e traz os números novos', async () => {
    await montar();
    await clicar('Fechar', linhas()[2]);
    await clicar('Sim, fechar');
    const mensagem = 'As horas da OS 3/2026 mudaram depois que você abriu a tela.';
    http
      .expectOne({ method: 'POST', url: rotaDaOs('os3') })
      .flush({ codigo: 'FE_ALTERADO_AGORA', mensagem }, ERRO_422);
    await atualizar();
    pedidoDoPainel().flush(painel([{ ...OS3, minutos: 6240, valor: '10400.00' }]));
    await atualizar();
    const alerta = el.querySelector('[role="alert"]');
    expect(texto(alerta)).toBe(mensagem);
    expect(document.activeElement).toBe(alerta);
    expect(texto(linhas()[0])).toContain('104:00 h');
    expect(el.querySelector('.confirmacao')).toBeNull();
  });

  it('o detalhe mostra as horas por item e por pessoa, e fecha no segundo clique', async () => {
    await montar();
    await clicar('Detalhar', linhas()[2]);
    expect(botao('Detalhar', linhas()[2]).getAttribute('aria-expanded')).toBe('true');
    http.expectOne({ method: 'GET', url: rotaDaOs('os3') }).flush(DETALHE);
    await atualizar();
    const detalhe = el.querySelector('.detalhe')!;
    expect(texto(detalhe)).toContain('Analista de Sistemas');
    expect(texto(detalhe)).toContain('96:00 h × R$ 100,00 = R$ 9.600,00');
    expect(Array.from(detalhe.querySelectorAll('.detalhe__pessoa')).map((p) => texto(p))).toEqual([
      'Bruno Lima 48:00 h',
      'Carla Dias 48:00 h',
    ]);
    await clicar('Detalhar', linhas()[2]);
    expect(el.querySelector('.detalhe')).toBeNull();
  });

  it('detalhe sem horas diz que não há; com erro, deixa tentar de novo', async () => {
    await montar();
    await clicar('Detalhar', linhas()[2]);
    http
      .expectOne(rotaDaOs('os3'))
      .flush(null, { status: 500, statusText: 'Internal Server Error' });
    await atualizar();
    await clicar('Tentar de novo', el.querySelector('.linha-detalhe')!);
    http.expectOne(rotaDaOs('os3')).flush({ itens: [], historico: [] });
    await atualizar();
    expect(texto(el.querySelector('.linha-detalhe'))).toBe('Nenhuma hora aprovada neste período.');
  });

  it('a resposta atrasada do detalhe de uma OS não aparece na outra', async () => {
    await montar();
    await clicar('Detalhar', linhas()[0]);
    const atrasado = http.expectOne(rotaDaOs('os1'));
    await clicar('Detalhar', linhas()[2]);
    expect(atrasado.cancelled).toBe(true);
    http.expectOne(rotaDaOs('os3')).flush(DETALHE);
    await atualizar();
    expect(el.querySelectorAll('.linha-detalhe')).toHaveLength(1);
  });

  const quadro = () =>
    Array.from(el.querySelectorAll('.linha-fornecedor')).map((l) =>
      Array.from(l.querySelectorAll('td')).map((c) => texto(c)),
    );

  it('por fornecedor: o que já fechou, o que está em aberto e o total', async () => {
    await montar();
    expect(quadro()).toEqual([
      [
        'Alfa Sistemas Ltda',
        '1 de 2',
        '10:00 h',
        'R$ 1.000,00',
        '80:00 h, R$ 8.000,00 2 pendentes',
      ],
      ['Gama Tecnologia Ltda', '1 de 1', '96:00 h', 'R$ 9.600,00', 'Nada'],
      ['Total', '2 de 3', '106:00 h', 'R$ 10.600,00', '80:00 h, R$ 8.000,00 2 pendentes'],
    ]);
  });

  it('com um fornecedor só, o total não se repete', async () => {
    const [alfa] = CONSOLIDADO.fornecedores;
    const { fornecedor: _, ...total } = alfa;
    await montar(painel([OS1, OS2], DEZEMBRO, { fornecedores: [alfa], total }));
    expect(quadro().map((l) => l[0])).toEqual(['Alfa Sistemas Ltda']);
  });

  it('sem OS no período, a tela diz isso e não mostra o quadro por fornecedor', async () => {
    await montar(painel([]));
    expect(texto(el.querySelector('.vazio'))).toBe(
      'Nenhuma OS das suas unidades em dezembro de 2026.',
    );
    expect(quadro()).toEqual([]);
  });

  it('sem nenhum período cadastrado, avisa e não mostra o seletor', async () => {
    await montar(painel([], null));
    expect(texto(el.querySelector('.vazio'))).toBe('Nenhum período cadastrado.');
    expect(el.querySelector('#periodo')).toBeNull();
  });

  it('erro ao carregar deixa tentar de novo', async () => {
    configurar(GESTOR);
    await criar();
    pedidoDoPainel().error(new ProgressEvent('error'));
    await atualizar();
    expect(texto(el.querySelector('[role="alert"]'))).toContain(
      'Não foi possível falar com o servidor.',
    );
    await clicar('Tentar de novo');
    pedidoDoPainel().flush(painel());
    await atualizar();
    expect(linhas()).toHaveLength(3);
  });

  it('conta sem pessoa ligada: avisa e não pede nada', async () => {
    configurar({ ...GESTOR, unidade: null });
    await criar();
    expect(texto(el.querySelector('[role="alert"]'))).toContain('não está ligada a uma pessoa');
  });

  it('outra conta na mesma tela: a lista da anterior some e a nova é pedida', async () => {
    await montar();
    await clicar('Fechar', linhas()[2]);
    TestBed.inject(Sessao).definir(DIEGO);
    await atualizar();
    expect(linhas()).toHaveLength(0);
    expect(el.querySelector('.confirmacao')).toBeNull();
    pedidoDoPainel().flush(painel([OS2]));
    await atualizar();
    expect(linhas()).toHaveLength(1);
  });

  it('a resposta do fechamento de outra conta não mexe na tela', async () => {
    await montar();
    await clicar('Fechar', linhas()[2]);
    await clicar('Sim, fechar');
    const antigo = http.expectOne({ method: 'POST', url: rotaDaOs('os3') });
    TestBed.inject(Sessao).definir(DIEGO);
    await atualizar();
    pedidoDoPainel().flush(painel([OS3]));
    await atualizar();
    antigo.flush({ id: 'f1' });
    await atualizar();
    expect(texto(el.querySelector('[role="status"]'))).toBe('');
    expect(botao('Fechar', linhas()[0]).disabled).toBe(false);
  });

  describe('filtros', () => {
    async function escolher(seletor: string, valor: string): Promise<void> {
      const s = el.querySelector<HTMLSelectElement>(seletor)!;
      s.value = valor;
      s.dispatchEvent(new Event('change'));
      await atualizar();
    }
    const rotulos = (seletor: string) =>
      Array.from(el.querySelectorAll(`${seletor} option`)).map((o) => texto(o));

    it('oferece as OS e os projetos do período, e filtrar pede de novo com o filtro', async () => {
      await montar();
      expect(rotulos('#filtro-os')).toEqual(['Todas', '1/2026', '2/2026', '3/2026']);
      expect(rotulos('#filtro-projeto')).toEqual([
        'Todos',
        'PRJ-001 Portal de Serviços',
        'PRJ-002 Agenda',
      ]);
      await escolher('#filtro-os', '2/2026');
      const porOs = pedidoDoPainel();
      expect(porOs.request.params.get('os')).toBe('2/2026');
      porOs.flush(painel([OS2]));
      await atualizar();
      expect(linhas()).toHaveLength(1);

      await escolher('#filtro-projeto', id(8));
      const porOsEProjeto = pedidoDoPainel();
      expect(porOsEProjeto.request.params.get('os')).toBe('2/2026');
      expect(porOsEProjeto.request.params.get('projeto')).toBe(id(8));
      porOsEProjeto.flush(painel([OS2]));
      await atualizar();

      // Trocar o período não perde os filtros.
      await escolher('#periodo', JANEIRO.id);
      const outroPeriodo = pedidoDoPainel();
      expect(outroPeriodo.request.params.get('periodo')).toBe(JANEIRO.id);
      expect(outroPeriodo.request.params.get('os')).toBe('2/2026');
      outroPeriodo.flush(painel([], JANEIRO));
      await atualizar();
      expect(texto(el.querySelector('.vazio'))).toBe(
        'Nenhuma OS em janeiro de 2027 com esses filtros.',
      );

      await clicar('Limpar filtros');
      const semFiltro = pedidoDoPainel();
      expect(semFiltro.request.params.keys()).toEqual(['periodo']);
      semFiltro.flush(painel());
      await atualizar();
      expect(() => botao('Limpar filtros')).toThrow();
    });

    it('a OS do endereço que não está no período continua no seletor', async () => {
      configurar(GESTOR);
      await TestBed.inject(Router)
        .navigateByUrl('/?os=9/2026&projeto=x')
        .catch(() => undefined);
      await criar();
      const pedido = pedidoDoPainel();
      expect(pedido.request.params.keys()).toEqual(['os']);
      pedido.flush(painel([]));
      await atualizar();
      expect(el.querySelector<HTMLSelectElement>('#filtro-os')!.value).toBe('9/2026');
    });
  });

  describe('período fechado por inteiro', () => {
    const FECHADO: Periodo = { ...DEZEMBRO, fechado: true };

    it('ninguém fecha nem reabre OS nele, e o administrador vê onde reabrir', async () => {
      conta = ADMIN;
      await montar(painel([OS1, OS3], FECHADO));
      const aviso = el.querySelector('.fechamento__trancado')!;
      expect(texto(aviso)).toContain('O período de dezembro de 2026 está fechado');
      expect(aviso.querySelector('a')?.getAttribute('href')).toBe('/periodos');
      expect(() => botao('Reabrir')).toThrow();
      expect(() => botao('Fechar')).toThrow();
      expect(texto(linhas()[0])).toContain('Documentos');
    });

    it('o gestor vê o aviso sem o link', async () => {
      await montar(painel([OS1], FECHADO));
      const aviso = el.querySelector('.fechamento__trancado')!;
      expect(texto(aviso)).toContain('nenhuma OS dele fecha nem reabre');
      expect(aviso.querySelector('a')).toBeNull();
    });
  });

  it('diz de quem são as OS: da unidade do gestor, ou de todas para o administrador', async () => {
    await montar();
    expect(texto(el.querySelector('.fechamento__sub'))).toBe(
      'Horas aprovadas das OS da unidade Diretoria de Tecnologia e das abaixo dela',
    );
    expect(() => botao('Reabrir')).toThrow();
    TestBed.inject(Sessao).definir(ADMIN);
    await atualizar();
    pedidoDoPainel().flush(painel());
    await atualizar();
    expect(texto(el.querySelector('.fechamento__sub'))).toBe(
      'Horas aprovadas das OS de todas as unidades',
    );
    expect(botao('Reabrir', linhas()[0])).toBeTruthy();
  });

  describe('reabrir', () => {
    beforeEach(() => (conta = ADMIN));

    const MOTIVO = 'A Carla esqueceu de lançar o dia 10.';
    const campo = () => el.querySelector<HTMLTextAreaElement>('#justificativa')!;

    async function abrir(): Promise<void> {
      await montar();
      await clicar('Reabrir', linhas()[0]);
    }

    async function escrever(valor: string): Promise<void> {
      campo().value = valor;
      campo().dispatchEvent(new Event('input'));
      await atualizar();
    }

    it('só a OS fechada tem Reabrir, e o formulário diz o que vai acontecer', async () => {
      await montar();
      expect(() => botao('Reabrir', linhas()[1])).toThrow();
      expect(() => botao('Reabrir', linhas()[2])).toThrow();
      await clicar('Reabrir', linhas()[0]);
      const form = texto(el.querySelector('.reabertura'));
      expect(form).toContain('Reabrir a OS 1/2026 em dezembro de 2026?');
      expect(form).toContain('10:00 h e R$ 1.000,00 deixam de contar no valor fechado');
      expect(form).not.toContain('documentos');
      expect(document.activeElement).toBe(campo());
    });

    it('com o relatório já disponibilizado, avisa que o caminho recomeça', async () => {
      await montar(painel([fechadaCom(NA_ETAPA.horas_a_validar)]));
      await clicar('Reabrir', linhas()[0]);
      expect(texto(el.querySelector('#aviso-reabrir'))).toContain(
        'Os documentos deixam de valer: depois de fechar de novo, o caminho recomeça no ' +
          'relatório de horas.',
      );
    });

    it('envia a justificativa e o fechamento que a tela mostrou', async () => {
      await abrir();
      await escrever(`  ${MOTIVO} `);
      await clicar('Confirmar reabertura');
      expect(botao('Confirmar reabertura').disabled).toBe(true);
      const pedido = http.expectOne({ method: 'POST', url: `${rotaDaOs('os1')}/reabrir` });
      expect(pedido.request.body).toEqual({ fechamentoId: 'f1', justificativa: MOTIVO });
      pedido.flush({ id: 'f1' });
      await atualizar();
      const reaberta = {
        ...OS1,
        fechamento: null,
        reabertura: { por: 'Ana Souza', em: '2026-12-22' },
      };
      pedidoDoPainel().flush(painel([reaberta]));
      await atualizar();
      expect(texto(el.querySelector('[role="status"]'))).toBe(
        'OS 1/2026 reaberta em dezembro de 2026.',
      );
      expect(el.querySelector('.reabertura')).toBeNull();
      expect(texto(linhas()[0])).toContain('Aberta reaberta por Ana Souza em 22/12/2026');
      expect(botao('Fechar', linhas()[0])).toBeTruthy();
      expect(document.activeElement).toBe(el.querySelector('#titulo-fechamento'));
    });

    it('justificativa curta não sai da tela, e o contador mostra quanto falta', async () => {
      await abrir();
      await escrever('  Faltou o dia 10  ');
      expect(texto(el.querySelector('.reabertura .campo__ajuda'))).toContain('15 de 20 caracteres');
      await clicar('Confirmar reabertura');
      expect(texto(el.querySelector('.reabertura .campo__erro'))).toBe(
        'A justificativa precisa ter pelo menos 20 caracteres.',
      );
      expect(campo().getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(campo());
    });

    it('com a rede fora, o texto escrito não se perde', async () => {
      await abrir();
      await escrever(MOTIVO);
      await clicar('Confirmar reabertura');
      http
        .expectOne({ method: 'POST', url: `${rotaDaOs('os1')}/reabrir` })
        .error(new ProgressEvent('error'));
      await atualizar();
      pedidoDoPainel().error(new ProgressEvent('error'));
      await atualizar();
      expect(document.activeElement).toBe(el.querySelector('[role="alert"]'));
      await clicar('Tentar de novo');
      pedidoDoPainel().flush(painel());
      await atualizar();
      expect(campo().value).toBe(MOTIVO);
    });

    it('numa OS que não está ativa, avisa que lançar continua bloqueado', async () => {
      await montar(painel([{ ...OS1, os: { ...OS1.os, situacao: 'concluida' } }]));
      await clicar('Reabrir', linhas()[0]);
      const form = texto(el.querySelector('.reabertura'));
      expect(form).toContain('lançar e corrigir horas nela continua bloqueado');
      expect(form).not.toContain('voltam a poder');
    });

    it('se outro gestor já reabriu, o formulário fecha e a mensagem explica', async () => {
      await abrir();
      await escrever(MOTIVO);
      await clicar('Confirmar reabertura');
      const mensagem = 'A OS 1/2026 não está fechada no período de dezembro de 2026.';
      http
        .expectOne({ method: 'POST', url: `${rotaDaOs('os1')}/reabrir` })
        .flush({ codigo: 'FE_NAO_FECHADO', mensagem }, ERRO_422);
      await atualizar();
      pedidoDoPainel().flush(painel([{ ...OS1, fechamento: null }]));
      await atualizar();
      expect(texto(el.querySelector('[role="alert"]'))).toBe(mensagem);
      expect(el.querySelector('.reabertura')).toBeNull();
    });

    it('voltar fecha sem enviar, devolve o foco e não guarda o texto para outra OS', async () => {
      await abrir();
      await escrever(MOTIVO);
      await clicar('Voltar');
      expect(el.querySelector('.reabertura')).toBeNull();
      expect(document.activeElement).toBe(botao('Reabrir', linhas()[0]));
      await clicar('Reabrir', linhas()[0]);
      expect(campo().value).toBe('');
    });

    async function historicoDe(reabertos: object[]): Promise<string[]> {
      await montar();
      await clicar('Detalhar', linhas()[2]);
      http.expectOne(rotaDaOs('os3')).flush({ ...DETALHE, historico: reabertos });
      await atualizar();
      return Array.from(el.querySelectorAll('.historico__item')).map((i) => texto(i));
    }
    const REABERTO = {
      id: 'f0',
      minutos: 5700,
      valor: '9500.00',
      fechadoPor: 'Ana Souza',
      fechadoEm: '2026-12-21',
      reabertoPor: 'Diego Alves',
      reabertoEm: '2026-12-22',
      justificativa: MOTIVO,
      documentos: NA_ETAPA.horas_a_disponibilizar,
    };

    it('o detalhe mostra o histórico: quem fechou, quem reabriu e por quê', async () => {
      expect(await historicoDe([REABERTO])).toEqual([
        'Fechada por Ana Souza em 21/12/2026, com 95:00 h e R$ 9.500,00. ' +
          `Reaberta por Diego Alves em 22/12/2026: “${MOTIVO}”`,
      ]);
    });

    it('o histórico diz até onde os documentos tinham chegado', async () => {
      const etapas = ['horas_a_validar', 'rst_a_validar', 'termo_a_assinar', 'concluido'] as const;
      const itens = await historicoDe(
        etapas.map((e) => ({ ...REABERTO, id: e, documentos: NA_ETAPA[e] })),
      );
      expect(itens.map((i) => i.split('” ')[1])).toEqual([
        'O relatório de horas disponibilizado em 23/12/2026 deixou de valer.',
        'O RST enviado em 23/12/2026 deixou de valer.',
        'O termo emitido em 23/12/2026 deixou de valer.',
        'O termo assinado em 24/12/2026 deixou de valer.',
      ]);
    });
  });

  describe('exportar em CSV', () => {
    const rotaDoCsv = `/api/fechamento/${DEZEMBRO.id}/csv`;

    afterEach(() => vi.restoreAllMocks());

    it('baixa o arquivo do período que está na tela', async () => {
      const criarUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
      const soltarUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
      let baixado = '';
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        baixado = `${this.download} ${this.href}`;
      });
      await montar();
      await clicar('Exportar CSV');
      expect(botao('Exportando').disabled).toBe(true);
      const pedido = http.expectOne({ method: 'GET', url: rotaDoCsv });
      expect(pedido.request.responseType).toBe('blob');
      const arquivo = new Blob(['a;b']);
      pedido.flush(arquivo, {
        headers: { 'Content-Disposition': 'attachment; filename="faturamento-2026-12.csv"' },
      });
      await atualizar();
      expect(criarUrl).toHaveBeenCalledWith(arquivo);
      expect(baixado).toBe('faturamento-2026-12.csv blob:x');
      await vi.waitFor(() => expect(soltarUrl).toHaveBeenCalledWith('blob:x'));
      expect(botao('Exportar CSV').disabled).toBe(false);
      expect(texto(el.querySelector('[role="status"]'))).toBe(
        'Arquivo de dezembro de 2026 exportado.',
      );
    });

    it('sem nenhuma OS fechada, o botão fica desligado e a tela diz por quê', async () => {
      await montar(painel([OS2, OS3]));
      expect(botao('Exportar CSV').disabled).toBe(true);
      expect(texto(el)).toContain('Feche uma OS para exportar');
    });

    it('se falhar, mostra o erro e deixa tentar de novo', async () => {
      await montar();
      await clicar('Exportar CSV');
      http
        .expectOne(rotaDoCsv)
        .flush(new Blob(['{}']), { status: 500, statusText: 'Internal Server Error' });
      await vi.waitFor(() => expect(el.querySelector('.fechamento__erro')).toBeTruthy());
      await atualizar();
      expect(texto(el.querySelector('.fechamento__erro'))).toContain('Tente de novo');
      expect(botao('Exportar CSV').disabled).toBe(false);
    });

    it('trocar de período antes da resposta não baixa o arquivo do anterior', async () => {
      const criarUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
      await montar();
      await clicar('Exportar CSV');
      const pedido = http.expectOne(rotaDoCsv);
      const seletor = el.querySelector<HTMLSelectElement>('#periodo')!;
      seletor.value = JANEIRO.id;
      seletor.dispatchEvent(new Event('change'));
      await atualizar();
      pedidoDoPainel().flush(painel([OS1], JANEIRO));
      await atualizar();
      if (!pedido.cancelled) pedido.flush(new Blob(['a']));
      expect(criarUrl).not.toHaveBeenCalled();
      expect(botao('Exportar CSV').disabled).toBe(false);
    });
  });
});
