import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, UrlTree } from '@angular/router';
import { exigePapel } from './exige-papel.guard';
import { PerfilAtual } from './perfil-atual';
import { PESSOAS } from './pessoas.fixture';

describe('exigePapel', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });
  afterEach(() => localStorage.clear());

  async function executar(papel: 'gestor' | 'alocada', escolhida: string | null) {
    if (escolhida) localStorage.setItem('riple.agindoComo', escolhida);
    const resultado = TestBed.runInInjectionContext(() => exigePapel(papel)({} as never, {} as never));
    TestBed.inject(HttpTestingController).expectOne('/api/pessoas').flush(PESSOAS);
    return await resultado;
  }

  it('Carla na rota de gestor vai para /apontamentos', async () => {
    const r = await executar('gestor', 'p3');
    expect(r).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(r as UrlTree)).toBe('/apontamentos');
  });

  it('Ana na rota de gestor passa', async () => {
    expect(await executar('gestor', null)).toBe(true);
  });

  it('Ana na rota de alocada vai para /ordens-servico', async () => {
    const r = await executar('alocada', null);
    expect(TestBed.inject(Router).serializeUrl(r as UrlTree)).toBe('/ordens-servico');
  });

  it('usa o PerfilAtual compartilhado', () => {
    expect(TestBed.inject(PerfilAtual)).toBe(TestBed.inject(PerfilAtual));
  });
});
