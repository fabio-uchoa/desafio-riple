import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { Conta, Sessao } from '../../acesso/sessao';
import { ATE, comSessao, GESTOR } from '../../acesso/sessao-de-teste';
import { Fila, LancamentoDaFila } from '../apontamentos.api';
import { fixarHoje } from '../../ordens-servico/situacao-os';
import { Aprovacao } from './aprovacao';

const PENDENTES: LancamentoDaFila[] = [
  {
    id: 'a1',
    data: '2026-12-22',
    entrada: '08:00',
    saida: '16:30',
    minutos: 450,
    almoco: 60,
    atividade: 'Ajuste no relatório de horas',
    versao: 1,
    pessoa: { id: 'p3', nome: 'Carla Dias' },
    itemOsId: 'i1',
    os: { id: 'os2', numero: '2/2026', situacao: 'ativa' },
    perfil: 'Analista de Sistemas',
    periodoFechado: false,
  },
  {
    id: 'a2',
    data: '2026-12-22',
    entrada: '09:00',
    saida: '18:00',
    minutos: 480,
    almoco: 60,
    atividade: 'Correção do cadastro',
    versao: 0,
    pessoa: { id: 'p2', nome: 'Bruno Lima' },
    itemOsId: 'i2',
    os: { id: 'os3', numero: '3/2026', situacao: 'ativa' },
    perfil: 'Desenvolvedor',
    periodoFechado: false,
  },
  {
    id: 'a3',
    data: '2026-12-19',
    entrada: null,
    saida: null,
    minutos: 480,
    almoco: 0,
    atividade: 'Reunião de alinhamento',
    versao: 0,
    pessoa: { id: 'p3', nome: 'Carla Dias' },
    itemOsId: 'i1',
    os: { id: 'os2', numero: '2/2026', situacao: 'ativa' },
    perfil: 'Analista de Sistemas',
    periodoFechado: false,
  },
];

/** Gestor de outra diretoria, como o Diego nos dados de exemplo. */
const DIEGO: Conta = {
  ...GESTOR,
  id: 'u-diego',
  nome: 'Diego Alves',
  email: 'diego@exemplo.test',
  unidade: { id: 'un-adm', nome: 'Diretoria Administrativa' },
};

/** Conta gestora sem pessoa ligada: a API não teria unidade para devolver. */
const GESTOR_SEM_PESSOA: Conta = { ...GESTOR, id: 'u-sem-pessoa', unidade: null };

/** A resposta da API para a aba de pendentes, com as duas OS no seletor. */
const filaDe = (lancamentos: LancamentoDaFila[]): Fila => ({
  lancamentos,
  os: [
    { id: 'os2', numero: '2/2026' },
    { id: 'os3', numero: '3/2026' },
  ],
  contagens: { pendentes: lancamentos.length, aprovados: 11 },
});

const ERRO_422 = { status: 422, statusText: 'Unprocessable Entity' };

