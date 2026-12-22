import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Papel, PerfilAtual } from './perfil-atual';

/** Deixa passar quem tem o papel; os outros vão para o início do próprio papel. */
export function exigePapel(papel: Papel): CanActivateFn {
  return async () => {
    const perfil = inject(PerfilAtual);
    const router = inject(Router);
    await perfil.garantirCarregado();
    const atual = perfil.atual();
    if (atual?.papel === papel) return true;
    return router.createUrlTree([atual ? perfil.inicioDoPapel(atual.papel) : '/']);
  };
}
