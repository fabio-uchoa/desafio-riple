import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SituacaoServicos } from './situacao-servicos';

describe('SituacaoServicos', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SituacaoServicos],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function situacoesNaTela(element: HTMLElement): (string | undefined)[] {
    return [...element.querySelectorAll('dd')].map((dd) => dd.textContent?.trim());
  }

  async function abrir(resposta: (r: ReturnType<HttpTestingController['expectOne']>) => void) {
    const fixture = TestBed.createComponent(SituacaoServicos);
    fixture.detectChanges();
    resposta(http.expectOne('/api/health'));
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('mostra API e banco respondendo quando a API responde ok', async () => {
    const el = await abrir((r) => r.flush({ api: 'ok', banco: 'ok' }));
    expect(situacoesNaTela(el)).toEqual(['Respondendo', 'Respondendo']);
  });

  it('mostra fora do ar quando a API não responde', async () => {
    const el = await abrir((r) => r.flush('erro', { status: 502, statusText: 'Bad Gateway' }));
    expect(situacoesNaTela(el)).toEqual(['Fora do ar', 'Fora do ar']);
  });

  it('cada serviço tem nome e situação em quadradinho mais texto, não só cor', async () => {
    const el = await abrir((r) => r.flush({ api: 'ok', banco: 'indisponivel' }));
    expect([...el.querySelectorAll('dt')].map((dt) => dt.textContent?.trim())).toEqual([
      'API',
      'Banco de dados',
    ]);
    const marcas = [...el.querySelectorAll('dd .situacao')];
    expect(
      marcas.map((m) => [m.textContent?.trim(), m.className.includes('situacao--fora')]),
    ).toEqual([
      ['Respondendo', false],
      ['Fora do ar', true],
    ]);
    expect(marcas[0].classList).toContain('situacao--respondendo');
  });

  it('mostra "Consultando..." enquanto a resposta não chega', () => {
    const fixture = TestBed.createComponent(SituacaoServicos);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const aviso = el.querySelector('[aria-busy="true"]');
    expect(aviso?.textContent?.trim()).toBe('Consultando...');
    expect(el.querySelector('dl')).toBeNull();
    http.expectOne('/api/health').flush({ api: 'ok', banco: 'ok' });
  });

  it('diz a hora da consulta em <time>, com a data e hora completas no datetime', async () => {
    const antes = Date.now();
    const el = await abrir((r) => r.flush({ api: 'ok', banco: 'ok' }));
    const hora = el.querySelector('time');
    expect(hora?.textContent?.trim()).toMatch(/^\d{2}:\d{2}:\d{2}$/);
    const datetime = Date.parse(hora?.getAttribute('datetime') ?? '');
    expect(datetime).toBeGreaterThanOrEqual(antes - 1000);
    expect(datetime).toBeLessThanOrEqual(Date.now());
    expect(hora?.parentElement?.textContent).toContain('Consultado às');
  });
});
