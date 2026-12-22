import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { SemAcesso } from './sem-acesso';
import { Conta } from './sessao';
import { ATE, comSessao, FORNECEDOR, GESTOR } from './sessao-de-teste';

function montar(conta: Conta): HTMLElement {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideRouter([]), comSessao(conta)],
  });
  const fixture = TestBed.createComponent(SemAcesso);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('SemAcesso', () => {
  it('diz ao gestor do fornecedor que ainda não há telas para o perfil', () => {
    const el = montar(FORNECEDOR);
    expect(el.querySelector('h1')?.textContent?.trim()).toBe(
      'Ainda não há telas para o seu perfil',
    );
    expect(el.textContent).toContain('Gestor do Fornecedor');
    expect(el.querySelector('a')).toBeNull();
  });

  it('a quem tem telas, diz que a página não é do perfil e leva à tela inicial dele', () => {
    const el = montar(ATE);
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Seu perfil não abre esta página');
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/apontamentos');
    TestBed.resetTestingModule();
    expect(montar(GESTOR).querySelector('a')?.getAttribute('href')).toBe('/ordens-servico');
  });
});
