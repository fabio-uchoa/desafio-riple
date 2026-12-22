import { HttpErrorResponse } from '@angular/common/http';

export function mensagemDeErro(erro: unknown): string {
  if (erro instanceof HttpErrorResponse) {
    if (erro.status === 0) return 'Não foi possível falar com o servidor.';
    const corpo: unknown = erro.error;
    if (corpo && typeof corpo === 'object' && 'mensagem' in corpo) {
      const { mensagem } = corpo as { mensagem: unknown };
      if (typeof mensagem === 'string' && mensagem) return mensagem;
    }
  }
  return 'Ocorreu um erro inesperado. Tente de novo.';
}

/** O `codigo` da regra que o servidor devolveu; null se o erro não veio de uma regra. */
export function codigoDeErro(erro: unknown): string | null {
  if (!(erro instanceof HttpErrorResponse)) return null;
  const corpo: unknown = erro.error;
  if (!corpo || typeof corpo !== 'object' || !('codigo' in corpo)) return null;
  return typeof corpo.codigo === 'string' ? corpo.codigo : null;
}
