import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { enderecoDaEntrada } from './guardas';
import { Sessao } from './sessao';

/**
 * Um 401 no meio do uso quer dizer que a sessão acabou: limpa a conta e leva à entrada, com a
 * página atual para voltar. As rotas de `/api/auth` ficam de fora (lá o 401 é "senha errada").
 */
export const sessaoTerminou: HttpInterceptorFn = (req, next) => {
  if (req.url.startsWith('/api/auth/')) return next(req);
  const sessao = inject(Sessao);
  const router = inject(Router);
  return next(req).pipe(
    tap({
      error: (e: unknown) => {
        // Vários pedidos podem falhar juntos: só o primeiro encerra e navega.
        if (e instanceof HttpErrorResponse && e.status === 401 && sessao.usuario()) {
          sessao.encerrarPorExpiracao();
          void router.navigateByUrl(enderecoDaEntrada(router, router.url));
        }
      },
    }),
  );
};
