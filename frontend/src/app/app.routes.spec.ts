import { TestBed } from '@angular/core/testing';
import { ApplicationInitStatus } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { appConfig } from './app.config';
import { Conta, Sessao } from './acesso/sessao';
import { ADMIN, ATE, FORNECEDOR, GESTOR } from './acesso/sessao-de-teste';

/** As rotas e a configuração de verdade: tirar uma guarda ou o interceptor tem de falhar aqui. */
describe('Rotas e configuração do app', () => {
  let http: HttpTestingController;
  let router: Router;

  async function iniciar(conta: Conta | null): Promise<void> {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    const eu = http.expectOne('/api/auth/eu');
    if (conta) eu.flush(conta);
    else eu.flush({}, { status: 401, statusText: 'x' });
    await TestBed.inject(ApplicationInitStatus).donePromise;
    router = TestBed.inject(Router);
  }

  const LISTA = '/ordens-servico';
  const AVISO = '/sem-acesso';
  const casos: [string, Conta, Record<string, string>][] = [
    [
      'administrador',
      ADMIN,
      {
        '/': '/',
        '/entrar': LISTA,
        [LISTA]: LISTA,
        '/ordens-servico/nova': '/ordens-servico/nova',
        '/ordens-servico/a/editar': '/ordens-servico/a/editar',
        '/ordens-servico/a': '/ordens-servico/a',
        // Todas as telas (DN-47).
        '/apontamentos': '/apontamentos',
        '/aprovacao': '/aprovacao',
        '/faturamento': '/faturamento',
        '/periodos': '/periodos',
        '/fornecedor': '/fornecedor',
        '/nada': LISTA,
      },
    ],
    [
      'gestor',
      GESTOR,
      {
        [LISTA]: LISTA,
        '/ordens-servico/nova': '/ordens-servico/nova',
        '/apontamentos': AVISO,
        '/aprovacao': '/aprovacao',
        '/faturamento': '/faturamento',
        // O endereço antigo leva ao novo, com o que vinha junto.
        '/fechamento?periodo=x': '/faturamento?periodo=x',
        '/fechamento/p/os/o': '/faturamento/p/os/o',
        '/periodos': AVISO,
        '/fornecedor': AVISO,
      },
    ],
    [
      'ATE',
      ATE,
      {
        '/': '/',
        '/entrar': '/apontamentos',
        [LISTA]: AVISO,
        '/ordens-servico/nova': AVISO,
        '/ordens-servico/a/editar': AVISO,
        '/ordens-servico/a': AVISO,
        '/apontamentos': '/apontamentos',
        '/apontamentos/os/a': '/apontamentos',
        '/periodos': AVISO,
        '/aprovacao': AVISO,
        '/faturamento': AVISO,
        '/fornecedor': AVISO,
        '/nada': '/apontamentos',
      },
    ],
    [
      'gestor do fornecedor',
      FORNECEDOR,
      {
        '/': '/',
        '/entrar': '/fornecedor',
        [LISTA]: AVISO,
        '/ordens-servico/nova': AVISO,
        '/ordens-servico/a/editar': AVISO,
        '/ordens-servico/a': AVISO,
        '/apontamentos': AVISO,
        '/aprovacao': AVISO,
        '/faturamento': AVISO,
        '/fornecedor': '/fornecedor',
        '/periodos': AVISO,
        '/nada': '/fornecedor',
      },
    ],
  ];

  it.each(casos)('%s abre só o que o perfil permite', async (_nome, conta, destinos) => {
    await iniciar(conta);
    for (const [pedida, final] of Object.entries(destinos)) {
      await router.navigateByUrl(pedida);
      expect(`${pedida} -> ${router.url}`).toBe(`${pedida} -> ${final}`);
    }
  });

  it('sem sessão, toda rota leva à entrada', async () => {
    await iniciar(null);
    const rotas = [
      '/',
      AVISO,
      LISTA,
      `${LISTA}/nova`,
      `${LISTA}/a`,
      `${LISTA}/a/editar`,
      '/apontamentos',
      '/aprovacao',
      '/faturamento',
      '/periodos',
      '/fornecedor',
      '/nada',
    ];
    for (const pedida of rotas) {
      await router.navigateByUrl(pedida);
      expect(`${pedida} -> ${router.url.split('?')[0]}`).toBe(`${pedida} -> /entrar`);
    }
  });

  it('um 401 no meio do uso encerra a sessão', async () => {
    await iniciar(ADMIN);
    TestBed.inject(HttpClient)
      .get('/api/projetos')
      .subscribe({ error: () => undefined });
    http.expectOne('/api/projetos').flush({}, { status: 401, statusText: 'x' });
    expect(TestBed.inject(Sessao).usuario()).toBeNull();
  });
});
