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
    expect(el.querySelector('.servicos__nota')).toBeNull();
  });

  it('quando a API não responde, ela está fora do ar e o banco fica desconhecido', async () => {
    const el = await abrir((r) => r.flush('erro', { status: 502, statusText: 'Bad Gateway' }));
    expect(situacoesNaTela(el)).toEqual(['Fora do ar', 'Desconhecido']);
    const [api, banco] = [...el.querySelectorAll('dd .situacao')];
    expect(api.classList).toContain('situacao--fora');
    // O banco não foi consultado: nem vermelho de fora do ar, nem verde de respondendo.
    expect([...banco.classList].filter((c) => c.startsWith('situacao--'))).toEqual([
      'situacao--desconhecido',
    ]);
    expect(el.querySelector('.servicos__nota')?.textContent?.trim()).toBe(
      'Sem resposta da API, não há como saber se o banco está no ar.',
    );
  });

  it('erro de rede (sem status) também deixa o banco desconhecido', async () => {
    const el = await abrir((r) => r.error(new ProgressEvent('error')));
    expect(situacoesNaTela(el)).toEqual(['Fora do ar', 'Desconhecido']);
  });

  it('com a API respondendo, banco fora do ar é "Fora do ar", e não desconhecido', async () => {
    const el = await abrir((r) => r.flush({ api: 'ok', banco: 'indisponivel' }));
    expect(situacoesNaTela(el)).toEqual(['Respondendo', 'Fora do ar']);
    const banco = el.querySelectorAll('dd .situacao')[1];
    expect(banco.classList).toContain('situacao--fora');
    expect(banco.classList).not.toContain('situacao--desconhecido');
    expect(el.querySelector('.servicos__nota')).toBeNull();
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
