import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, EnvironmentProviders, Provider, signal } from '@angular/core';
import { App } from './app';
import { formatarData } from './formatacao';
import { dataLocalIso, fixarHoje, RELOGIO, Relogio } from './ordens-servico/situacao-os';
import { Sessao } from './acesso/sessao';
import { ADMIN, ATE, comSessao, FORNECEDOR, GESTOR } from './acesso/sessao-de-teste';

@Component({ template: '' })
class Vazia {}

describe('App', () => {
  async function configurar(
    extras: (Provider | EnvironmentProviders)[] = [comSessao(ADMIN)],
  ): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: '', component: Vazia },
          { path: 'entrar', component: Vazia },
          { path: 'ordens-servico', component: Vazia },
          { path: 'ordens-servico/:id', component: Vazia },
          { path: 'apontamentos', component: Vazia },
          { path: 'aprovacao', component: Vazia },
        ]),
        ...extras,
      ],
    }).compileComponents();
  }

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

  it('mostra a marca e os links de navegação', async () => {
    await configurar();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('.casco__marca')?.textContent?.trim()).toBe('Desafio Riple');
    const links = [...el.querySelectorAll('.casco__nav a.casco__link')];
    expect(links.map((a) => a.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Ordens de serviço',
      'Apontamentos',
      'Aprovação',
      'Faturamento',
      'Períodos',
      'Visão do fornecedor',
      'Situação dos serviços',
    ]);
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/ordens-servico',
      '/apontamentos',
      '/aprovacao',
      '/faturamento',
      '/periodos',
      '/fornecedor',
      '/',
    ]);
  });

  const textos = (el: HTMLElement) =>
    [...el.querySelectorAll('.casco__nav a.casco__link')].map((a) =>
      a.textContent?.replace(/\s+/g, ' ').trim(),
    );

  it('ATE vê Apontamentos e Situação dos serviços, sem Ordens de serviço nem a contagem', async () => {
    await configurar([comSessao(ATE)]);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(textos(el)).toEqual(['Apontamentos', 'Situação dos serviços']);
    expect([...el.querySelectorAll('.casco__nav a')].map((a) => a.getAttribute('href'))).toEqual([
      '/apontamentos',
      '/',
    ]);
    TestBed.inject(HttpTestingController).verify();
  });

  it('gestor vê Ordens de serviço, Aprovação, Faturamento e Situação dos serviços', async () => {
    await configurar([comSessao(GESTOR)]);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(textos(el)).toEqual([
      'Ordens de serviço',
      'Aprovação',
      'Faturamento',
      'Situação dos serviços',
    ]);
    expect([...el.querySelectorAll('.casco__nav a')].map((a) => a.getAttribute('href'))).toEqual([
      '/ordens-servico',
      '/aprovacao',
      '/faturamento',
      '/',
    ]);
  });

  it('o administrador vê todas as telas', async () => {
    await configurar([comSessao(ADMIN)]);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(textos(el)).toEqual([
      'Ordens de serviço',
      'Apontamentos',
      'Aprovação',
      'Faturamento',
      'Períodos',
      'Visão do fornecedor',
      'Situação dos serviços',
    ]);
    expect(el.querySelector('.casco__nav a[href="/periodos"]')).not.toBeNull();
  });

  it('o menu segue a conta: outra conta troca Aprovação por Apontamentos', async () => {
    await configurar([comSessao(GESTOR)]);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(textos(el)).toContain('Aprovação');

    TestBed.inject(Sessao).definir(ATE);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(textos(el)).toContain('Apontamentos');
    expect(textos(el)).not.toContain('Aprovação');
  });

  it('marca só o link da página atual com aria-current', async () => {
    await configurar();
    const harness = await RouterTestingHarness.create();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await harness.navigateByUrl('/ordens-servico');
    fixture.detectChanges();

    const atuais = [
      ...fixture.nativeElement.querySelectorAll('[aria-current="page"]'),
    ] as HTMLElement[];
    expect(atuais.map((a) => a.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Ordens de serviço',
    ]);
  });

  it('mantém "Ordens de serviço" ativo no detalhe de uma OS', async () => {
    await configurar();
    const harness = await RouterTestingHarness.create();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await harness.navigateByUrl('/ordens-servico/abc');
    fixture.detectChanges();

    const atuais = [
      ...fixture.nativeElement.querySelectorAll('[aria-current="page"]'),
    ] as HTMLElement[];
    expect(atuais.map((a) => a.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Ordens de serviço',
    ]);
  });

  it('mostra "Hoje" com a data fixada pelo relógio, em dd/mm/aaaa, no pé do casco', async () => {
    await configurar([comSessao(ADMIN), fixarHoje('2026-12-21')]);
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
    await configurar([comSessao(ADMIN), { provide: RELOGIO, useValue: relogio }]);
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
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/ordens-servico').flush([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
    fixture.detectChanges();

    const link = (fixture.nativeElement as HTMLElement).querySelector(
      '.casco__link',
    ) as HTMLElement;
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
    TestBed.inject(HttpTestingController)
      .expectOne('/api/ordens-servico')
      .flush('erro', { status: 500, statusText: 'Erro' });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.casco__contagem')).toBeNull();
  });

  it('mostra o nome e o perfil da conta, e sair leva à entrada', async () => {
    await configurar([comSessao(ATE)]);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const http = TestBed.inject(HttpTestingController);

    expect(el.querySelector('.casco__conta-nome')?.textContent?.trim()).toBe('Bruno Lima');
    expect(el.querySelector('.casco__conta-perfil')?.textContent?.trim()).toBe('ATE');
    el.querySelector<HTMLButtonElement>('.casco__sair')!.click();
    http.expectOne('/api/auth/sair').flush(null, { status: 204, statusText: 'x' });
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/entrar');
    expect(el.querySelector('.casco__conta')).toBeNull();
    // Sem sessão, a contagem de OS não é pedida.
    http.verify();
  });

  it('se a saída falhar, a conta continua e o casco avisa', async () => {
    await configurar();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('.casco__sair')!.click();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/auth/sair')
      .flush('x', { status: 500, statusText: 'x' });
    await fixture.whenStable();
    expect(el.querySelector('.casco__conta [role=alert]')?.textContent?.trim()).toBe(
      'Não foi possível sair. Tente de novo.',
    );
    expect(el.querySelector('.casco__conta-nome')).not.toBeNull();
  });

  it('o aviso de saída não passa para a conta seguinte', async () => {
    await configurar();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('.casco__sair')!.click();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/auth/sair')
      .flush('x', { status: 500, statusText: 'x' });
    await fixture.whenStable();
    expect(el.querySelector('.casco__conta [role=alert]')).not.toBeNull();

    TestBed.inject(Sessao).definir(ATE);
    await fixture.whenStable();
    expect(el.querySelector('.casco__conta-nome')?.textContent?.trim()).toBe('Bruno Lima');
    expect(el.querySelector('.casco__conta [role=alert]')).toBeNull();
  });

  it('sem sessão, o casco fica só com a marca e a data', async () => {
    await configurar([]);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.casco__marca')).not.toBeNull();
    expect(el.querySelector('.casco__hoje')).not.toBeNull();
    expect(el.querySelector('nav')).toBeNull();
    expect(el.querySelector('.casco__conta')).toBeNull();
    TestBed.inject(HttpTestingController).verify();
  });

  it('gestor do fornecedor não vê "Ordens de serviço" nem pede a contagem', async () => {
    await configurar([comSessao(FORNECEDOR)]);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.casco__link')];
    expect(links.map((a) => a.textContent?.trim())).toEqual(['Períodos', 'Situação dos serviços']);
    expect(links[0].getAttribute('href')).toBe('/fornecedor');
    TestBed.inject(HttpTestingController).verify();
  });
});
