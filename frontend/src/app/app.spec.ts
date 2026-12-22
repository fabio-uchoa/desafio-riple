import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { cabecalhoPessoa } from './perfis/cabecalho-pessoa.interceptor';
import { PESSOAS } from './perfis/pessoas.fixture';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, Provider, signal } from '@angular/core';
import { App } from './app';
import { formatarData } from './formatacao';
import { dataLocalIso, fixarHoje, RELOGIO, Relogio } from './ordens-servico/situacao-os';

@Component({ template: '' })
class Vazia {}

describe('App', () => {
  async function configurar(extras: Provider[] = []): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(withInterceptors([cabecalhoPessoa])),
        provideHttpClientTesting(),
        provideRouter([
          { path: '', component: Vazia },
          { path: 'ordens-servico', component: Vazia },
          { path: 'ordens-servico/:id', component: Vazia },
          // Rotas que as Tarefas 9 e 10 registram de verdade; aqui só para a navegação não quebrar.
          { path: 'apontamentos', component: Vazia },
          { path: 'aprovacao', component: Vazia },
        ]),
        ...extras,
      ],
    }).compileComponents();
  }

  /** Responde a lista de pessoas e deixa a tela estável. */
  async function carregarPessoas(fixture: ComponentFixture<App>): Promise<void> {
    TestBed.inject(HttpTestingController).expectOne('/api/pessoas').flush(PESSOAS);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const textos = (el: HTMLElement) =>
    [...el.querySelectorAll('.casco__nav a.casco__link')].map((a) =>
      a.textContent?.replace(/\s+/g, ' ').trim(),
    );

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('monta o casco lateral e a área de conteúdo', async () => {
    await configurar();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.classList).toContain('aplicacao');
    // O casco é o cabeçalho do site (banner), não um landmark complementar.
    expect(el.querySelector('header.casco')).not.toBeNull();
    expect(el.querySelector('aside')).toBeNull();
    expect(el.querySelector('main.conteudo router-outlet')).not.toBeNull();
  });

  it('mostra a marca', async () => {
    await configurar();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.casco__marca')?.textContent?.trim()).toBe(
      'Desafio Riple',
    );
  });

  it('o seletor lista as quatro pessoas com o papel', async () => {
    await configurar();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await carregarPessoas(fixture);
    const el: HTMLElement = fixture.nativeElement;

    const rotulo = el.querySelector('label[for]') as HTMLLabelElement;
    expect(rotulo.textContent?.trim()).toBe('Agindo como');
    const select = el.querySelector(`select#${rotulo.htmlFor}`) as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent?.trim())).toEqual([
      'Ana Souza (gestor)',
      'Bruno Lima (pessoa alocada)',
      'Carla Dias (pessoa alocada)',
      'Diego Alves (gestor)',
    ]);
    expect(select.value).toBe('p1');
    expect(el.textContent).toContain('Simulação de perfil, sem login');
  });

  it('gestor vê Ordens de serviço, Aprovação e Situação dos serviços', async () => {
    await configurar();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await carregarPessoas(fixture);

    const el: HTMLElement = fixture.nativeElement;
    expect(textos(el)).toEqual(['Ordens de serviço', 'Aprovação', 'Situação dos serviços']);
    expect([...el.querySelectorAll('.casco__nav a')].map((a) => a.getAttribute('href'))).toEqual([
      '/ordens-servico',
      '/aprovacao',
      '/',
    ]);
  });

  it('pessoa alocada vê Apontamentos e Situação dos serviços, sem contagem de OS', async () => {
    localStorage.setItem('riple.agindoComo', 'p2');
    await configurar();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await carregarPessoas(fixture);

    const el: HTMLElement = fixture.nativeElement;
    expect(textos(el)).toEqual(['Apontamentos', 'Situação dos serviços']);
    expect(el.querySelector('.casco__contagem')).toBeNull();
    TestBed.inject(HttpTestingController).expectNone('/api/ordens-servico');
  });

  it('trocar para Carla navega para /apontamentos e a próxima requisição leva o id dela', async () => {
    await configurar();
    const harness = await RouterTestingHarness.create();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await carregarPessoas(fixture);
    const http = TestBed.inject(HttpTestingController);
    http.match('/api/ordens-servico');

    const select = (fixture.nativeElement as HTMLElement).querySelector('select') as HTMLSelectElement;
    select.value = 'p3';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/apontamentos');
    expect(harness).toBeTruthy();
    TestBed.inject(HttpClient).get('/api/qualquer').subscribe();
    expect(http.expectOne('/api/qualquer').request.headers.get('X-Pessoa-Id')).toBe('p3');
    expect(localStorage.getItem('riple.agindoComo')).toBe('p3');
  });

  it('sem lista de pessoas, o seletor mostra uma mensagem curta e o app segue', async () => {
    await configurar();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/pessoas')
      .flush('erro', { status: 500, statusText: 'Erro' });
    await fixture.whenStable();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.casco__perfil-erro')?.textContent).toContain('Não foi possível');
    expect(el.querySelector('select')).toBeNull();
    expect(textos(el)).toContain('Situação dos serviços');
  });

  it('marca só o link da página atual com aria-current', async () => {
    await configurar();
    const harness = await RouterTestingHarness.create();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await carregarPessoas(fixture);
    await harness.navigateByUrl('/ordens-servico');
    fixture.detectChanges();

    const atuais = [...fixture.nativeElement.querySelectorAll('[aria-current="page"]')] as HTMLElement[];
    expect(atuais.map((a) => a.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Ordens de serviço',
    ]);
  });

  it('mantém "Ordens de serviço" ativo no detalhe de uma OS', async () => {
    await configurar();
    const harness = await RouterTestingHarness.create();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await carregarPessoas(fixture);
    await harness.navigateByUrl('/ordens-servico/abc');
    fixture.detectChanges();

    const atuais = [...fixture.nativeElement.querySelectorAll('[aria-current="page"]')] as HTMLElement[];
    expect(atuais.map((a) => a.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Ordens de serviço',
    ]);
  });

  it('mostra "Hoje" com a data fixada pelo relógio, em dd/mm/aaaa, no pé do casco', async () => {
    await configurar([fixarHoje('2026-12-21')]);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    const hoje = el.querySelector('header.casco .casco__hoje');
    expect(hoje?.querySelector('.casco__hoje-rotulo')?.textContent?.trim()).toBe('Hoje');
    const data = hoje?.querySelector('time');
    expect(data?.textContent?.trim()).toBe('21/12/2026');
    expect(data?.getAttribute('datetime')).toBe('2026-12-21');
  });

  it('sem data fixada, mostra a data real de hoje', async () => {
    await configurar();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const data = (fixture.nativeElement as HTMLElement).querySelector('.casco__hoje time');
    expect(data?.textContent?.trim()).toBe(formatarData(dataLocalIso(new Date())));
  });

  it('a data do casco vira quando o dia vira, sem recarregar a página', async () => {
    const hoje = signal('2026-12-21');
    const relogio: Relogio = { hoje };
    await configurar([{ provide: RELOGIO, useValue: relogio }]);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const data = (fixture.nativeElement as HTMLElement).querySelector('.casco__hoje time');
    expect(data?.textContent?.trim()).toBe('21/12/2026');

    hoje.set('2026-12-22');
    await fixture.whenStable();
    expect(data?.textContent?.trim()).toBe('22/12/2026');
    expect(data?.getAttribute('datetime')).toBe('2026-12-22');
  });
  it('mostra quantas OS existem ao lado de "Ordens de serviço", com texto para leitor de tela', async () => {
    await configurar();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await carregarPessoas(fixture);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/ordens-servico').flush([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
    fixture.detectChanges();

    const link = (fixture.nativeElement as HTMLElement).querySelector('.casco__link') as HTMLElement;
    const contagem = link.querySelector('.casco__contagem') as HTMLElement;
    expect(contagem.textContent?.replace(/\s+/g, ' ').trim()).toBe('(3 OS)');
    const visivel = [...contagem.childNodes]
      .filter((n) => !(n instanceof HTMLElement && n.classList.contains('visualmente-oculto')))
      .map((n) => n.textContent)
      .join('')
      .trim();
    expect(visivel).toBe('3');
    http.verify();
  });

  it('reconta as OS a cada navegação (uma OS nova aparece no menu)', async () => {
    await configurar();
    const harness = await RouterTestingHarness.create();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await carregarPessoas(fixture);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/ordens-servico').flush([{ id: 'a' }]);
    await harness.navigateByUrl('/ordens-servico/abc');
    http.expectOne('/api/ordens-servico').flush([{ id: 'a' }, { id: 'b' }]);
    fixture.detectChanges();

    const contagem = (fixture.nativeElement as HTMLElement).querySelector('.casco__contagem');
    expect(contagem?.textContent).toContain('2');
    http.verify();
  });

  it('sem resposta da API, o número some do menu', async () => {
    await configurar();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await carregarPessoas(fixture);
    TestBed.inject(HttpTestingController)
      .expectOne('/api/ordens-servico')
      .flush('erro', { status: 500, statusText: 'Erro' });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.casco__contagem')).toBeNull();
  });
});
