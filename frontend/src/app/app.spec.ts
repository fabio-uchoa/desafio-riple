import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, Provider } from '@angular/core';
import { App } from './app';
import { formatarData } from './formatacao';
import { dataLocalIso, HOJE } from './ordens-servico/situacao-os';

@Component({ template: '' })
class Vazia {}

describe('App', () => {
  async function configurar(extras: Provider[] = []): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: '', component: Vazia },
          { path: 'ordens-servico', component: Vazia },
          { path: 'ordens-servico/:id', component: Vazia },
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
    expect(el.querySelector('aside.casco')).not.toBeNull();
    expect(el.querySelector('main.conteudo router-outlet')).not.toBeNull();
  });

  it('mostra a marca e os dois links de navegação', async () => {
    await configurar();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('.casco__marca')?.textContent?.trim()).toBe('Desafio Riple');
    const links = [...el.querySelectorAll('.casco__nav a.casco__link')];
    expect(links.map((a) => a.textContent?.trim())).toEqual([
      'Ordens de serviço',
      'Situação dos serviços',
    ]);
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/ordens-servico', '/']);
  });

  it('marca só o link da página atual com aria-current', async () => {
    await configurar();
    const harness = await RouterTestingHarness.create();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await harness.navigateByUrl('/ordens-servico');
    fixture.detectChanges();

    const atuais = [...fixture.nativeElement.querySelectorAll('[aria-current="page"]')] as HTMLElement[];
    expect(atuais.map((a) => a.textContent?.trim())).toEqual(['Ordens de serviço']);
  });

  it('mantém "Ordens de serviço" ativo no detalhe de uma OS', async () => {
    await configurar();
    const harness = await RouterTestingHarness.create();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await harness.navigateByUrl('/ordens-servico/abc');
    fixture.detectChanges();

    const atuais = [...fixture.nativeElement.querySelectorAll('[aria-current="page"]')] as HTMLElement[];
    expect(atuais.map((a) => a.textContent?.trim())).toEqual(['Ordens de serviço']);
  });

  it('mostra "Hoje" com a data fixada por HOJE, em dd/mm/aaaa, no pé do casco', async () => {
    await configurar([{ provide: HOJE, useValue: '2026-12-21' }]);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    const hoje = el.querySelector('aside.casco .casco__hoje');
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
});
