import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { fixarHoje } from '../../ordens-servico/situacao-os';
import { Conta, Sessao } from '../../acesso/sessao';
import { ATE, comSessao, GESTOR } from '../../acesso/sessao-de-teste';
import { SituacaoOs } from '../../ordens-servico/ordens-servico.api';
import { ItemDisponivel, LancamentosDoMes } from '../apontamentos.api';
import { Lancamentos } from './lancamentos';

const ITENS: ItemDisponivel[] = [
  {
    itemOsId: 'i1',
    os: { id: 'os2', numero: '2/2026' },
    perfil: 'Analista de Sistemas',
    vigenciaInicio: '2026-01-01',
    vigenciaFim: '2026-12-31',
    horas: '160.000000',
    horasConsumidas: '48.000000',
    saldoHoras: '112.000000',
    saldoMinutos: 6720,
  },
  {
    itemOsId: 'i2',
    os: { id: 'os3', numero: '3/2026' },
    perfil: 'Desenvolvedor',
    vigenciaInicio: '2026-01-01',
    vigenciaFim: '2026-12-31',
    horas: '40.000000',
    horasConsumidas: '20.000000',
    saldoHoras: '20.000000',
    saldoMinutos: 1200,
  },
];

const MES: LancamentosDoMes = {
  mes: '2026-12',
  totais: { minutos: 930, aprovados: 480, pendentes: 450, recusados: 480 },
  lancamentos: [
    {
      id: 'l1',
      data: '2026-12-22',
      entrada: '08:00',
      saida: '16:30',
      minutos: 450,
      atividade: 'Ajuste no relatório de horas',
      situacao: 'pendente',
      motivoRecusa: null,
      itemOsId: 'i1',
      os: { id: 'os2', numero: '2/2026', situacao: 'ativa' },
      perfil: 'Analista de Sistemas',
    },
    {
      id: 'l2',
      data: '2026-12-21',
      entrada: '08:00',
      saida: '17:00',
      minutos: 480,
      atividade: 'Revisão do cadastro',
      situacao: 'aprovado',
      motivoRecusa: null,
      itemOsId: 'i1',
      os: { id: 'os2', numero: '2/2026', situacao: 'ativa' },
      perfil: 'Analista de Sistemas',
    },
    {
      id: 'l3',
      data: '2026-12-18',
      entrada: null,
      saida: null,
      minutos: 480,
      atividade: 'Reunião',
      situacao: 'recusado',
      motivoRecusa: 'falta detalhar a atividade',
      itemOsId: 'i1',
      os: { id: 'os2', numero: '2/2026', situacao: 'ativa' },
      perfil: 'Analista de Sistemas',
    },
  ],
};

const CARLA: Conta = {
  ...ATE,
  id: 'u-carla',
  nome: 'Carla Dias',
  email: 'carla@exemplo.test',
};

/** Conta ATE sem pessoa ligada: a API não teria unidade para devolver. */
const ATE_SEM_PESSOA: Conta = { ...ATE, id: 'u-sem-pessoa', unidade: null };

const MES_VAZIO = (mes: string): LancamentosDoMes => ({
  mes,
  totais: { minutos: 0, aprovados: 0, pendentes: 0, recusados: 0 },
  lancamentos: [],
});

