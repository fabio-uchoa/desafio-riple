import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApontamentosApi, AprovacaoApi, EntradaLancamento } from './apontamentos.api';

describe('ApontamentosApi', () => {
  let api: ApontamentosApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ApontamentosApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const entrada: EntradaLancamento = {
    itemOsId: 'i1',
    data: '2026-12-22',
    entrada: '08:00',
    saida: '16:30',
    saidaNoDiaSeguinte: false,
    atividade: 'Ajuste no relatório',
  };

  it('itensDisponiveis: GET /api/apontamentos/itens', () => {
    api.itensDisponiveis().subscribe();
    expect(http.expectOne('/api/apontamentos/itens').request.method).toBe('GET');
  });

  it('doMes: GET /api/apontamentos com mes=AAAA-MM', () => {
    api.doMes('2026-12').subscribe();
    const req = http.expectOne((r) => r.url === '/api/apontamentos');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('mes')).toBe('2026-12');
  });

  it('lancar: POST /api/apontamentos com a entrada', () => {
    api.lancar(entrada).subscribe();
    const req = http.expectOne('/api/apontamentos');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(entrada);
  });

  it('com a pessoa escolhida pelo administrador, toda chamada leva o id dela', () => {
    api.itensDisponiveis('p3').subscribe();
    api.doMes('2026-12', 'p3').subscribe();
    api.dia('2026-12-22', 'p3').subscribe();
    api.lancar(entrada, 'p3').subscribe();
    api.excluir('a1', 'p3').subscribe();
    const pedidos = http.match(() => true).map((p) => p.request);
    expect(pedidos.map((p) => `${p.method} ${p.url}`)).toEqual([
      'GET /api/apontamentos/itens',
      'GET /api/apontamentos',
      'GET /api/apontamentos/dia',
      'POST /api/apontamentos',
      'DELETE /api/apontamentos/a1',
    ]);
    expect(pedidos.map((p) => p.params.get('pessoa'))).toEqual(Array(5).fill('p3'));
  });

  it('excluir: DELETE /api/apontamentos/:id', () => {
    api.excluir('a1').subscribe();
    expect(http.expectOne('/api/apontamentos/a1').request.method).toBe('DELETE');
  });
});

describe('AprovacaoApi', () => {
  let api: AprovacaoApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AprovacaoApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('fila: GET /api/aprovacao com a situação e só os filtros preenchidos', () => {
    api.fila({ situacao: 'pendente', os: '', inicio: '', fim: '' }).subscribe();
    const semFiltro = http.expectOne((r) => r.url === '/api/aprovacao').request;
    expect(semFiltro.method).toBe('GET');
    expect(semFiltro.params.toString()).toBe('situacao=pendente');

    api
      .fila({ situacao: 'aprovado', os: '2/2026', inicio: '2026-12-01', fim: '2026-12-31' })
      .subscribe();
    const { params } = http.expectOne((r) => r.url === '/api/aprovacao').request;
    expect(params.get('situacao')).toBe('aprovado');
    expect(params.get('os')).toBe('2/2026');
    expect(params.get('inicio')).toBe('2026-12-01');
    expect(params.get('fim')).toBe('2026-12-31');
  });

  it('aprovar: POST /api/aprovacao/aprovar com o id e a versão de cada um', () => {
    api
      .aprovar([
        { id: 'a1', versao: 0 },
        { id: 'a2', versao: 2 },
      ])
      .subscribe();
    const req = http.expectOne('/api/aprovacao/aprovar');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      lancamentos: [
        { id: 'a1', versao: 0 },
        { id: 'a2', versao: 2 },
      ],
    });
  });

  it('itens: GET /api/aprovacao/:id/itens', () => {
    api.itens('a1').subscribe();
    expect(http.expectOne('/api/aprovacao/a1/itens').request.method).toBe('GET');
  });

  it('editar: PUT /api/aprovacao/:id com o lançamento e a justificativa', () => {
    const corpo = {
      itemOsId: 'i1',
      data: '2026-12-22',
      entrada: '08:00',
      saida: '16:30',
      saidaNoDiaSeguinte: false,
      atividade: 'Ajuste no relatório',
      justificativa: 'Saída corrigida conforme a portaria',
      versao: 1,
    };
    api.editar('a1', corpo).subscribe();
    const req = http.expectOne('/api/aprovacao/a1');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(corpo);
  });

  it('recusar: POST /api/aprovacao/:id/recusar com o motivo e a versão', () => {
    api.recusar({ id: 'a1', versao: 1 }, 'Falta detalhar').subscribe();
    const req = http.expectOne('/api/aprovacao/a1/recusar');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ motivo: 'Falta detalhar', versao: 1 });
  });
});
