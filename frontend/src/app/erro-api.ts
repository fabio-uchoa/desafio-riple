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
