import { HttpErrorResponse } from '@angular/common/http';
import { codigoDeErro, mensagemDeErro } from './erro-api';

describe('mensagemDeErro', () => {
  it('avisa de falha de rede quando o status é 0', () => {
    const erro = new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') });
    expect(mensagemDeErro(erro)).toBe('Não foi possível falar com o servidor.');
  });

  it('devolve a mensagem do corpo da API', () => {
    const erro = new HttpErrorResponse({
      status: 422,
      error: { codigo: 'OS_ESP_SEM_SALDO', mensagem: 'A ESP não tem saldo.' },
    });
    expect(mensagemDeErro(erro)).toBe('A ESP não tem saldo.');
  });

  it('usa a mensagem genérica quando o corpo não traz mensagem', () => {
    expect(mensagemDeErro(new HttpErrorResponse({ status: 500, error: 'x' }))).toBe(
      'Ocorreu um erro inesperado. Tente de novo.',
    );
    expect(mensagemDeErro(new Error('x'))).toBe('Ocorreu um erro inesperado. Tente de novo.');
    expect(mensagemDeErro(null)).toBe('Ocorreu um erro inesperado. Tente de novo.');
  });
});

describe('codigoDeErro', () => {
  it('devolve o código da regra e null para o resto', () => {
    const com = (error: unknown) => new HttpErrorResponse({ status: 422, error });
    expect(codigoDeErro(com({ codigo: 'AP_SEM_SALDO', mensagem: 'x' }))).toBe('AP_SEM_SALDO');
    expect(codigoDeErro(com({ codigo: 7 }))).toBeNull();
    expect(codigoDeErro(com(null))).toBeNull();
    expect(codigoDeErro(new Error('x'))).toBeNull();
  });
});
