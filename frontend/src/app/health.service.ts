import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';

export type Situacao = 'ok' | 'indisponivel';

export interface HealthStatus {
  api: Situacao;
  banco: Situacao;
}

@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly http = inject(HttpClient);

  verificar(): Observable<HealthStatus> {
    return this.http
      .get<HealthStatus>('/api/health')
      .pipe(catchError(() => of<HealthStatus>({ api: 'indisponivel', banco: 'indisponivel' })));
  }
}
