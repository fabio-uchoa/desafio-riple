import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, tap } from 'rxjs';

export type Perfil = 'administrador' | 'gestor' | 'gestor_fornecedor' | 'ate';
export type Permissao =
  | 'os:consultar_todas'
  | 'os:gerenciar'
  | 'apontamento:lancar'
  | 'apontamento:aprovar'
  | 'periodo:fechar'
  | 'periodo:administrar'
  | 'periodo:consultar_fornecedor'
  | 'documento:responder';

/** A conta autenticada, como a API devolve em `/api/auth/eu` e ao entrar. */
export interface Conta {
  id: string;
  nome: string;
  email: string;
  perfis: Perfil[];
  permissoes: Permissao[];
  /** Unidade da pessoa ligada à conta; `null` sem pessoa (fornecedor). */
  unidade: { id: string; nome: string } | null;
}

export const ROTULOS_PERFIL: Record<Perfil, string> = {
  administrador: 'Administrador',
  gestor: 'Gestor',
  gestor_fornecedor: 'Gestor do Fornecedor',
  ate: 'ATE',
};

const BASE = '/api/auth';

/**
 * Quem está usando o app. A sessão mora num cookie que o JavaScript não lê; aqui fica só a conta,
 * para a tela saber o que mostrar. Quem decide o que cada um pode fazer é sempre a API.
 */
@Injectable({ providedIn: 'root' })
export class Sessao {
  private readonly http = inject(HttpClient);
  private readonly conta = signal<Conta | null>(null);
  private readonly expirou = signal(false);

  readonly usuario = this.conta.asReadonly();
  /** A sessão acabou no meio do uso: a entrada explica por que a pessoa voltou para lá. */
  readonly terminou = this.expirou.asReadonly();
  /** "Gestor", ou "Gestor, ATE" para quem tem mais de um. */
  readonly rotuloPerfis = computed(() =>
    (this.conta()?.perfis ?? []).map((p) => ROTULOS_PERFIL[p]).join(', '),
  );

  /**
   * O gestor age na unidade dele e nas abaixo; o administrador, em todas (RN-28). Ele também age por
   * qualquer pessoa e por qualquer fornecedor (DN-47).
   */
  readonly emTodasAsUnidades = computed(
    () => this.conta()?.perfis.includes('administrador') ?? false,
  );

  /** Tem ao menos uma das permissões? */
  pode(...permissoes: readonly Permissao[]): boolean {
    const minhas = this.conta()?.permissoes ?? [];
    return permissoes.some((p) => minhas.includes(p));
  }

  /** Recupera a conta ao abrir o app. Sem sessão ou sem API, segue sem conta (vai à entrada). */
  carregar(): Observable<void> {
    return this.http.get<Conta>(`${BASE}/eu`).pipe(
      catchError(() => of(null)),
      map((conta) => this.conta.set(conta)),
    );
  }

  entrar(email: string, senha: string): Observable<Conta> {
    return this.http
      .post<Conta>(`${BASE}/entrar`, { email, senha })
      .pipe(tap((conta) => this.definir(conta)));
  }

  /** Só limpa a conta depois que o servidor encerrou a sessão. */
  sair(): Observable<void> {
    return this.http.post<void>(`${BASE}/sair`, null).pipe(tap(() => this.conta.set(null)));
  }

  definir(conta: Conta): void {
    this.conta.set(conta);
    this.expirou.set(false);
  }

  encerrarPorExpiracao(): void {
    this.conta.set(null);
    this.expirou.set(true);
  }
}

/** A primeira tela de cada perfil. */
export function telaInicial(conta: Conta): string {
  if (conta.permissoes.includes('os:consultar_todas')) return '/ordens-servico';
  if (conta.permissoes.includes('apontamento:lancar')) return '/apontamentos';
  if (conta.permissoes.includes('periodo:consultar_fornecedor')) return '/fornecedor';
  return '/sem-acesso';
}

/**
 * Para onde ir depois de entrar: a página pedida, se for um endereço interno, ou a tela inicial.
 * "//site" e "/\site" começam com barra, mas o navegador os lê como outro site.
 */
export function destinoAoEntrar(conta: Conta, voltar: string | null): string {
  const interno =
    voltar !== null && /^\/(?![/\\])/.test(voltar) && !/^\/(entrar|sem-acesso)\b/.test(voltar);
  return interno ? voltar : telaInicial(conta);
}
