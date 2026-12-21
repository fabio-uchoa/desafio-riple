import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { App } from './app';

@Component({ template: '' })
class Vazia {}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: '', component: Vazia },
          { path: 'ordens-servico', component: Vazia },
        ]),
      ],
    }).compileComponents();
  });

  it('mostra a marca e os dois links de navegação', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('.casco__marca')?.textContent?.trim()).toBe('Desafio Riple');
    const links = [...el.querySelectorAll('.casco__nav a')];
    expect(links.map((a) => a.textContent?.trim())).toEqual([
      'Ordens de serviço',
      'Situação dos serviços',
    ]);
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/ordens-servico', '/']);
  });

  it('marca só o link da página atual com aria-current', async () => {
    const harness = await RouterTestingHarness.create();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await harness.navigateByUrl('/ordens-servico');
    fixture.detectChanges();

    const atuais = [...fixture.nativeElement.querySelectorAll('[aria-current="page"]')] as HTMLElement[];
    expect(atuais.map((a) => a.textContent?.trim())).toEqual(['Ordens de serviço']);
  });
});
