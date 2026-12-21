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

  function situacoesNaTela(element: HTMLElement): (string | undefined)[] {
    return [...element.querySelectorAll('dd')].map((dd) => dd.textContent?.trim());
  }

  it('mostra API e banco funcionando quando a API responde ok', async () => {
    const fixture = TestBed.createComponent(SituacaoServicos);
    fixture.detectChanges();
    http.expectOne('/api/health').flush({ api: 'ok', banco: 'ok' });
    await fixture.whenStable();

    expect(situacoesNaTela(fixture.nativeElement)).toEqual(['Funcionando', 'Funcionando']);
  });

  it('mostra indisponível quando a API não responde', async () => {
    const fixture = TestBed.createComponent(SituacaoServicos);
    fixture.detectChanges();
    http.expectOne('/api/health').flush('erro', { status: 502, statusText: 'Bad Gateway' });
    await fixture.whenStable();

    expect(situacoesNaTela(fixture.nativeElement)).toEqual(['Indisponível', 'Indisponível']);
  });
});
