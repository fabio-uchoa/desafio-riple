import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Entrar } from './entrar';
import { Sessao } from './sessao';
import { ADMIN, SEM_PERFIL } from './sessao-de-teste';

@Component({ template: '' })
class Vazia {}

describe('Entrar', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'entrar', component: Entrar },
          { path: '**', component: Vazia },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function abrir(url = '/entrar'): Promise<void> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    el = harness.routeNativeElement as HTMLElement;
    document.body.append(harness.fixture.nativeElement);
  }

  const campo = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
  const botao = () => el.querySelector<HTMLButtonElement>('button[type=submit]')!;

  async function enviar(email: string, senha: string): Promise<void> {
    campo('email').value = email;
    campo('senha').value = senha;
    botao().click();
    await atualizar();
  }

  async function atualizar(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it('tem título, campos com rótulo e preenchimento automático, e nenhum link de cadastro', async () => {
    await abrir();
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Entrar');
    expect(el.querySelector('label[for=email]')?.textContent?.trim()).toBe('E-mail');
    expect(el.querySelector('label[for=senha]')?.textContent?.trim()).toBe('Senha');
    expect(campo('email').getAttribute('autocomplete')).toBe('username');
    expect(campo('senha').getAttribute('autocomplete')).toBe('current-password');
    expect(campo('senha').type).toBe('password');
    expect(el.querySelectorAll('a')).toHaveLength(0);
  });

  it('com campos vazios, aponta os dois, leva o foco ao primeiro e não chama a API', async () => {
    await abrir();
    await enviar(' ', '');
    expect(campo('email').getAttribute('aria-invalid')).toBe('true');
    expect(campo('email').getAttribute('aria-describedby')).toBe('email-erro');
    expect(el.querySelector('#email-erro')?.textContent?.trim()).toBe('Informe o e-mail.');
    expect(el.querySelector('#senha-erro')?.textContent?.trim()).toBe('Informe a senha.');
    expect(document.activeElement).toBe(campo('email'));
  });

  it('enquanto envia, o botão fica ocupado e um segundo clique não repete o pedido', async () => {
    await abrir();
    await enviar(' admin@exemplo.test ', ' senha ');
    expect(botao().getAttribute('aria-busy')).toBe('true');
    expect(botao().textContent?.trim()).toBe('Entrando...');
    botao().click();
    const req = http.expectOne('/api/auth/entrar');
    // O e-mail perde os espaços; a senha vai como foi digitada.
    expect(req.request.body).toEqual({ email: 'admin@exemplo.test', senha: ' senha ' });
    req.flush(ADMIN);
    await atualizar();
  });

  it('com a conta certa, guarda a sessão e vai para a página pedida', async () => {
    await abrir('/entrar?voltar=%2Fordens-servico%2Fabc');
    await enviar('admin@exemplo.test', 'x');
    http.expectOne('/api/auth/entrar').flush(ADMIN);
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/ordens-servico/abc'));
    expect(TestBed.inject(Sessao).usuario()).toEqual(ADMIN);
  });

  it('não sai do sistema por um endereço externo', async () => {
    await abrir('/entrar?voltar=%2F%2Fmal.test');
    await enviar('admin@exemplo.test', 'x');
    http.expectOne('/api/auth/entrar').flush(ADMIN);
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/ordens-servico'));
  });

  it('conta sem perfil vai para o aviso', async () => {
    await abrir();
    await enviar('sem-perfil@exemplo.test', 'x');
    http.expectOne('/api/auth/entrar').flush(SEM_PERFIL);
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/sem-acesso'));
  });

  it('recusa da API aparece na faixa de erro, mantém o e-mail e volta o foco à senha', async () => {
    await abrir();
    await enviar('admin@exemplo.test', 'errada');
    http
      .expectOne('/api/auth/entrar')
      .flush({ mensagem: 'E-mail ou senha incorretos.' }, { status: 401, statusText: 'x' });
    await atualizar();
    const alerta = el.querySelector('.alerta--erro');
    expect(alerta?.getAttribute('role')).toBe('alert');
    expect(alerta?.textContent?.trim()).toBe('E-mail ou senha incorretos.');
    expect(campo('email').value).toBe('admin@exemplo.test');
    expect(document.activeElement).toBe(campo('senha'));
    expect(botao().textContent?.trim()).toBe('Entrar');
  });

  it('quando a sessão terminou no meio do uso, explica por que voltou à entrada', async () => {
    TestBed.inject(Sessao).encerrarPorExpiracao();
    await abrir();
    expect(el.querySelector('[role=status]')?.textContent?.trim()).toBe(
      'Sua sessão terminou. Entre de novo para continuar.',
    );
  });
});
