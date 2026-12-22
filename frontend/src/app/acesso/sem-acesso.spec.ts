import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { SemAcesso } from './sem-acesso';
import { Conta } from './sessao';
import { ATE, comSessao, FORNECEDOR, GESTOR, SEM_PERFIL } from './sessao-de-teste';

function montar(conta: Conta): HTMLElement {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideRouter([]), comSessao(conta)],
  });
  const fixture = TestBed.createComponent(SemAcesso);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('SemAcesso', () => {
  it('diz à conta sem perfil que ainda não há telas para ela', () => {
    const el = montar(SEM_PERFIL);
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Sua conta ainda não tem telas');
    expect(el.textContent).toContain('Peça ao administrador um perfil para a conta');
    expect(el.querySelector('a')).toBeNull();
  });

  it('a quem tem telas, diz que a página não é do perfil e leva à tela inicial dele', () => {
    const el = montar(ATE);
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Seu perfil não abre esta página');
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/apontamentos');
    TestBed.resetTestingModule();
    expect(montar(GESTOR).querySelector('a')?.getAttribute('href')).toBe('/ordens-servico');
    TestBed.resetTestingModule();
    const link = montar(FORNECEDOR).querySelector('a');
    expect(link?.getAttribute('href')).toBe('/fornecedor');
    expect(link?.textContent?.trim()).toBe('Ver os períodos');
  });
});
