import { Signal, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export interface EscolhaNoEndereco {
  /** Nulo sem escolha, ou com um valor que não faz sentido. */
  pedido: Signal<string | null>;
  /** Do `change` de um seletor; a opção vazia desfaz a escolha. */
  escolher: (evento: Event) => void;
}

/** Uma escolha que mora no endereço, pelo id: período, fornecedor, pessoa. Chamar na criação da tela. */
export function escolhaNoEndereco(qual: string): EscolhaNoEndereco {
  const rota = inject(ActivatedRoute);
  const router = inject(Router);
  const parametros = toSignal(rota.queryParamMap, { requireSync: true });
  return {
    pedido: computed(() => {
      const id = parametros().get(qual) ?? '';
      return UUID.test(id) ? id : null;
    }),
    escolher: (evento) =>
      void router.navigate([], {
        relativeTo: rota,
        queryParams: { [qual]: (evento.target as HTMLSelectElement).value || null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
  };
}
