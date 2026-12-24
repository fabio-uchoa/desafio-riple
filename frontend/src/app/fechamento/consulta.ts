// O que as telas de período (a do gestor e a do fornecedor) têm em comum.
import { Signal, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, catchError, map, of } from 'rxjs';
import { EscolhaNoEndereco, UUID, escolhaNoEndereco } from '../endereco';
import { mensagemDeErro } from '../erro-api';
import { formatarData } from '../formatacao';
import { FiltrosDoPainel, Periodo } from './fechamento.api';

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

/** O período mora no endereço; sem ele, a API escolhe. Chamar na criação da tela. */
export const periodoNoEndereco = (): EscolhaNoEndereco => escolhaNoEndereco('periodo');

/** Os filtros da tela do gestor, também no endereço; texto vazio não filtra. */
export function filtrosNoEndereco(): {
  atuais: Signal<FiltrosDoPainel>;
  filtrar: (qual: keyof FiltrosDoPainel, evento: Event) => void;
  limpar: () => void;
} {
  const rota = inject(ActivatedRoute);
  const router = inject(Router);
  const parametros = toSignal(rota.queryParamMap, { requireSync: true });
  const navegar = (queryParams: Record<string, string | null>) =>
    void router.navigate([], {
      relativeTo: rota,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  return {
    atuais: computed(
      () => {
        const os = parametros().get('os') ?? '';
        const projeto = parametros().get('projeto') ?? '';
        return {
          os: /^\d{1,9}\/\d{4}$/.test(os) ? os : '',
          projeto: UUID.test(projeto) ? projeto : '',
        };
      },
      { equal: (a, b) => a.os === b.os && a.projeto === b.projeto },
    ),
    filtrar: (qual, evento) =>
      navegar({ [qual]: (evento.target as HTMLSelectElement).value || null }),
    limpar: () => navegar({ os: null, projeto: null }),
  };
}

export const opcaoDePeriodo = (p: Periodo): { id: string; rotulo: string } => ({
  id: p.id,
  rotulo: `${p.nome} (${formatarData(p.inicio)} a ${formatarData(p.fim)})`,
});
