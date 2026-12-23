// O que as telas de período (a do gestor e a do fornecedor) têm em comum.
import { Signal, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, catchError, map, of } from 'rxjs';
import { mensagemDeErro } from '../erro-api';
import { formatarData } from '../formatacao';
import { Periodo } from './fechamento.api';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** O que se pede ao servidor, ou a mensagem do erro. */
export interface Resposta<T> {
  dados: T | null;
  erro: string | null;
}

export function comErro<T>(pedido: Observable<T>): Observable<Resposta<T>> {
  return pedido.pipe(
    map((dados) => ({ dados, erro: null })),
    catchError((e: unknown) => of({ dados: null, erro: mensagemDeErro(e) })),
  );
}

/** O período mora no endereço. Chamar na criação da tela. */
export function periodoNoEndereco(): {
  /** Nulo sem período, ou com um que não faz sentido: a API escolhe. */
  pedido: Signal<string | null>;
  escolher: (evento: Event) => void;
} {
  const rota = inject(ActivatedRoute);
  const router = inject(Router);
  const parametros = toSignal(rota.queryParamMap, { requireSync: true });
  return {
    pedido: computed(() => {
      const id = parametros().get('periodo') ?? '';
      return UUID.test(id) ? id : null;
    }),
    escolher: (evento) =>
      void router.navigate([], {
        relativeTo: rota,
        queryParams: { periodo: (evento.target as HTMLSelectElement).value },
        replaceUrl: true,
      }),
  };
}

export const opcaoDePeriodo = (p: Periodo): { id: string; rotulo: string } => ({
  id: p.id,
  rotulo: `${p.nome} (${formatarData(p.inicio)} a ${formatarData(p.fim)})`,
});
