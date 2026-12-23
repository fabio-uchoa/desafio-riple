import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { exigePermissao, exigeSessao, soVisitante } from './guardas';
import { sessaoTerminou } from './sessao.interceptor';
import { destinoAoEntrar, Sessao } from './sessao';
import { ADMIN, ATE, FORNECEDOR, GESTOR, SEM_PERFIL } from './sessao-de-teste';

@Component({ template: '' })
class Vazia {}

describe('Sessao', () => {
  let http: HttpTestingController;
  let sessao: Sessao;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([sessaoTerminou])),
        provideHttpClientTesting(),
        provideRouter([
          { path: '', pathMatch: 'full', component: Vazia, canActivate: [exigeSessao] },
          { path: 'entrar', component: Vazia, canActivate: [soVisitante] },
          { path: 'sem-acesso', component: Vazia, canActivate: [exigeSessao] },
          {
            path: 'ordens-servico',
            component: Vazia,
            canActivate: [exigePermissao('os:consultar_todas')],
          },
          {
            path: 'ordens-servico/nova',
            component: Vazia,
            canActivate: [exigePermissao('os:gerenciar')],
          },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    sessao = TestBed.inject(Sessao);
    router = TestBed.inject(Router);
  });

  afterEach(() => http.verify());

  it('ao abrir o app, recupera a conta da sessão que o navegador já tem', () => {
    sessao.carregar().subscribe();
    http.expectOne('/api/auth/eu').flush(ADMIN);
    expect(sessao.usuario()).toEqual(ADMIN);
    expect(sessao.pode('os:gerenciar')).toBe(true);
  });

  it.each([401, 500])('ao abrir o app com resposta %i, segue sem sessão e sem erro', (status) => {
    let terminou = false;
    sessao.carregar().subscribe(() => (terminou = true));
    http.expectOne('/api/auth/eu').flush({}, { status, statusText: 'x' });
    expect(terminou).toBe(true);
    expect(sessao.usuario()).toBeNull();
    expect(sessao.terminou()).toBe(false);
  });

  it('ATE só consulta a OS em que está alocado', () => {
    sessao.definir(ATE);
    expect(sessao.pode('os:consultar_alocadas')).toBe(true);
    expect(sessao.pode('os:consultar_todas', 'os:gerenciar')).toBe(false);
  });

  it('sair encerra no servidor antes de limpar a conta', () => {
    sessao.definir(ADMIN);
    sessao.sair().subscribe();
    const req = http.expectOne('/api/auth/sair');
    expect(req.request.method).toBe('POST');
    expect(sessao.usuario()).toEqual(ADMIN);
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(sessao.usuario()).toBeNull();
  });

  it('sem sessão, leva à entrada guardando a página pedida', async () => {
    await router.navigateByUrl('/ordens-servico?situacao=ativa');
    expect(router.url).toBe('/entrar?voltar=%2Fordens-servico%3Fsituacao%3Dativa');
  });

  it('o endereço raiz não vira página pedida', async () => {
    await router.navigateByUrl('/');
    expect(router.url).toBe('/entrar');
  });

  it('com sessão, a entrada leva à tela inicial do perfil', async () => {
    sessao.definir(ADMIN);
    await router.navigateByUrl('/entrar');
    expect(router.url).toBe('/ordens-servico');
    sessao.definir(SEM_PERFIL);
    await router.navigateByUrl('/entrar');
    expect(router.url).toBe('/sem-acesso');
  });

  it('sem a permissão da rota, leva ao aviso', async () => {
    sessao.definir(ATE);
    await router.navigateByUrl('/ordens-servico/nova');
    expect(router.url).toBe('/sem-acesso');
    await router.navigateByUrl('/ordens-servico');
    expect(router.url).toBe('/sem-acesso');
  });

  it('401 no meio do uso limpa a conta e leva à entrada, com a página de volta', async () => {
    sessao.definir(ADMIN);
    await router.navigateByUrl('/ordens-servico');
    TestBed.inject(HttpClient)
      .get('/api/ordens-servico')
      .subscribe({ error: () => undefined });
    http.expectOne('/api/ordens-servico').flush({}, { status: 401, statusText: 'x' });
    await vi.waitFor(() => expect(router.url).toBe('/entrar?voltar=%2Fordens-servico'));
    expect(sessao.usuario()).toBeNull();
    expect(sessao.terminou()).toBe(true);
  });

  it('403 não encerra a sessão', () => {
    sessao.definir(ATE);
    TestBed.inject(HttpClient)
      .get('/api/contratos')
      .subscribe({ error: () => undefined });
    http.expectOne('/api/contratos').flush({}, { status: 403, statusText: 'x' });
    expect(sessao.usuario()).toEqual(ATE);
  });
});

describe('destinoAoEntrar', () => {
  it('volta à página interna pedida', () => {
    expect(destinoAoEntrar(ADMIN, '/ordens-servico/abc?x=1')).toBe('/ordens-servico/abc?x=1');
  });

  it.each([
    null,
    '',
    'https://mal.test',
    '//mal.test',
    '/\\mal.test',
    'javascript:alert(1)',
    '/entrar',
    '/entrar?voltar=/x',
    '/sem-acesso',
  ])('ignora %s e usa a tela inicial', (voltar) => {
    expect(destinoAoEntrar(ADMIN, voltar)).toBe('/ordens-servico');
  });

  it('ATE começa em Apontamentos; quem também é gestor, nas ordens de serviço', () => {
    expect(destinoAoEntrar(ATE, null)).toBe('/apontamentos');
    const somada = { ...ATE, permissoes: [...ATE.permissoes, ...GESTOR.permissoes] };
    expect(destinoAoEntrar(somada, null)).toBe('/ordens-servico');
  });

  it('gestor do fornecedor começa nos períodos; conta sem perfil vai para o aviso', () => {
    expect(destinoAoEntrar(FORNECEDOR, null)).toBe('/fornecedor');
    expect(destinoAoEntrar(SEM_PERFIL, null)).toBe('/sem-acesso');
  });
});
