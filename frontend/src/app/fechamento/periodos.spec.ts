import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ADMIN, comSessao } from '../acesso/sessao-de-teste';
import { Periodos, proximoPeriodo } from './periodos';
import { PeriodoCadastrado } from './periodos.api';

const base: PeriodoCadastrado = {
  id: 'p1',
  nome: 'janeiro de 2027',
  inicio: '2026-12-21',
  fim: '2027-01-20',
  terminou: false,
  fechamento: null,
  historico: [],
  fechadas: 0,
  semTermo: 0,
  aFaturar: [],
  usado: false,
};
const JANEIRO = base;
const DEZEMBRO: PeriodoCadastrado = {
  ...base,
  id: 'p2',
  nome: 'dezembro de 2026',
  inicio: '2026-11-21',
  fim: '2026-12-20',
  terminou: true,
  fechadas: 1,
  semTermo: 1,
  aFaturar: ['2/2026', '3/2026'],
  usado: true,
};
const NOVEMBRO: PeriodoCadastrado = {
  ...DEZEMBRO,
  id: 'p3',
  nome: 'novembro de 2026',
  inicio: '2026-10-21',
  fim: '2026-11-20',
  fechadas: 2,
  aFaturar: [],
};
const OUTUBRO: PeriodoCadastrado = {
  ...NOVEMBRO,
  id: 'p4',
  nome: 'outubro de 2026',
  inicio: '2026-09-21',
  fim: '2026-10-20',
  semTermo: 0,
  fechamento: { id: 'pf2', por: 'Administrador de Teste', em: '2026-12-22' },
  historico: [
    {
      id: 'pf1',
      fechadoPor: 'Administrador de Teste',
      fechadoEm: '2026-11-03',
      reabertoPor: 'Administrador de Teste',
      reabertoEm: '2026-11-05',
      justificativa: 'Faltou uma OS do contrato novo.',
    },
  ],
};
const MOTIVO = 'A Carla esqueceu de lançar o dia 10.';
const ERRO_422 = { status: 422, statusText: 'Unprocessable Entity' };

