import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { Arquivo, pedirArquivo } from './arquivo';
import { codigoDeErro, mensagemDeErro } from './erro-api';

describe('pedirArquivo', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  const pedir = (): Promise<Arquivo> =>
    firstValueFrom(pedirArquivo(TestBed.inject(HttpClient), '/api/termo'));

  it('traz o arquivo com o nome que a API mandou', async () => {
    const resposta = pedir();
    const conteudo = new Blob(['%PDF']);
    http.expectOne('/api/termo').flush(conteudo, {
      headers: { 'Content-Disposition': 'attachment; filename="termo-2026-12.pdf"' },
    });
    expect(await resposta).toEqual({ nome: 'termo-2026-12.pdf', conteudo });
  });

  it('lê a mensagem e o código do erro, que chegam dentro de um arquivo', async () => {
    const erro = pedir().catch((e: unknown) => e);
    const corpo = { codigo: 'TA_NAO_EMITIDO', mensagem: 'O termo ainda não foi emitido.' };
    http
      .expectOne('/api/termo')
      .flush(new Blob([JSON.stringify(corpo)]), { status: 422, statusText: 'Unprocessable' });
    expect(mensagemDeErro(await erro)).toBe('O termo ainda não foi emitido.');
    expect(codigoDeErro(await erro)).toBe('TA_NAO_EMITIDO');
  });

  it('com um erro que não é da API, ou com a rede fora, fica a mensagem geral', async () => {
    const pagina = pedir().catch((e: unknown) => e);
    http
      .expectOne('/api/termo')
      .flush(new Blob(['<html>']), { status: 502, statusText: 'Bad Gateway' });
    expect(mensagemDeErro(await pagina)).toContain('Tente de novo');

    const rede = pedir().catch((e: unknown) => e);
    http.expectOne('/api/termo').error(new ProgressEvent('error'));
    expect(mensagemDeErro(await rede)).toContain('falar com o servidor');
  });
});