describe('Aprovacao', () => {
  let fixture: ComponentFixture<Aprovacao>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        comSessao(GESTOR),
        fixarHoje('2026-12-22'),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    verificar();
  });

  function pedidoDosPendentes(): TestRequest {
    return http.expectOne((r) => r.url === '/api/aprovacao' && r.method === 'GET');
  }

  function pedidoDeAprovar(): TestRequest {
    return http.expectOne((r) => r.url === '/api/aprovacao/aprovar' && r.method === 'POST');
  }

  function pedidoDeRecusar(id: string): TestRequest {
    return http.expectOne((r) => r.url === `/api/aprovacao/${id}/recusar` && r.method === 'POST');
  }

  /** Os horários do dia só servem à prévia da conta: quem quer conferir responde antes. */
  const pedidosDoDia = () => http.match((r) => r.url.endsWith('/dia'));
  function verificar(): void {
    pedidosDoDia();
    http.verify();
  }

  async function atualizar(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function montar(pendentes = PENDENTES): Promise<void> {
    fixture = TestBed.createComponent(Aprovacao);
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
    pedidoDosPendentes().flush(filaDe(pendentes));
    await atualizar();
  }

  function campo<T extends HTMLElement>(seletor: string, dentro: ParentNode = el): T {
    const achado = dentro.querySelector<T>(seletor);
    if (!achado) throw new Error(`não achei ${seletor}`);
    return achado;
  }

  function botao(texto: string, dentro: ParentNode = el): HTMLButtonElement {
    const achado = Array.from(dentro.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.replace(/\s+/g, ' ').trim().startsWith(texto),
    );
    if (!achado) throw new Error(`não achei o botão ${texto}`);
    return achado;
  }

  function linhas(): HTMLTableRowElement[] {
    return Array.from(el.querySelectorAll<HTMLTableRowElement>('tbody tr.linha-pendente'));
  }

  it('mostra o horário de cada lançamento, e "—" no que não tem', async () => {
    await montar();
    const horario = (l: HTMLElement) =>
      campo('[data-rotulo="Horas"] .aprovacao__horario', l)
        .textContent?.replace(/\s+/g, ' ')
        .trim();
    expect(linhas().map(horario)).toEqual([
      'Horário: 08:00 às 16:30 menos 1:00 de almoço',
      'Horário: 09:00 às 18:00 menos 1:00 de almoço',
      'Horário: —',
    ]);
  });

  function marcar(caixa: HTMLInputElement): void {
    caixa.click();
  }

  function caixaDa(linha: HTMLElement): HTMLInputElement {
    return campo<HTMLInputElement>('input[type="checkbox"]', linha);
  }

  function digitarMotivo(texto: string): void {
    const c = campo<HTMLTextAreaElement>('#campo-motivo');
    c.value = texto;
    c.dispatchEvent(new Event('input'));
  }

  function texto(no: Element | null): string {
    return no?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  it('lista os pendentes com o resumo', async () => {
    await montar();
    expect(texto(el.querySelector('h1'))).toBe('Aprovação');
    expect(texto(el)).toContain(
      'Lançamentos das OS da unidade Diretoria de Tecnologia e das abaixo dela',
    );
    expect(texto(campo('.aprovacao__resumo'))).toBe('3 lançamentos · 23:30 h');

    expect(linhas().length).toBe(3);
    const [primeira, , terceira] = linhas();
    expect(texto(primeira)).toContain('22/12');
    expect(texto(primeira)).toContain('Carla Dias');
    expect(texto(primeira)).toContain('2/2026 · Analista de Sistemas');
    expect(texto(primeira)).toContain('7:30');
    expect(texto(primeira)).toContain('Ajuste no relatório de horas');
    expect(texto(terceira)).toContain('19/12');
    // As horas em número estreito.
    expect(texto(primeira.querySelector('.numero-estreito'))).toBe('7:30');
    expect(botao('Aprovar', primeira)).toBeTruthy();
    expect(botao('Recusar', primeira)).toBeTruthy();
    expect(botao('Aprovar selecionados (0)').disabled).toBe(true);
  });

  it('um lançamento só fala no singular', async () => {
    await montar([PENDENTES[0]]);
    expect(texto(campo('.aprovacao__resumo'))).toBe('1 lançamento · 7:30 h');
  });

  it('aprovar uma linha envia { ids: [id] }', async () => {
    await montar();
    botao('Aprovar', linhas()[1]).click();
    await atualizar();
    const req = pedidoDeAprovar();
    expect(req.request.body).toEqual({ lancamentos: [{ id: 'a2', versao: 0 }] });
    req.flush({ aprovados: 1 });
    await atualizar();

    pedidoDosPendentes().flush(filaDe([PENDENTES[0], PENDENTES[2]]));
    await atualizar();
    expect(linhas().length).toBe(2);
    expect(texto(campo('[role="status"].aprovacao__status'))).toBe('1 lançamento aprovado.');
  });

  it('aprovar selecionados envia os ids marcados', async () => {
    await montar();
    marcar(caixaDa(linhas()[0]));
    marcar(caixaDa(linhas()[2]));
    await atualizar();
    const lote = botao('Aprovar selecionados');
    expect(texto(lote)).toBe('Aprovar selecionados (2)');
    expect(lote.disabled).toBe(false);

    lote.click();
    await atualizar();
    const req = pedidoDeAprovar();
    expect(req.request.body).toEqual({
      lancamentos: [
        { id: 'a1', versao: 1 },
        { id: 'a3', versao: 0 },
      ],
    });
    req.flush({ aprovados: 2 });
    await atualizar();

    pedidoDosPendentes().flush(filaDe([PENDENTES[1]]));
    await atualizar();
    expect(texto(campo('.aprovacao__status'))).toBe('2 lançamentos aprovados.');
    // A seleção recomeça depois da recarga.
    expect(texto(botao('Aprovar selecionados'))).toBe('Aprovar selecionados (0)');
    expect(caixaDa(linhas()[0]).checked).toBe(false);
  });

  it('a caixa "Selecionar todos" da barra marca e desmarca todos', async () => {
    await montar();
    // Fica na barra da folha, fora do cabeçalho da tabela, para existir também no celular.
    expect(el.querySelector('thead input[type="checkbox"]')).toBeNull();
    const todos = campo<HTMLInputElement>('.folha__ferramentas input[type="checkbox"]');
    expect(todos.getAttribute('aria-label')).toBe('Selecionar todos os lançamentos');
    expect(texto(campo('.aprovacao__todos'))).toBe('Selecionar todos');
    marcar(caixaDa(linhas()[0]));
    await atualizar();
    expect(todos.indeterminate).toBe(true);

    marcar(todos);
    await atualizar();
    expect(linhas().every((l) => caixaDa(l).checked)).toBe(true);
    expect(todos.checked).toBe(true);
    expect(texto(botao('Aprovar selecionados'))).toBe('Aprovar selecionados (3)');

    marcar(todos);
    await atualizar();
    expect(linhas().some((l) => caixaDa(l).checked)).toBe(false);
    expect(botao('Aprovar selecionados').disabled).toBe(true);
  });

  it('o lote seleciona no máximo 200 e avisa; as demais caixas ficam desabilitadas', async () => {
    const muitos: LancamentoDaFila[] = Array.from({ length: 250 }, (_, i) => ({
      ...PENDENTES[0],
      id: `m${i}`,
    }));
    await montar(muitos);
    expect(el.textContent).toContain('O lote aprova até 200 lançamentos de cada vez.');
    const todos = campo<HTMLInputElement>('.folha__ferramentas input[type="checkbox"]');
    marcar(todos);
    await atualizar();
    expect(texto(botao('Aprovar selecionados'))).toBe('Aprovar selecionados (200)');
    expect(todos.checked).toBe(true);
    expect(caixaDa(linhas()[199]).checked).toBe(true);
    expect(caixaDa(linhas()[199]).disabled).toBe(false);
    expect(caixaDa(linhas()[200]).checked).toBe(false);
    expect(caixaDa(linhas()[200]).disabled).toBe(true);

    // Desmarcar uma libera as demais.
    marcar(caixaDa(linhas()[0]));
    await atualizar();
    expect(caixaDa(linhas()[200]).disabled).toBe(false);
    expect(todos.indeterminate).toBe(true);

    marcar(caixaDa(linhas()[0]));
    await atualizar();
    marcar(todos);
    await atualizar();
    expect(texto(botao('Aprovar selecionados'))).toBe('Aprovar selecionados (0)');
  });

  it('sem passar de 200 na fila, não mostra o aviso do lote', async () => {
    await montar();
    expect(el.textContent).not.toContain('O lote aprova até 200');
  });

  it('recusar sem motivo não envia e mostra o erro do campo', async () => {
    await montar();
    botao('Recusar', linhas()[0]).click();
    await atualizar();
    // O campo abre só na linha pedida.
    expect(el.querySelectorAll('#campo-motivo').length).toBe(1);
    expect(texto(campo('.linha-recusa'))).toContain('Motivo da recusa');

    botao('Confirmar recusa').click();
    await atualizar();
    expect(texto(campo('#erro-motivo'))).toBe('Informe o motivo da recusa.');
    expect(campo('#campo-motivo').getAttribute('aria-invalid')).toBe('true');

    digitarMotivo('   ');
    botao('Confirmar recusa').click();
    await atualizar();
    expect(texto(campo('#erro-motivo'))).toBe('Informe o motivo da recusa.');

    digitarMotivo('x'.repeat(501));
    botao('Confirmar recusa').click();
    await atualizar();
    expect(texto(campo('#erro-motivo'))).toBe('O motivo tem até 500 caracteres.');

    http.expectNone((r) => r.url.includes('/recusar'));
  });

  it('cancelar fecha o campo de motivo sem requisição', async () => {
    await montar();
    botao('Recusar', linhas()[0]).click();
    await atualizar();
    botao('Cancelar', campo('.linha-recusa')).click();
    await atualizar();
    expect(el.querySelector('#campo-motivo')).toBeNull();
    http.expectNone((r) => r.url.includes('/recusar'));
  });

  it('abrir a recusa de outra linha fecha a anterior', async () => {
    await montar();
    botao('Recusar', linhas()[0]).click();
    await atualizar();
    digitarMotivo('Falta detalhar');
    botao('Recusar', linhas()[1]).click();
    await atualizar();
    expect(el.querySelectorAll('#campo-motivo').length).toBe(1);
    expect(campo<HTMLTextAreaElement>('#campo-motivo').value).toBe('');
    // A linha de recusa fica logo abaixo da segunda linha.
    expect(linhas()[1].nextElementSibling?.classList.contains('linha-recusa')).toBe(true);
  });

  it('recusar com motivo envia e recarrega', async () => {
    await montar();
    botao('Recusar', linhas()[0]).click();
    await atualizar();
    digitarMotivo('  falta detalhar a atividade  ');
    botao('Confirmar recusa').click();
    await atualizar();
    const req = pedidoDeRecusar('a1');
    expect(req.request.body).toEqual({ motivo: 'falta detalhar a atividade', versao: 1 });
    req.flush({ id: 'a1' });
    await atualizar();

    pedidoDosPendentes().flush(filaDe([PENDENTES[1], PENDENTES[2]]));
    await atualizar();
    expect(linhas().length).toBe(2);
    expect(el.querySelector('#campo-motivo')).toBeNull();
    expect(texto(campo('.aprovacao__status'))).toBe('Lançamento recusado.');
  });

  it('422 no lote mostra a mensagem e recarrega a fila', async () => {
    await montar();
    marcar(campo<HTMLInputElement>('.folha__ferramentas input[type="checkbox"]'));
    await atualizar();
    botao('Aprovar selecionados').click();
    await atualizar();
    pedidoDeAprovar().flush(
      {
        codigo: 'AP_NAO_PENDENTE',
        mensagem: 'O lançamento de 22/12 de Bruno Lima já foi recusado.',
      },
      ERRO_422,
    );
    await atualizar();

    // A fila recarrega: o lançamento recusado em outra aba sai, os outros continuam pendentes.
    pedidoDosPendentes().flush(filaDe([PENDENTES[0], PENDENTES[2]]));
    await atualizar();
    expect(linhas().length).toBe(2);
    const alerta = campo('.aprovacao__erro[role="alert"]');
    expect(texto(alerta)).toContain('O lançamento de 22/12 de Bruno Lima já foi recusado.');
    expect(texto(campo('.aprovacao__status'))).toBe('');
    expect(texto(botao('Aprovar selecionados'))).toBe('Aprovar selecionados (0)');

    // A mensagem fica até a próxima ação.
    botao('Aprovar', linhas()[0]).click();
    await atualizar();
    expect(el.querySelector('.aprovacao__erro')).toBeNull();
    pedidoDeAprovar().flush({ aprovados: 1 });
    await atualizar();
    pedidoDosPendentes().flush(filaDe([PENDENTES[2]]));
    await atualizar();
  });

  it('422 na recusa mostra a mensagem e recarrega a fila', async () => {
    await montar();
    botao('Recusar', linhas()[1]).click();
    await atualizar();
    digitarMotivo('Não é desta OS');
    botao('Confirmar recusa').click();
    await atualizar();
    pedidoDeRecusar('a2').flush(
      { codigo: 'AP_NAO_PENDENTE', mensagem: 'O lançamento já foi aprovado.' },
      ERRO_422,
    );
    await atualizar();
    pedidoDosPendentes().flush(filaDe([PENDENTES[0], PENDENTES[2]]));
    await atualizar();
    expect(texto(campo('.aprovacao__erro'))).toContain('O lançamento já foi aprovado.');
    // A linha saiu da fila: o campo de motivo dela fecha.
    expect(el.querySelector('#campo-motivo')).toBeNull();
  });

  it('com uma ação no ar, os botões ficam desabilitados e não enviam de novo', async () => {
    await montar();
    marcar(caixaDa(linhas()[0]));
    await atualizar();
    botao('Aprovar', linhas()[1]).click();
    await atualizar();
    const req = pedidoDeAprovar();

    expect(botao('Aprovar', linhas()[0]).disabled).toBe(true);
    expect(botao('Recusar', linhas()[0]).disabled).toBe(true);
    expect(botao('Aprovar selecionados').disabled).toBe(true);
    botao('Aprovar', linhas()[0]).dispatchEvent(new Event('click'));
    botao('Aprovar selecionados').dispatchEvent(new Event('click'));
    botao('Recusar', linhas()[0]).dispatchEvent(new Event('click'));
    await atualizar();
    http.expectNone((r) => r.url === '/api/aprovacao/aprovar');
    expect(el.querySelector('#campo-motivo')).toBeNull();

    req.flush({ aprovados: 1 });
    await atualizar();
    pedidoDosPendentes().flush(filaDe([PENDENTES[0], PENDENTES[2]]));
    await atualizar();
    expect(botao('Aprovar', linhas()[0]).disabled).toBe(false);
  });

  it('no 422, o foco vai para o alerta depois da recarga', async () => {
    await montar();
    const aprovar = botao('Aprovar', linhas()[1]);
    aprovar.focus();
    aprovar.click();
    await atualizar();
    pedidoDeAprovar().flush(
      { codigo: 'AP_NAO_PENDENTE', mensagem: 'O lançamento já foi recusado.' },
      ERRO_422,
    );
    await atualizar();
    pedidoDosPendentes().flush(filaDe([PENDENTES[0], PENDENTES[2]]));
    await atualizar();
    const alerta = campo<HTMLElement>('.aprovacao__erro');
    expect(alerta.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(alerta);
  });

  it('Recusar na linha já aberta fecha a recusa', async () => {
    await montar();
    const recusar = botao('Recusar', linhas()[0]);
    recusar.click();
    await atualizar();
    expect(recusar.getAttribute('aria-expanded')).toBe('true');
    digitarMotivo('Falta detalhar');

    recusar.click();
    await atualizar();
    expect(el.querySelector('#campo-motivo')).toBeNull();
    expect(recusar.getAttribute('aria-expanded')).toBe('false');

    // Reabrir começa com o campo vazio.
    recusar.click();
    await atualizar();
    expect(campo<HTMLTextAreaElement>('#campo-motivo').value).toBe('');
    http.expectNone((r) => r.url.includes('/recusar'));
  });

  it('o aria-busy de Aprovar selecionados só liga na aprovação em lote', async () => {
    await montar();
    botao('Aprovar', linhas()[0]).click();
    await atualizar();
    expect(botao('Aprovar selecionados').getAttribute('aria-busy')).toBeNull();
    pedidoDeAprovar().flush({ aprovados: 1 });
    await atualizar();
    pedidoDosPendentes().flush(filaDe([PENDENTES[1], PENDENTES[2]]));
    await atualizar();

    marcar(caixaDa(linhas()[0]));
    await atualizar();
    botao('Aprovar selecionados').click();
    await atualizar();
    expect(botao('Aprovar selecionados').getAttribute('aria-busy')).toBe('true');
    pedidoDeAprovar().flush({ aprovados: 1 });
    await atualizar();
    expect(botao('Aprovar selecionados').getAttribute('aria-busy')).toBeNull();
    pedidoDosPendentes().flush(filaDe([PENDENTES[2]]));
    await atualizar();
  });

  it('o nome dos botões e das caixas diz pessoa, horas, dia e OS', async () => {
    await montar();
    const [primeira] = linhas();
    const descricao = 'o lançamento de Carla Dias, 7:30 h em 22/12, 2/2026';
    expect(texto(botao('Aprovar', primeira))).toBe(`Aprovar ${descricao}`);
    expect(texto(botao('Recusar', primeira))).toBe(`Recusar ${descricao}`);
    expect(caixaDa(primeira).getAttribute('aria-label')).toBe(`Selecionar ${descricao}`);
  });

  it('vazio mostra o aviso', async () => {
    await montar([]);
    expect(texto(el)).toContain('Nenhum lançamento pendente nas OS das suas unidades.');
    expect(el.querySelector('table')).toBeNull();
    expect(() => botao('Aprovar selecionados')).toThrow();
  });

  it('erro ao carregar a fila mostra a mensagem e tenta de novo', async () => {
    fixture = TestBed.createComponent(Aprovacao);
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
    expect(el.querySelector('.esqueleto')).not.toBeNull();
    pedidoDosPendentes().flush(null, { status: 0, statusText: 'Unknown Error' });
    await atualizar();
    expect(texto(el)).toContain('Não foi possível falar com o servidor.');
    botao('Tentar de novo').click();
    await atualizar();
    pedidoDosPendentes().flush(filaDe(PENDENTES));
    await atualizar();
    expect(linhas().length).toBe(3);
  });

  // ---- abas e filtros (DN-33) ----

  /** Monta a tela já no endereço dado; devolve os parâmetros pedidos à API. */
  async function montarEm(url: string, fila = filaDe(PENDENTES)): Promise<string> {
    await TestBed.inject(Router).navigateByUrl(url);
    fixture = TestBed.createComponent(Aprovacao);
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
    return responder(fila);
  }

  async function responder(fila: Fila): Promise<string> {
    const pedido = pedidoDosPendentes();
    pedido.flush(fila);
    await atualizar();
    return decodeURIComponent(pedido.request.params.toString());
  }

  const aba = (nome: string) => botao(nome, campo('.abas'));
  const url = () => decodeURIComponent(TestBed.inject(Router).url);

  function mudar(seletor: string, valor: string): void {
    const c = campo<HTMLInputElement | HTMLSelectElement>(seletor);
    c.value = valor;
    c.dispatchEvent(new Event('change'));
  }

  it('abre em Pendentes, com a contagem das duas abas', async () => {
    expect(await montarEm('/')).toBe('situacao=pendente');
    expect(texto(aba('Pendentes'))).toBe('Pendentes 3');
    expect(texto(aba('Aprovados'))).toBe('Aprovados 11');
    expect(aba('Pendentes').getAttribute('aria-current')).toBe('true');
    expect(aba('Aprovados').hasAttribute('aria-current')).toBe(false);
  });

  it('a aba Aprovados vai para o endereço e só permite editar', async () => {
    await montarEm('/');
    aba('Aprovados').click();
    await atualizar();
    // Enquanto carrega, as linhas da outra aba já saíram e a barra continua.
    expect(linhas().length).toBe(0);
    expect(el.querySelector('.esqueleto')).not.toBeNull();
    expect(await responder(filaDe(PENDENTES))).toBe('situacao=aprovado');
    expect(url()).toBe('/?situacao=aprovado');
    expect(aba('Aprovados').getAttribute('aria-current')).toBe('true');
    expect(linhas().length).toBe(3);
    expect(el.querySelector('input[type="checkbox"]')).toBeNull();
    expect(
      Array.from(linhas()[0].querySelectorAll('button')).map((b) => texto(b).split(' ')[0]),
    ).toEqual(['Editar']);
    expect(() => botao('Aprovar selecionados')).toThrow();

    aba('Pendentes').click();
    await atualizar();
    expect(await responder(filaDe(PENDENTES))).toBe('situacao=pendente');
    expect(url()).toBe('/');
  });

  it('os filtros do endereço vão no pedido e aparecem nos campos', async () => {
    const pedido = await montarEm('/?situacao=aprovado&os=2/2026&inicio=2026-12-01&fim=2026-12-31');
    expect(pedido).toBe('situacao=aprovado&os=2/2026&inicio=2026-12-01&fim=2026-12-31');
    expect(campo<HTMLSelectElement>('#filtro-os').value).toBe('2/2026');
    expect(campo<HTMLInputElement>('#filtro-inicio').value).toBe('2026-12-01');
    expect(campo<HTMLInputElement>('#filtro-fim').value).toBe('2026-12-31');
  });

  it('valor inválido no endereço é ignorado', async () => {
    expect(await montarEm('/?situacao=recusado&os=abc&inicio=2026-02-30&fim=ontem')).toBe(
      'situacao=pendente',
    );
    expect(() => botao('Limpar filtros')).toThrow();
  });

  it('a OS do endereço que não está na lista continua escolhida no seletor', async () => {
    await montarEm('/?os=9/2026', filaDe([]));
    expect(campo<HTMLSelectElement>('#filtro-os').value).toBe('9/2026');
    expect(texto(el)).toContain('Nenhum lançamento pendente com esses filtros.');
  });

  it('mudar o filtro limpa a seleção, e "Selecionar todos" marca só o filtrado', async () => {
    await montarEm('/');
    marcar(campo<HTMLInputElement>('.aprovacao__todos input'));
    await atualizar();
    expect(texto(botao('Aprovar selecionados'))).toBe('Aprovar selecionados (3)');

    mudar('#filtro-os', '2/2026');
    await atualizar();
    expect(await responder(filaDe([PENDENTES[0], PENDENTES[2]]))).toBe(
      'situacao=pendente&os=2/2026',
    );
    expect(url()).toBe('/?os=2/2026');
    expect(texto(botao('Aprovar selecionados'))).toBe('Aprovar selecionados (0)');

    marcar(campo<HTMLInputElement>('.aprovacao__todos input'));
    await atualizar();
    botao('Aprovar selecionados').click();
    await atualizar();
    const aprovar = pedidoDeAprovar();
    expect(aprovar.request.body).toEqual({
      lancamentos: [
        { id: 'a1', versao: 1 },
        { id: 'a3', versao: 0 },
      ],
    });
    aprovar.flush({ aprovados: 2 });
    await atualizar();
    // A recarga depois da ação mantém o filtro.
    expect(await responder(filaDe([]))).toBe('situacao=pendente&os=2/2026');
  });

  it('as datas filtram; a data digitada pela metade espera', async () => {
    await montarEm('/');
    mudar('#filtro-inicio', '0002-12-01');
    await atualizar();
    http.expectNone((r) => r.url === '/api/aprovacao');
    mudar('#filtro-inicio', '2026-12-20');
    await atualizar();
    expect(await responder(filaDe([PENDENTES[0]]))).toBe('situacao=pendente&inicio=2026-12-20');
    mudar('#filtro-fim', '2026-12-31');
    await atualizar();
    expect(await responder(filaDe([PENDENTES[0]]))).toBe(
      'situacao=pendente&inicio=2026-12-20&fim=2026-12-31',
    );
  });

  it('sair do campo com a data pela metade volta a mostrar o filtro que está valendo', async () => {
    await montarEm('/?inicio=2026-12-01');
    const inicio = campo<HTMLInputElement>('#filtro-inicio');
    mudar('#filtro-inicio', '0202-12-01');
    inicio.dispatchEvent(new Event('blur'));
    await atualizar();
    expect(inicio.value).toBe('2026-12-01');
    http.expectNone((r) => r.url === '/api/aprovacao');
  });

  it('aprovar com uma edição aberta segura o Salvar dela', async () => {
    await montarEm('/');
    await abrirEdicao(0);
    pedidoDosItens('a1').flush([]);
    botao('Aprovar', linhas()[1]).click();
    await atualizar();
    expect(botao('Salvar alteração').disabled).toBe(true);
    pedidoDeAprovar().flush({ aprovados: 1 });
    await atualizar();
    await responder(filaDe([PENDENTES[0], PENDENTES[2]]));
    expect(botao('Salvar alteração').disabled).toBe(false);
  });

  it('Limpar filtros tira OS e datas, mantém a aba e leva o foco para ela', async () => {
    await montarEm('/?situacao=aprovado&os=2/2026&fim=2026-12-31');
    botao('Limpar filtros').click();
    await atualizar();
    expect(await responder(filaDe(PENDENTES))).toBe('situacao=aprovado');
    expect(url()).toBe('/?situacao=aprovado');
    expect(() => botao('Limpar filtros')).toThrow();
    expect(document.activeElement).toBe(aba('Aprovados'));
  });

  it('mudar o filtro fecha a recusa e a edição abertas', async () => {
    await montarEm('/');
    botao('Recusar', linhas()[0]).click();
    await atualizar();
    mudar('#filtro-os', '3/2026');
    await atualizar();
    await responder(filaDe(PENDENTES));
    expect(el.querySelector('#campo-motivo')).toBeNull();
    await abrirEdicao(0);
    pedidoDosItens('a1').flush([]);
    mudar('#filtro-os', '');
    await atualizar();
    await responder(filaDe(PENDENTES));
    expect(el.querySelector('.linha-edicao')).toBeNull();
  });

  it('filtrar com um pedido no ar cancela o anterior', async () => {
    await montarEm('/');
    mudar('#filtro-os', '2/2026');
    await atualizar();
    const antigo = pedidoDosPendentes();
    mudar('#filtro-os', '3/2026');
    await atualizar();
    expect(antigo.cancelled).toBe(true);
    expect(await responder(filaDe([PENDENTES[1]]))).toBe('situacao=pendente&os=3/2026');
    expect(linhas().length).toBe(1);
  });

  it('com uma ação no ar, as abas e os filtros esperam', async () => {
    await montarEm('/');
    botao('Aprovar', linhas()[0]).click();
    await atualizar();
    expect(aba('Aprovados').disabled).toBe(true);
    expect(campo<HTMLSelectElement>('#filtro-os').disabled).toBe(true);
    pedidoDeAprovar().flush({ aprovados: 1 });
    await atualizar();
    await responder(filaDe(PENDENTES));
    expect(aba('Aprovados').disabled).toBe(false);
  });

  it('sem aprovados, a aba diz isso', async () => {
    await montarEm('/?situacao=aprovado', filaDe([]));
    expect(texto(el)).toContain('Nenhum lançamento aprovado nas OS das suas unidades.');
  });

  it('trocar de conta recarrega', async () => {
    await montar();
    botao('Recusar', linhas()[0]).click();
    marcar(caixaDa(linhas()[1]));
    await atualizar();
    // Um pedido da conta anterior ainda no ar fica para trás.
    botao('Aprovar', linhas()[2]).click();
    await atualizar();
    const antigo = pedidoDeAprovar();

    TestBed.inject(Sessao).definir(DIEGO);
    await atualizar();
    const novo = pedidoDosPendentes();
    expect(texto(el)).toContain(
      'Lançamentos das OS da unidade Diretoria Administrativa e das abaixo dela',
    );

    // A resposta atrasada da conta anterior não mexe na tela nem pede outra recarga.
    antigo.flush({ aprovados: 1 });
    await atualizar();
    novo.flush(filaDe([]));
    await atualizar();
    expect(texto(el)).toContain('Nenhum lançamento pendente nas OS das suas unidades.');
    expect(texto(campo('.aprovacao__status'))).toBe('');
    expect(el.querySelector('#campo-motivo')).toBeNull();
  });

  it('trocar para uma conta ATE não faz requisição de aprovação', async () => {
    await montar();
    TestBed.inject(Sessao).definir(ATE);
    await atualizar();
    http.expectNone((r) => r.url.startsWith('/api/aprovacao'));
  });

  it('o subtítulo mostra a unidade da conta', async () => {
    await montar();
    expect(texto(campo('.aprovacao__sub'))).toBe(
      'Lançamentos das OS da unidade Diretoria de Tecnologia e das abaixo dela',
    );
  });

  it('sem conta (sessão encerrada), a fila some e nada é pedido', async () => {
    await montar();
    TestBed.inject(Sessao).encerrarPorExpiracao();
    await atualizar();
    expect(el.querySelector('table')).toBeNull();
    expect(el.querySelector('.aprovacao__sub')).toBeNull();
    expect(texto(el)).not.toContain('Sua conta não está ligada');
    http.expectNone((r) => r.url.startsWith('/api/aprovacao'));
  });

  it('conta sem pessoa mostra erro curto no lugar do esqueleto', async () => {
    TestBed.inject(Sessao).definir(GESTOR_SEM_PESSOA);
    fixture = TestBed.createComponent(Aprovacao);
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
    expect(el.querySelector('.esqueleto')).toBeNull();
    expect(el.querySelector('.aprovacao__sub')).toBeNull();
    expect(texto(el)).toContain('Sua conta não está ligada a uma pessoa dos dados de exemplo.');
    http.expectNone((r) => r.url.startsWith('/api/aprovacao'));
  });

  it('conta com pessoa mas sem a permissão de aprovar mostra aviso curto no lugar do esqueleto', async () => {
    TestBed.inject(Sessao).definir(ATE);
    fixture = TestBed.createComponent(Aprovacao);
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
    expect(el.querySelector('.esqueleto')).toBeNull();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Sua conta não tem acesso a esta tela.',
    );
    http.expectNone((r) => r.url.startsWith('/api/aprovacao'));
  });

  it('encerrar a sessão cancela o pedido de pendentes no ar', async () => {
    fixture = TestBed.createComponent(Aprovacao);
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
    const antigo = pedidoDosPendentes();

    TestBed.inject(Sessao).encerrarPorExpiracao();
    await atualizar();

    expect(antigo.cancelled).toBe(true);
    http.expectNone((r) => r.url.startsWith('/api/aprovacao'));
  });

  // ---- editar (RN-40) ----

  async function abrirEdicao(indice: number): Promise<HTMLElement> {
    botao('Editar', linhas()[indice]).click();
    await atualizar();
    return campo('.linha-edicao');
  }

  function pedidoDosItens(id: string): TestRequest {
    return http.expectOne((r) => r.url === `/api/aprovacao/${id}/itens` && r.method === 'GET');
  }

  it('Editar abre o formulário abaixo da linha e, de novo, fecha', async () => {
    await montar();
    const editar = botao('Editar', linhas()[0]);
    expect(texto(editar)).toBe('Editar o lançamento de Carla Dias, 7:30 h em 22/12, 2/2026');
    expect(editar.getAttribute('aria-expanded')).toBe('false');
    const edicao = await abrirEdicao(0);
    pedidoDosItens('a1').flush([]);
    expect(editar.getAttribute('aria-expanded')).toBe('true');
    expect(linhas()[0].nextElementSibling).toBe(edicao);
    editar.click();
    await atualizar();
    expect(el.querySelector('.linha-edicao')).toBeNull();
  });

  it('só um aberto por vez: edição fecha a recusa, e a recusa fecha a edição', async () => {
    await montar();
    botao('Recusar', linhas()[0]).click();
    await atualizar();
    await abrirEdicao(1);
    pedidoDosItens('a2').flush([]);
    expect(el.querySelector('.linha-recusa')).toBeNull();
    botao('Recusar', linhas()[0]).click();
    await atualizar();
    expect(el.querySelector('.linha-edicao')).toBeNull();
    expect(el.querySelector('.linha-recusa')).not.toBeNull();
  });

  it('salvar a edição avisa, recarrega a fila e leva o foco ao título', async () => {
    await montar();
    await abrirEdicao(0);
    pedidoDosItens('a1').flush([]);
    const c = campo<HTMLTextAreaElement>('#edicao-justificativa');
    c.value = 'Saída corrigida conforme a portaria';
    c.dispatchEvent(new Event('input'));
    const saida = campo<HTMLInputElement>('#edicao-saida');
    saida.value = '17:00';
    saida.dispatchEvent(new Event('input'));
    botao('Salvar alteração').click();
    await atualizar();
    const put = http.expectOne((r) => r.url === '/api/aprovacao/a1' && r.method === 'PUT');
    // Com a edição no ar, as outras ações esperam.
    expect(botao('Aprovar', linhas()[1]).disabled).toBe(true);
    put.flush({ id: 'a1' });
    await atualizar();
    pedidoDosPendentes().flush(filaDe(PENDENTES));
    await atualizar();
    expect(el.querySelector('.linha-edicao')).toBeNull();
    expect(texto(campo('.aprovacao__status'))).toBe('Lançamento alterado.');
    expect(document.activeElement).toBe(campo('#titulo-aprovacao'));
    expect(botao('Aprovar', linhas()[1]).disabled).toBe(false);
  });

  it('se o lançamento mudou, a edição fecha, a tela avisa e a fila traz os valores novos', async () => {
    await montar();
    await abrirEdicao(0);
    pedidoDosItens('a1').flush([]);
    const c = campo<HTMLTextAreaElement>('#edicao-justificativa');
    c.value = 'Saída corrigida conforme a portaria';
    c.dispatchEvent(new Event('input'));
    botao('Salvar alteração').click();
    await atualizar();
    http
      .expectOne((r) => r.url === '/api/aprovacao/a1' && r.method === 'PUT')
      .flush({ codigo: 'AP_ALTERADO_AGORA', mensagem: 'Este lançamento foi alterado.' }, ERRO_422);
    await atualizar();
    const novo = { ...PENDENTES[0], minutos: 240, versao: 2 };
    pedidoDosPendentes().flush(filaDe([novo, PENDENTES[1], PENDENTES[2]]));
    await atualizar();
    expect(el.querySelector('.linha-edicao')).toBeNull();
    const alerta = campo('.aprovacao__erro[role="alert"]');
    expect(texto(alerta)).toContain('Este lançamento foi alterado.');
    expect(document.activeElement).toBe(alerta);
    expect(botao('Aprovar', linhas()[0]).disabled).toBe(false);

    // Aprovar de novo manda a versão que agora está na tela.
    botao('Aprovar', linhas()[0]).click();
    await atualizar();
    const req = pedidoDeAprovar();
    expect(req.request.body).toEqual({ lancamentos: [{ id: 'a1', versao: 2 }] });
    req.flush({ aprovados: 1 });
    await atualizar();
    pedidoDosPendentes().flush(filaDe([PENDENTES[1], PENDENTES[2]]));
    await atualizar();
  });

  it('cancelar a edição fecha e devolve o foco ao Editar da linha', async () => {
    await montar();
    const edicao = await abrirEdicao(0);
    pedidoDosItens('a1').flush([]);
    botao('Cancelar', edicao).click();
    await atualizar();
    expect(el.querySelector('.linha-edicao')).toBeNull();
    expect(document.activeElement).toBe(botao('Editar', linhas()[0]));
  });

  it('com a OS fora de "ativa", não há Editar e a linha diz por quê', async () => {
    const suspensa = {
      ...PENDENTES[0],
      os: { ...PENDENTES[0].os, situacao: 'suspensa' as const },
    };
    await montar([suspensa]);
    expect(() => botao('Editar', linhas()[0])).toThrow();
    expect(botao('Aprovar', linhas()[0])).toBeTruthy();
    expect(texto(linhas()[0])).toContain('OS suspensa: não dá para editar.');
  });

  it('com o período fechado, não há Editar e a linha diz por quê', async () => {
    await montar([{ ...PENDENTES[0], periodoFechado: true }]);
    expect(() => botao('Editar', linhas()[0])).toThrow();
    expect(texto(linhas()[0])).toContain('Período fechado: não dá para editar.');
  });
});