describe('Lancamentos', () => {
  let fixture: ComponentFixture<Lancamentos>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        fixarHoje('2026-12-22'),
        comSessao(CARLA),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  function pedidoDoMes(mes: string): TestRequest {
    return http.expectOne(
      (r) => r.url === '/api/apontamentos' && r.method === 'GET' && r.params.get('mes') === mes,
    );
  }

  function pedidoDosItens(): TestRequest {
    return http.expectOne((r) => r.url === '/api/apontamentos/itens' && r.method === 'GET');
  }

  async function montar(itens = ITENS, mes = MES): Promise<void> {
    fixture = TestBed.createComponent(Lancamentos);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
    pedidoDosItens().flush(itens);
    pedidoDoMes('2026-12').flush(mes);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function campo<T extends HTMLElement>(seletor: string): T {
    const achado = el.querySelector<T>(seletor);
    if (!achado) throw new Error(`não achei ${seletor}`);
    return achado;
  }

  function digitar(seletor: string, valor: string): void {
    const c = campo<HTMLInputElement | HTMLTextAreaElement>(seletor);
    c.value = valor;
    c.dispatchEvent(new Event('input'));
  }

  function escolher(seletor: string, valor: string): void {
    const c = campo<HTMLSelectElement>(seletor);
    c.value = valor;
    c.dispatchEvent(new Event('change'));
  }

  function botao(texto: string, dentro: ParentNode = el): HTMLButtonElement {
    const achado = Array.from(dentro.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.replace(/\s+/g, ' ').trim().startsWith(texto),
    );
    if (!achado) throw new Error(`não achei o botão ${texto}`);
    return achado;
  }

  function linhas(): HTMLTableRowElement[] {
    return Array.from(el.querySelectorAll<HTMLTableRowElement>('tbody tr.linha-lancamento'));
  }

  async function atualizar(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('o número da OS em cada lançamento, em qualquer situação, abre a OS da pessoa', async () => {
    await montar();
    const links = [...el.querySelectorAll<HTMLAnchorElement>('.linha-lancamento .mes__item a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(
      MES.lancamentos.map(() => '/apontamentos/os/os2'),
    );
    expect(links[0].textContent?.trim()).toBe('2/2026');
    expect(links[0].getAttribute('aria-label')).toBe('Abrir a OS 2/2026');
    expect(el.querySelector('.mes__item')?.textContent).toContain('2/2026 · Analista de Sistemas');
  });

  it('mostra os três lançamentos com situação e o motivo do recusado', async () => {
    await montar();
    expect(el.querySelector('h1')?.textContent).toContain('Apontamentos');
    expect(el.textContent).toContain('Dezembro de 2026');

    const resumo = campo('.lancamentos__resumo').textContent?.replace(/\s+/g, ' ');
    expect(resumo).toContain('15:30 h lançadas · 8:00 aprovadas · 7:30 pendentes');

    const [pendente, aprovado, recusado] = linhas();
    expect(linhas().length).toBe(3);
    expect(pendente.textContent).toContain('22/12');
    expect(pendente.textContent).toContain('2/2026 · Analista de Sistemas');
    expect(pendente.textContent).toContain('7:30');
    expect(pendente.querySelector('.situacao.situacao--pendente')?.textContent).toContain(
      'Pendente',
    );
    expect(aprovado.querySelector('.situacao.situacao--aprovado')?.textContent).toContain(
      'Aprovado',
    );
    expect(recusado.querySelector('.situacao.situacao--recusado')?.textContent).toContain(
      'Recusado',
    );
    expect(recusado.textContent).toContain('falta detalhar a atividade');

    // Editar e Excluir no pendente; só Excluir no recusado; nada no aprovado.
    const acoes = (l: HTMLElement) =>
      Array.from(l.querySelectorAll('button')).map((b) => b.textContent?.trim().split(/\s/)[0]);
    expect(acoes(pendente)).toEqual(['Editar', 'Excluir']);
    expect(acoes(aprovado)).toEqual([]);
    expect(acoes(recusado)).toEqual(['Excluir']);
  });

  it('pendente de OS que não está ativa perde Editar e Excluir e mostra o aviso; recusado mantém Excluir', async () => {
    const os = (situacao: SituacaoOs) => ({ id: 'os2', numero: '2/2026', situacao });
    const [pendente, aprovado, recusado] = MES.lancamentos;
    await montar(ITENS, {
      ...MES,
      lancamentos: [
        { ...pendente, os: os('suspensa') },
        aprovado,
        { ...recusado, os: os('suspensa') },
        { ...pendente, id: 'l4', os: os('concluida') },
      ],
    });
    const acoes = (l: HTMLElement) =>
      Array.from(l.querySelectorAll('button')).map((b) => b.textContent?.trim().split(/\s/)[0]);
    const [suspensa, , recusadoSuspensa, concluida] = linhas();
    expect(acoes(suspensa)).toEqual([]);
    expect(suspensa.textContent).toContain('OS suspensa: aguarde a decisão do gestor.');
    expect(acoes(concluida)).toEqual([]);
    expect(concluida.textContent).toContain('OS concluída: aguarde a decisão do gestor.');
    expect(acoes(recusadoSuspensa)).toEqual(['Excluir']);
    expect(recusadoSuspensa.textContent).not.toContain('aguarde a decisão');
    expect(linhas()[1].textContent).not.toContain('aguarde a decisão');
  });

  it('lançar envia { itemOsId, data, entrada, saida, atividade } e recarrega o mês', async () => {
    await montar();
    expect(campo<HTMLInputElement>('#campo-data').value).toBe('2026-12-22');
    escolher('#campo-item', 'i1');
    digitar('#campo-entrada', '08:00');
    digitar('#campo-saida', '16:30');
    digitar('#campo-atividade', '  Ajuste no relatório  ');
    await atualizar();
    expect(el.textContent).toContain('Cabem 112:00 h neste item');

    botao('Lançar').click();
    await atualizar();
    const req = http.expectOne((r) => r.url === '/api/apontamentos' && r.method === 'POST');
    expect(req.request.body).toEqual({
      itemOsId: 'i1',
      data: '2026-12-22',
      entrada: '08:00',
      saida: '16:30',
      atividade: 'Ajuste no relatório',
    });
    req.flush({ id: 'novo' }, { status: 201, statusText: 'Created' });
    await atualizar();

    pedidoDoMes('2026-12').flush(MES);
    pedidoDosItens().flush(ITENS);
    await atualizar();
    // O formulário fica pronto para o próximo lançamento: horário e atividade limpos.
    expect(campo<HTMLInputElement>('#campo-entrada').value).toBe('');
    expect(campo<HTMLInputElement>('#campo-saida').value).toBe('');
    expect(campo<HTMLTextAreaElement>('#campo-atividade').value).toBe('');
  });

  it('mostra a conta das horas enquanto a pessoa preenche', async () => {
    await montar();
    const conta = () => campo('#conta-horas').textContent?.replace(/\s+/g, ' ').trim();
    expect(conta()).toBe('');
    digitar('#campo-entrada', '08:00');
    digitar('#campo-saida', '17:00');
    await atualizar();
    expect(conta()).toBe('9:00 menos 1:00 de almoço = 8:00');
    digitar('#campo-saida', '14:00');
    await atualizar();
    expect(conta()).toBe('6:00, sem desconto de almoço');
    digitar('#campo-saida', '07:00');
    await atualizar();
    expect(conta()).toBe('');
  });

  it('horário vazio, invertido ou acima de 20 h mostra o erro e nada é enviado', async () => {
    await montar();
    escolher('#campo-item', 'i1');
    digitar('#campo-atividade', 'Ajuste');
    botao('Lançar').click();
    await atualizar();
    expect(campo('#erro-entrada').textContent).toContain('Informe a entrada.');
    expect(campo('#erro-saida').textContent).toContain('Informe a saída.');
    expect(campo('#campo-entrada').getAttribute('aria-invalid')).toBe('true');

    digitar('#campo-entrada', '09:00');
    digitar('#campo-saida', '09:00');
    botao('Lançar').click();
    await atualizar();
    expect(el.querySelector('#erro-entrada')).toBeNull();
    expect(campo('#erro-saida').textContent).toContain(
      'A saída precisa ser depois da entrada, no mesmo dia.',
    );
    expect(campo('#campo-saida').getAttribute('aria-invalid')).toBe('true');

    // Corrigir a entrada também resolve o erro que aparece na saída.
    digitar('#campo-entrada', '08:00');
    await atualizar();
    expect(el.querySelector('#erro-saida')).toBeNull();

    digitar('#campo-entrada', '00:00');
    digitar('#campo-saida', '21:01');
    botao('Lançar').click();
    await atualizar();
    expect(campo('#erro-saida').textContent).toContain('O lançamento vai até 20:00 h.');

    http.expectNone((r) => r.method !== 'GET');
  });

  it('mostra o horário no mês; o lançamento antigo aparece com "—"', async () => {
    await montar();
    const horario = (l: HTMLElement) =>
      l.querySelector('[data-rotulo="Horário"]')?.textContent?.replace(/\s+/g, ' ').trim();
    expect(linhas().map(horario)).toEqual(['08:00 às 16:30', '08:00 às 17:00', '—']);
  });

  it('editar um lançamento antigo pede o horário', async () => {
    await montar(ITENS, {
      ...MES,
      lancamentos: [{ ...MES.lancamentos[0], entrada: null, saida: null }],
    });
    botao('Editar', linhas()[0]).click();
    await atualizar();
    expect(campo<HTMLInputElement>('#campo-entrada').value).toBe('');
    botao('Salvar alteração').click();
    await atualizar();
    expect(campo('#erro-entrada').textContent).toContain('Informe a entrada.');
    http.expectNone((r) => r.method !== 'GET');
  });

  it('422 mostra a mensagem do servidor junto do botão', async () => {
    await montar();
    escolher('#campo-item', 'i2');
    digitar('#campo-entrada', '00:00');
    digitar('#campo-saida', '21:00');
    digitar('#campo-atividade', 'Correção');
    botao('Lançar').click();
    await atualizar();
    const mensagem =
      'Com este lançamento, o dia 22/12/2026 passa de 20:00 h. Já lançadas no dia: 7:30 h.';
    http
      .expectOne((r) => r.url === '/api/apontamentos' && r.method === 'POST')
      .flush(
        { codigo: 'AP_LIMITE_DO_DIA', mensagem },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
    await atualizar();

    const fim = campo('.lancar__fim');
    expect(fim.querySelector('[role="alert"]')?.textContent).toContain(mensagem);
    expect(fim.contains(botao('Lançar'))).toBe(true);
    // Os campos ficam como estavam, para a pessoa corrigir.
    expect(campo<HTMLInputElement>('#campo-saida').value).toBe('21:00');
  });

  it('editar pendente preenche o formulário e envia PUT', async () => {
    await montar();
    botao('Editar', linhas()[0]).click();
    await atualizar();

    expect(campo<HTMLInputElement>('#campo-data').value).toBe('2026-12-22');
    expect(campo<HTMLSelectElement>('#campo-item').value).toBe('i1');
    expect(campo<HTMLInputElement>('#campo-entrada').value).toBe('08:00');
    expect(campo<HTMLInputElement>('#campo-saida').value).toBe('16:30');
    expect(campo<HTMLTextAreaElement>('#campo-atividade').value).toBe(
      'Ajuste no relatório de horas',
    );
    expect(() => botao('Lançar')).toThrow();
    expect(botao('Salvar alteração')).toBeTruthy();
    expect(botao('Cancelar edição')).toBeTruthy();
    // O próprio lançamento volta ao saldo enquanto é editado: 112:00 + 7:30.
    expect(el.textContent).toContain('Cabem 119:30 h neste item');

    digitar('#campo-saida', '17:00');
    botao('Salvar alteração').click();
    await atualizar();
    const req = http.expectOne((r) => r.url === '/api/apontamentos/l1' && r.method === 'PUT');
    expect(req.request.body).toEqual({
      itemOsId: 'i1',
      data: '2026-12-22',
      entrada: '08:00',
      saida: '17:00',
      atividade: 'Ajuste no relatório de horas',
    });
    req.flush({ id: 'l1' });
    await atualizar();
    pedidoDoMes('2026-12').flush(MES);
    pedidoDosItens().flush(ITENS);
    await atualizar();
    expect(botao('Lançar')).toBeTruthy();
    expect(() => botao('Cancelar edição')).toThrow();
  });

  it('a linha em edição marca o Editar dela com aria-current, sem tarja de lado', async () => {
    await montar();
    botao('Editar', linhas()[0]).click();
    await atualizar();
    expect(linhas()[0].classList).toContain('linha-lancamento--editando');
    expect(botao('Editar', linhas()[0]).getAttribute('aria-current')).toBe('true');
    expect(el.querySelectorAll('[aria-current="true"]').length).toBe(1);

    botao('Cancelar edição').click();
    await atualizar();
    expect(botao('Editar', linhas()[0]).hasAttribute('aria-current')).toBe(false);
  });

  it('cancelar edição volta ao formulário de lançar, sem requisição', async () => {
    await montar();
    botao('Editar', linhas()[0]).click();
    await atualizar();
    botao('Cancelar edição').click();
    await atualizar();
    expect(botao('Lançar')).toBeTruthy();
    expect(campo<HTMLInputElement>('#campo-entrada').value).toBe('');
    expect(campo<HTMLInputElement>('#campo-saida').value).toBe('');
    expect(campo<HTMLInputElement>('#campo-data').value).toBe('2026-12-22');
  });

  it('excluir pede confirmação e envia DELETE', async () => {
    await montar();
    botao('Excluir', linhas()[2]).click();
    await atualizar();
    http.expectNone((r) => r.method === 'DELETE');

    const confirmacao = campo('.confirmacao');
    expect(confirmacao.textContent).toContain('Excluir o lançamento de 8:00 h de 18/12/2026?');
    botao('Voltar', confirmacao).click();
    await atualizar();
    expect(el.querySelector('.confirmacao')).toBeNull();
    http.expectNone((r) => r.method === 'DELETE');

    botao('Excluir', linhas()[2]).click();
    await atualizar();
    botao('Sim, excluir', campo('.confirmacao')).click();
    await atualizar();
    http
      .expectOne((r) => r.url === '/api/apontamentos/l3' && r.method === 'DELETE')
      .flush(null, { status: 204, statusText: 'No Content' });
    await atualizar();
    pedidoDoMes('2026-12').flush(MES);
    pedidoDosItens().flush(ITENS);
    await atualizar();
    expect(el.querySelector('.confirmacao')).toBeNull();
  });

  it('sem itens mostra o aviso e desabilita o formulário', async () => {
    await montar([], MES);
    expect(el.textContent).toContain('Você não está alocado em nenhum item de OS ativa.');
    expect(campo<HTMLInputElement>('#campo-data').disabled).toBe(true);
    expect(campo<HTMLSelectElement>('#campo-item').disabled).toBe(true);
    expect(campo<HTMLInputElement>('#campo-entrada').disabled).toBe(true);
    expect(campo<HTMLInputElement>('#campo-saida').disabled).toBe(true);
    expect(campo<HTMLTextAreaElement>('#campo-atividade').disabled).toBe(true);
    expect(botao('Lançar').disabled).toBe(true);
    // Sem item, o pendente não pode ser editado aqui; o mês continua visível.
    expect(linhas().length).toBe(3);
    expect(() => botao('Editar', linhas()[0])).toThrow();
  });

  it('mês anterior pede mes=2026-11', async () => {
    await montar();
    expect(botao('Próximo mês').disabled).toBe(true);
    botao('Mês anterior').click();
    await atualizar();
    pedidoDoMes('2026-11').flush(MES_VAZIO('2026-11'));
    await atualizar();
    expect(el.textContent).toContain('Novembro de 2026');
    expect(el.textContent).toContain('Nenhum lançamento em novembro de 2026.');
    expect(botao('Próximo mês').disabled).toBe(false);

    botao('Próximo mês').click();
    await atualizar();
    pedidoDoMes('2026-12').flush(MES);
    await atualizar();
    expect(linhas().length).toBe(3);
  });

  it('trocar de conta recarrega itens e mês', async () => {
    await montar();
    // Um pedido da conta anterior ainda no ar fica para trás.
    botao('Mês anterior').click();
    await atualizar();
    const antigo = pedidoDoMes('2026-11');

    TestBed.inject(Sessao).definir(ATE);
    await atualizar();

    expect(antigo.cancelled).toBe(true);
    const itens = pedidoDosItens();
    const mes = pedidoDoMes('2026-12');
    itens.flush([ITENS[1]]);
    mes.flush(MES_VAZIO('2026-12'));
    await atualizar();

    expect(el.textContent).toContain('Dezembro de 2026');
    expect(el.textContent).toContain('Nenhum lançamento em dezembro de 2026.');
    const opcoes = Array.from(campo<HTMLSelectElement>('#campo-item').options).map((o) =>
      o.textContent?.trim(),
    );
    expect(opcoes).toContain('3/2026 · Desenvolvedor');
    expect(opcoes).not.toContain('2/2026 · Analista de Sistemas');
  });

  it('durante o salvamento, Editar e Excluir das linhas ficam desabilitados', async () => {
    await montar();
    escolher('#campo-item', 'i1');
    digitar('#campo-entrada', '08:00');
    digitar('#campo-saida', '16:30');
    digitar('#campo-atividade', 'Ajuste');
    botao('Lançar').click();
    await atualizar();
    const post = http.expectOne((r) => r.url === '/api/apontamentos' && r.method === 'POST');

    expect(botao('Editar', linhas()[0]).disabled).toBe(true);
    expect(botao('Excluir', linhas()[0]).disabled).toBe(true);
    expect(botao('Excluir', linhas()[2]).disabled).toBe(true);
    // O clique não abre edição nem confirmação enquanto o POST está no ar.
    botao('Editar', linhas()[0]).dispatchEvent(new Event('click'));
    botao('Excluir', linhas()[2]).dispatchEvent(new Event('click'));
    await atualizar();
    expect(el.querySelector('.confirmacao')).toBeNull();
    expect(() => botao('Cancelar edição')).toThrow();

    post.flush({ id: 'novo' }, { status: 201, statusText: 'Created' });
    await atualizar();
    pedidoDoMes('2026-12').flush(MES);
    pedidoDosItens().flush(ITENS);
    await atualizar();
    expect(botao('Editar', linhas()[0]).disabled).toBe(false);
  });

  it('trocar para um gestor não faz requisição de apontamentos', async () => {
    await montar();
    TestBed.inject(Sessao).definir(GESTOR);
    await atualizar();
    http.expectNone((r) => r.url.startsWith('/api/apontamentos'));
  });

  it('a mesma conta lida de novo não recarrega a tela', async () => {
    await montar();
    TestBed.inject(Sessao).definir({ ...CARLA });
    await atualizar();
    http.expectNone((r) => r.url.startsWith('/api/apontamentos'));
    expect(linhas().length).toBe(3);
  });

  it('sem conta (sessão encerrada), o estado some e o pedido no ar é cancelado', async () => {
    await montar();
    botao('Mês anterior').click();
    await atualizar();
    const antigo = pedidoDoMes('2026-11');

    TestBed.inject(Sessao).encerrarPorExpiracao();
    await atualizar();

    expect(antigo.cancelled).toBe(true);
    expect(el.textContent).not.toContain('Ajuste no relatório de horas');
    expect(el.textContent).not.toContain('Sua conta não está ligada');
    http.expectNone((r) => r.url.startsWith('/api/apontamentos'));
  });

  it('o nome dos botões da linha diz horas, dia e OS', async () => {
    await montar();
    const nome = (b: HTMLButtonElement) => b.textContent?.replace(/\s+/g, ' ').trim();
    expect(nome(botao('Editar', linhas()[0]))).toBe(
      'Editar o lançamento de 7:30 h em 22/12, 2/2026',
    );
    expect(nome(botao('Excluir', linhas()[2]))).toBe(
      'Excluir o lançamento de 8:00 h em 18/12, 2/2026',
    );
  });

  it('conta sem pessoa mostra erro curto no lugar do esqueleto', async () => {
    TestBed.inject(Sessao).definir(ATE_SEM_PESSOA);
    fixture = TestBed.createComponent(Lancamentos);
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
    expect(el.querySelector('.esqueleto')).toBeNull();
    expect(el.textContent).toContain(
      'Sua conta não está ligada a uma pessoa dos dados de exemplo.',
    );
    // O mês já começa no mês de hoje, mesmo sem pessoa.
    expect(el.textContent).toContain('Dezembro de 2026');
    http.expectNone((r) => r.url.startsWith('/api/apontamentos'));
  });

  it('conta com pessoa mas sem a permissão de lançar mostra aviso curto no lugar do esqueleto', async () => {
    TestBed.inject(Sessao).definir(GESTOR);
    fixture = TestBed.createComponent(Lancamentos);
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
    expect(el.querySelector('.esqueleto')).toBeNull();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Sua conta não tem acesso a esta tela.',
    );
    http.expectNone((r) => r.url.startsWith('/api/apontamentos'));
  });

  it('o erro do servidor some ao mudar um campo ou trocar de mês', async () => {
    await montar();
    escolher('#campo-item', 'i2');
    digitar('#campo-entrada', '00:00');
    digitar('#campo-saida', '21:00');
    digitar('#campo-atividade', 'Correção');
    const falhar = async () => {
      botao('Lançar').click();
      await atualizar();
      http
        .expectOne((r) => r.url === '/api/apontamentos' && r.method === 'POST')
        .flush(
          { codigo: 'AP_SEM_SALDO', mensagem: 'Sem saldo.' },
          { status: 422, statusText: 'Unprocessable Entity' },
        );
      await atualizar();
      expect(campo('.lancar__fim').textContent).toContain('Sem saldo.');
    };

    await falhar();
    digitar('#campo-saida', '20:00');
    await atualizar();
    expect(campo('.lancar__fim').querySelector('[role="alert"]')).toBeNull();

    await falhar();
    botao('Mês anterior').click();
    await atualizar();
    expect(campo('.lancar__fim').querySelector('[role="alert"]')).toBeNull();
    pedidoDoMes('2026-11').flush(MES_VAZIO('2026-11'));
  });

  it('erro ao carregar o mês mostra a mensagem e tenta de novo', async () => {
    fixture = TestBed.createComponent(Lancamentos);
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
    pedidoDosItens().flush(ITENS);
    pedidoDoMes('2026-12').flush(null, { status: 0, statusText: 'Unknown Error' });
    await atualizar();
    expect(el.textContent).toContain('Não foi possível falar com o servidor.');
    botao('Tentar de novo').click();
    await atualizar();
    pedidoDoMes('2026-12').flush(MES);
    await atualizar();
    expect(linhas().length).toBe(3);
  });
});
