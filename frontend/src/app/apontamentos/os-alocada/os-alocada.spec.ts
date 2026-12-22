import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { OsAlocada as Dados } from '../../ordens-servico/ordens-servico.api';
import { fixarHoje } from '../../ordens-servico/situacao-os';
import { OsAlocada } from './os-alocada';

const texto = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

function dados(mudancas: Partial<Dados> = {}): Dados {
  return {
    id: 'os-2',
    numero: '2/2026',
    situacao: 'ativa',
    projeto: { codigo: 'PRJ-001', nome: 'Portal de Serviços' },
    vigenciaInicio: '2026-02-01',
    vigenciaFim: '2026-12-31',
    itens: [
      {
        id: 'i1',
        perfil: 'Analista de Sistemas',
        horas: '120.000000',
        horasConsumidas: '96.000000',
        saldoHoras: '24.000000',
      },
    ],
    ...mudancas,
  };
}

describe('OsAlocada', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        fixarHoje('2026-12-22'),
        provideRouter([{ path: 'apontamentos/os/:id', component: OsAlocada }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/apontamentos/os/os-2');
    el = harness.routeNativeElement as HTMLElement;
  });
  afterEach(() => http.verify());

  const pedido = (id = 'os-2') => http.expectOne(`/api/ordens-servico/${id}/alocada`);
  const assentar = async () => {
    await harness.fixture.whenStable();
    harness.detectChanges();
  };

  it('mostra número, situação, projeto, vigência e os itens da pessoa', async () => {
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();
    pedido().flush(dados());
    await assentar();
    expect(texto(el.querySelector('h1'))).toBe('OS 2/2026 Ativa');
    expect([...el.querySelectorAll('dt')].map(texto)).toEqual(['Projeto', 'Vigência']);
    expect([...el.querySelectorAll('dd')].map(texto)).toEqual([
      'PRJ-001 Portal de Serviços',
      '01/02/2026 a 31/12/2026 97% do prazo decorrido',
    ]);
    expect([...el.querySelectorAll('tbody td')].map(texto)).toEqual([
      'Analista de Sistemas',
      '120,00 h',
      '96,00 h 80%',
      '24,00 h',
    ]);
    expect(el.textContent).not.toContain('R$');
    expect(el.querySelector('a.voltar')?.getAttribute('href')).toBe('/apontamentos');
  });

  it('OS cancelada não tem saldo', async () => {
    pedido().flush(dados({ situacao: 'cancelada' }));
    await assentar();
    expect(texto(el.querySelector('td[data-rotulo="Saldo"]'))).toBe('—');
  });

  it('não encontrada: mostra a mensagem e só oferece voltar', async () => {
    pedido().flush(
      { codigo: 'NAO_ENCONTRADO', mensagem: 'Ordem de serviço não encontrada.' },
      { status: 404, statusText: 'x' },
    );
    await assentar();
    expect(texto(el.querySelector('[role="alert"] p'))).toBe('Ordem de serviço não encontrada.');
    expect(el.querySelector('[role="alert"] button')).toBeNull();
    expect(el.querySelector('[role="alert"] a')?.getAttribute('href')).toBe('/apontamentos');
  });

  it('falha do servidor: tenta de novo', async () => {
    pedido().flush('x', { status: 500, statusText: 'x' });
    await assentar();
    el.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    pedido().flush(dados());
    await assentar();
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.querySelectorAll('tbody tr')).toHaveLength(1);
  });

  it('ao trocar de OS, cancela o pedido anterior', async () => {
    const primeiro = pedido();
    await harness.navigateByUrl('/apontamentos/os/os-3');
    expect(primeiro.cancelled).toBe(true);
    pedido('os-3').flush(dados({ id: 'os-3', numero: '3/2026' }));
    await assentar();
    expect(texto(el.querySelector('h1'))).toBe('OS 3/2026 Ativa');
  });
});
