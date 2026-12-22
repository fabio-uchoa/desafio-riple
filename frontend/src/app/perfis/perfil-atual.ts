import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export type Papel = 'gestor' | 'alocada';

export interface PessoaPerfil {
  id: string;
  nome: string;
  papel: Papel;
  unidade: { id: string; nome: string };
}

const CHAVE = 'riple.agindoComo';

/** Quem está agindo: simulação de perfil, sem login. A lista vem da API e a escolha fica no navegador. */
@Injectable({ providedIn: 'root' })
export class PerfilAtual {
  private readonly http = inject(HttpClient);
  private readonly _pessoas = signal<readonly PessoaPerfil[]>([]);
  private readonly _escolhida = signal<string | null>(lerGuardado());
  private readonly _erro = signal(false);
  private carregamento: Promise<void> | null = null;

  readonly pessoas = this._pessoas.asReadonly();
  readonly erro = this._erro.asReadonly();
  /** A pessoa guardada, se ainda existe; senão a primeira gestora (lista por nome); senão a primeira. */
  readonly atual = computed<PessoaPerfil | null>(() => {
    const lista = this._pessoas();
    return (
      lista.find((p) => p.id === this._escolhida()) ??
      lista.find((p) => p.papel === 'gestor') ??
      lista[0] ??
      null
    );
  });

  /** Busca a lista uma vez só; quem chamar depois recebe a mesma promessa. */
  garantirCarregado(): Promise<void> {
    this.carregamento ??= firstValueFrom(this.http.get<PessoaPerfil[]>('/api/pessoas')).then(
      (lista) => {
        this._pessoas.set(lista);
        this._erro.set(false);
      },
      () => this._erro.set(true),
    );
    return this.carregamento;
  }

  escolher(id: string): void {
    this._escolhida.set(id);
    try {
      localStorage.setItem(CHAVE, id);
    } catch {
      // Armazenamento indisponível: a escolha vale só nesta sessão.
    }
  }

  inicioDoPapel(papel: Papel): string {
    return papel === 'gestor' ? '/ordens-servico' : '/apontamentos';
  }
}

function lerGuardado(): string | null {
  try {
    return localStorage.getItem(CHAVE);
  } catch {
    return null;
  }
}
