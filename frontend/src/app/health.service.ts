import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';

export type Situacao = 'ok' | 'indisponivel';

/**
 * Quem consulta o banco é a API. Se a API não responde, ninguém perguntou ao banco: o estado
 * dele é desconhecido, não "fora do ar". O back nunca manda 'desconhecido'; só o front.
 */
export type SituacaoBanco = Situacao | 'desconhecido';

export interface HealthStatus {
  api: Situacao;
  banco: SituacaoBanco;
}

@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly http = inject(HttpClient);

  verificar(): Observable<HealthStatus> {
    return this.http
      .get<HealthStatus>('/api/health')
      .pipe(catchError(() => of<HealthStatus>({ api: 'indisponivel', banco: 'desconhecido' })));
  }
}
