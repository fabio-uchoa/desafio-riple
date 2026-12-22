import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EntradaOs, OrdensServicoApi } from './ordens-servico.api';

describe('OrdensServicoApi', () => {
  let api: OrdensServicoApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(OrdensServicoApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const entrada: EntradaOs = {
    numero: '1/2026',
    processoSei: '359.00000001/2026-01',
    contratoId: 'c',
    projetoId: 'p',
    espId: 'e',
    unidadeId: 'u',
    vigenciaInicio: '2026-01-01',
    vigenciaFim: '2026-12-31',
    itens: [{ itemContratoId: 'i', horas: 10.5 }],
  };

  it('listar: GET /api/ordens-servico', () => {
    api.listar().subscribe();
    expect(http.expectOne('/api/ordens-servico').request.method).toBe('GET');
  });

  it('detalhar: GET /api/ordens-servico/:id', () => {
    api.detalhar('a').subscribe();
    expect(http.expectOne('/api/ordens-servico/a').request.method).toBe('GET');
  });

  it('detalharAlocada: GET /api/ordens-servico/:id/alocada', () => {
    api.detalharAlocada('a').subscribe();
    expect(http.expectOne('/api/ordens-servico/a/alocada').request.method).toBe('GET');
  });

  it('criar: POST /api/ordens-servico com a entrada', () => {
    api.criar(entrada).subscribe();
    const req = http.expectOne('/api/ordens-servico');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(entrada);
  });

  it('editar: PUT /api/ordens-servico/:id com a entrada', () => {
    api.editar('a', entrada).subscribe();
    const req = http.expectOne('/api/ordens-servico/a');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(entrada);
  });

  it('mudarSituacao: PATCH /api/ordens-servico/:id/situacao', () => {
    api.mudarSituacao('a', 'suspensa').subscribe();
    const req = http.expectOne('/api/ordens-servico/a/situacao');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ situacao: 'suspensa' });
  });

  it('pessoasElegiveis: GET /api/ordens-servico/:id/pessoas-elegiveis', () => {
    api.pessoasElegiveis('a').subscribe();
    expect(http.expectOne('/api/ordens-servico/a/pessoas-elegiveis').request.method).toBe('GET');
  });

  it('alocar: POST .../itens/:itemOsId/alocacoes com pessoaId', () => {
    api.alocar('a', 'i', 'p').subscribe();
    const req = http.expectOne('/api/ordens-servico/a/itens/i/alocacoes');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ pessoaId: 'p' });
  });

  it('desalocar: DELETE .../itens/:itemOsId/alocacoes/:pessoaId', () => {
    api.desalocar('a', 'i', 'p').subscribe();
    expect(http.expectOne('/api/ordens-servico/a/itens/i/alocacoes/p').request.method).toBe(
      'DELETE',
    );
  });

  it('contratos, projetos e unidades: GET nas rotas de consulta', () => {
    api.contratos().subscribe();
    api.projetos().subscribe();
    api.unidades().subscribe();
    expect(http.expectOne('/api/contratos').request.method).toBe('GET');
    expect(http.expectOne('/api/projetos').request.method).toBe('GET');
    expect(http.expectOne('/api/unidades').request.method).toBe('GET');
  });
});
