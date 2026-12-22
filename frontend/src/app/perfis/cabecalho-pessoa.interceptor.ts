import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { PerfilAtual } from './perfil-atual';

/** Manda `X-Pessoa-Id` nas chamadas à API quando já há uma pessoa atual. */
export const cabecalhoPessoa: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) return next(req);
  const pessoa = inject(PerfilAtual).atual();
  return next(pessoa ? req.clone({ setHeaders: { 'X-Pessoa-Id': pessoa.id } }) : req);
};
