import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PerfilAtual } from './perfil-atual';
import { PESSOAS } from './pessoas.fixture';

describe('PerfilAtual', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  });
  afterEach(() => localStorage.clear());

  async function carregar(): Promise<PerfilAtual> {
    const perfil = TestBed.inject(PerfilAtual);
    const pronto = perfil.garantirCarregado();
    TestBed.inject(HttpTestingController).expectOne('/api/pessoas').flush(PESSOAS);
    await pronto;
    return perfil;
  }

  it('sem nada guardado, escolhe Ana Souza', async () => {
    const perfil = await carregar();
    expect(perfil.atual()?.nome).toBe('Ana Souza');
    expect(perfil.pessoas().length).toBe(4);
    expect(perfil.erro()).toBe(false);
  });

  it('respeita o id guardado', async () => {
    localStorage.setItem('riple.agindoComo', 'p3');
    const perfil = await carregar();
    expect(perfil.atual()?.nome).toBe('Carla Dias');
  });

  it('id guardado que não está na lista volta para Ana sem erro', async () => {
    localStorage.setItem('riple.agindoComo', 'sumiu');
    const perfil = await carregar();
    expect(perfil.atual()?.nome).toBe('Ana Souza');
    expect(perfil.erro()).toBe(false);
  });

  it('escolher grava no localStorage', async () => {
    const perfil = await carregar();
    perfil.escolher('p2');
    expect(perfil.atual()?.nome).toBe('Bruno Lima');
    expect(localStorage.getItem('riple.agindoComo')).toBe('p2');
  });

  it('busca a lista uma vez só, compartilhada', async () => {
    const perfil = TestBed.inject(PerfilAtual);
    const a = perfil.garantirCarregado();
    const b = perfil.garantirCarregado();
    TestBed.inject(HttpTestingController).expectOne('/api/pessoas').flush(PESSOAS);
    await Promise.all([a, b]);
    await perfil.garantirCarregado();
    TestBed.inject(HttpTestingController).verify();
  });

  it('sem lista da API, erro fica verdadeiro e não há pessoa atual', async () => {
    const perfil = TestBed.inject(PerfilAtual);
    const pronto = perfil.garantirCarregado();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/pessoas')
      .flush('erro', { status: 500, statusText: 'Erro' });
    await pronto;
    expect(perfil.erro()).toBe(true);
    expect(perfil.atual()).toBeNull();
  });

  it('inicioDoPapel: gestor nas OS, alocada nos apontamentos', () => {
    const perfil = TestBed.inject(PerfilAtual);
    expect(perfil.inicioDoPapel('gestor')).toBe('/ordens-servico');
    expect(perfil.inicioDoPapel('alocada')).toBe('/apontamentos');
  });
});
