import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { cabecalhoPessoa } from './cabecalho-pessoa.interceptor';
import { PerfilAtual } from './perfil-atual';
import { PESSOAS } from './pessoas.fixture';

describe('cabecalhoPessoa', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([cabecalhoPessoa])), provideHttpClientTesting()],
    });
  });
  afterEach(() => localStorage.clear());

  it('não põe antes de carregar', () => {
    TestBed.inject(HttpClient).get('/api/ordens-servico').subscribe();
    const req = TestBed.inject(HttpTestingController).expectOne('/api/ordens-servico');
    expect(req.request.headers.has('X-Pessoa-Id')).toBe(false);
  });

  it('põe o cabeçalho depois de escolher', async () => {
    const perfil = TestBed.inject(PerfilAtual);
    const pronto = perfil.garantirCarregado();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/pessoas').flush(PESSOAS);
    await pronto;
    perfil.escolher('p3');

    TestBed.inject(HttpClient).get('/api/ordens-servico').subscribe();
    const req = http.expectOne('/api/ordens-servico');
    expect(req.request.headers.get('X-Pessoa-Id')).toBe('p3');
  });

  it('não põe em URL fora de /api/', async () => {
    const perfil = TestBed.inject(PerfilAtual);
    const pronto = perfil.garantirCarregado();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/pessoas').flush(PESSOAS);
    await pronto;

    TestBed.inject(HttpClient).get('/assets/x.json').subscribe();
    expect(http.expectOne('/assets/x.json').request.headers.has('X-Pessoa-Id')).toBe(false);
  });
});
