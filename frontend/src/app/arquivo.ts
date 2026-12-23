// Arquivos que a API devolve: pedir, com a mensagem de erro que dá para ler, e salvar no computador.
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, from, map, switchMap, throwError } from 'rxjs';

export interface Arquivo {
  nome: string;
  conteudo: Blob;
}

/** O nome é o que a API manda no cabeçalho. */
export function pedirArquivo(http: HttpClient, url: string): Observable<Arquivo> {
  return http.get(url, { observe: 'response', responseType: 'blob' }).pipe(
    map(({ headers, body }) => ({
      nome: /filename="([^"]+)"/.exec(headers.get('Content-Disposition') ?? '')?.[1] ?? 'arquivo',
      conteudo: body ?? new Blob(),
    })),
    catchError((e: unknown) =>
      from(comCorpoLido(e)).pipe(switchMap((lido) => throwError(() => lido))),
    ),
  );
}

/** Num pedido de arquivo, o JSON do erro também chega como arquivo. */
async function comCorpoLido(erro: unknown): Promise<unknown> {
  if (!(erro instanceof HttpErrorResponse) || !(erro.error instanceof Blob)) return erro;
  const { status, statusText, headers, url } = erro;
  const error: unknown = await erro.error
    .text()
    .then(JSON.parse)
    .catch(() => null);
  return new HttpErrorResponse({ status, statusText, headers, url: url ?? undefined, error });
}

export function salvar({ nome, conteudo }: Arquivo): void {
  const url = URL.createObjectURL(conteudo);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  link.click();
  // Só depois do clique: o navegador ainda está lendo o endereço.
  setTimeout(() => URL.revokeObjectURL(url));
}