describe('Períodos', () => {
  let fixture: ComponentFixture<Periodos>;
  let http: HttpTestingController;
  let el: HTMLElement;

  afterEach(() => http.verify());

  const lista = (): TestRequest => http.expectOne({ method: 'GET', url: '/api/periodos' });

  async function atualizar(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function montar(dados = [JANEIRO, DEZEMBRO, NOVEMBRO, OUTUBRO]): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        comSessao(ADMIN),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Periodos);
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
    lista().flush(dados);
    await atualizar();
  }

  const texto = (de: Element | null) => de?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const linhas = () => Array.from(el.querySelectorAll<HTMLElement>('.linha-os'));
  const botoes = (de: Element) =>
    Array.from(de.querySelectorAll('button')).map((b) => texto(b).split(' ')[0]);

  async function clicar(rotulo: string, dentro: ParentNode = el): Promise<void> {
    const b = Array.from(dentro.querySelectorAll('button')).find((x) =>
      texto(x).startsWith(rotulo),
    );
    if (!b) throw new Error(`não achei o botão ${rotulo}`);
    b.click();
    await atualizar();
  }

  function digitar(seletor: string, valor: string): void {
    const c = el.querySelector<HTMLInputElement>(seletor)!;
    c.value = valor;
    c.dispatchEvent(new Event('input'));
    c.dispatchEvent(new Event('blur'));
  }

  it('mostra cada período com as OS, a situação e só as ações que valem', async () => {
    await montar();
    const celulas = (l: HTMLElement) =>
      Array.from(l.querySelectorAll('td[data-rotulo]')).map((c) => texto(c));
    expect(linhas().map(celulas)).toEqual([
      [
        'janeiro de 2027 21/12/2026 a 20/01/2027',
        '0',
        'Nenhuma',
        'Em andamento fecha depois de 20/01/2027',
      ],
      [
        'dezembro de 2026 21/11/2026 a 20/12/2026',
        '1 1 sem termo assinado',
        '2/2026, 3/2026',
        'Aberto',
      ],
      ['novembro de 2026 21/10/2026 a 20/11/2026', '2 1 sem termo assinado', 'Nenhuma', 'Aberto'],
      [
        'outubro de 2026 21/09/2026 a 20/10/2026',
        '2',
        'Nenhuma',
        'Fechado por Administrador de Teste em 22/12/2026',
      ],
    ]);
    expect(linhas().map(botoes)).toEqual([
      ['Editar', 'Excluir'],
      [],
      ['Fechar'],
      ['Histórico', 'Reabrir'],
    ]);
    expect(linhas()[1].querySelector('a')?.getAttribute('href')).toBe('/faturamento?periodo=p2');
  });

  it('criar já sugere o mês seguinte ao último, e as datas são livres', async () => {
    await montar();
    await clicar('Novo período');
    const valor = (s: string) => el.querySelector<HTMLInputElement>(s)!.value;
    expect([valor('#periodo-inicio'), valor('#periodo-fim')]).toEqual(['2027-01-21', '2027-02-20']);
    expect(document.activeElement?.id).toBe('periodo-inicio');

    digitar('#periodo-fim', '2027-01-20');
    await clicar('Criar período');
    expect(texto(el.querySelector('#erro-fim'))).toBe('O fim não pode ser antes do início.');

    digitar('#periodo-fim', '2027-02-10');
    await clicar('Criar período');
    const pedido = http.expectOne({ method: 'POST', url: '/api/periodos' });
    expect(pedido.request.body).toEqual({ inicio: '2027-01-21', fim: '2027-02-10' });
    pedido.flush({ id: 'p9' });
    await atualizar();
    lista().flush([JANEIRO]);
    await atualizar();
    expect(texto(el.querySelector('[role="status"]'))).toBe(
      'Período criado: 21/01/2027 a 10/02/2027.',
    );
    expect(el.querySelector('#periodo-inicio')).toBeNull();
  });

  it('recusado pela API, o formulário fica aberto com as datas e a mensagem recebe o foco', async () => {
    await montar();
    await clicar('Editar', linhas()[0]);
    digitar('#periodo-inicio', '2026-12-10');
    await clicar('Salvar datas');
    const mensagem = 'As datas se sobrepõem ao período de dezembro de 2026.';
    const pedido = http.expectOne({ method: 'PUT', url: '/api/periodos/p1' });
    expect(pedido.request.body).toEqual({ inicio: '2026-12-10', fim: '2027-01-20' });
    pedido.flush({ codigo: 'PE_SOBREPOSTO', mensagem }, ERRO_422);
    await atualizar();
    lista().flush([JANEIRO, DEZEMBRO]);
    await atualizar();
    const alerta = el.querySelector('[role="alert"]');
    expect(texto(alerta)).toBe(mensagem);
    expect(document.activeElement).toBe(alerta);
    expect(el.querySelector<HTMLInputElement>('#periodo-inicio')!.value).toBe('2026-12-10');
  });

  it('excluir pede confirmação; voltar não envia nada e devolve o foco', async () => {
    await montar();
    await clicar('Excluir', linhas()[0]);
    expect(texto(el.querySelector('.confirmacao'))).toContain(
      'Excluir o período de janeiro de 2027?',
    );
    await clicar('Voltar');
    expect(el.querySelector('.confirmacao')).toBeNull();
    expect(document.activeElement?.id).toBe('excluir-p1');
    await clicar('Excluir', linhas()[0]);
    await clicar('Sim, excluir');
    http.expectOne({ method: 'DELETE', url: '/api/periodos/p1' }).flush(null);
    await atualizar();
    lista().flush([DEZEMBRO]);
    await atualizar();
    expect(linhas()).toHaveLength(1);
  });

  it('fechar avisa o que trava e quantas OS estão sem termo', async () => {
    await montar();
    await clicar('Fechar', linhas()[2]);
    const aviso = texto(el.querySelector('.confirmacao'));
    expect(aviso).toContain('Fechar o período de novembro de 2026?');
    expect(aviso).toContain('será preciso reabrir o período antes');
    expect(aviso).toContain('Das 2 OS fechadas, 1 sem termo assinado');
    await clicar('Sim, fechar');
    http.expectOne({ method: 'POST', url: '/api/periodos/p3/fechar' }).flush({ id: 'pf3' });
    await atualizar();
    lista().flush([JANEIRO]);
    await atualizar();
    expect(texto(el.querySelector('[role="status"]'))).toBe('Período de novembro de 2026 fechado.');
    expect(document.activeElement?.id).toBe('titulo-periodos');
  });

  it('reabrir exige justificativa e vai com o fechamento que a tela mostrou', async () => {
    await montar();
    await clicar('Reabrir', linhas()[3]);
    expect(document.activeElement?.id).toBe('justificativa');
    digitar('#justificativa', 'curta');
    await clicar('Confirmar reabertura');
    expect(texto(el.querySelector('#erro-justificativa'))).toContain('pelo menos 20 caracteres');
    digitar('#justificativa', `  ${MOTIVO} `);
    await clicar('Confirmar reabertura');
    const pedido = http.expectOne({ method: 'POST', url: '/api/periodos/p4/reabrir' });
    expect(pedido.request.body).toEqual({ fechamentoId: 'pf2', justificativa: MOTIVO });
    pedido.flush({ id: 'pf2' });
    await atualizar();
    lista().flush([JANEIRO]);
    await atualizar();
    expect(texto(el.querySelector('[role="status"]'))).toBe('Período de outubro de 2026 reaberto.');
  });

  it('o histórico diz quem fechou, quem reabriu e por quê', async () => {
    await montar();
    await clicar('Histórico', linhas()[3]);
    expect(texto(el.querySelector('.historico__item'))).toBe(
      'Fechado por Administrador de Teste em 03/11/2026. Reaberto por Administrador de Teste em ' +
        '05/11/2026: “Faltou uma OS do contrato novo.”',
    );
    await clicar('Histórico', linhas()[3]);
    expect(el.querySelector('.historico__item')).toBeNull();
  });

  it('sem períodos diz que não há; com erro, deixa tentar de novo', async () => {
    await montar([]);
    expect(texto(el.querySelector('.vazio'))).toBe('Nenhum período cadastrado.');
    await clicar('Novo período');
    expect(el.querySelector<HTMLInputElement>('#periodo-inicio')!.value).toBe('');
  });
});

describe('proximoPeriodo', () => {
  it('começa no dia seguinte ao último e dura um mês, também na virada do ano', () => {
    expect(proximoPeriodo({ ...base, fim: '2026-12-20' })).toEqual({
      inicio: '2026-12-21',
      fim: '2027-01-20',
    });
    expect(proximoPeriodo({ ...base, fim: '2026-12-31' })).toEqual({
      inicio: '2027-01-01',
      fim: '2027-01-31',
    });
  });
});
