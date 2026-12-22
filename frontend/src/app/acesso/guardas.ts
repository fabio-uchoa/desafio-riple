import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { Permissao, Sessao, telaInicial } from './sessao';

/** Endereço da entrada, guardando a página pedida. A raiz não conta: é só o endereço do app. */
export function enderecoDaEntrada(router: Router, paginaPedida: string): UrlTree {
  const voltar = paginaPedida === '/' ? undefined : paginaPedida;
  return router.createUrlTree(['/entrar'], { queryParams: { voltar } });
}

export const exigeSessao: CanActivateFn = (_rota, estado) =>
  inject(Sessao).usuario() !== null || enderecoDaEntrada(inject(Router), estado.url);

/** Basta uma das permissões. Sem sessão, vai à entrada; sem permissão, ao aviso. */
export function exigePermissao(...permissoes: readonly Permissao[]): CanActivateFn {
  return (_rota, estado) => {
    const sessao = inject(Sessao);
    const router = inject(Router);
    if (!sessao.usuario()) return enderecoDaEntrada(router, estado.url);
    return sessao.pode(...permissoes) || router.parseUrl('/sem-acesso');
  };
}

/** A entrada é só para quem ainda não entrou. */
export const soVisitante: CanActivateFn = () => {
  const conta = inject(Sessao).usuario();
  return conta === null || inject(Router).parseUrl(telaInicial(conta));
};
