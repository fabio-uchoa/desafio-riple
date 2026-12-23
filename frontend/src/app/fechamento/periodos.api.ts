import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export interface PeriodoCadastrado {
  id: string;
  /** "dezembro de 2026". */
  nome: string;
  /** `YYYY-MM-DD`, inclusivas. */
  inicio: string;
  fim: string;
  terminou: boolean;
  /** O fechamento em vigor do período inteiro; `em` é `YYYY-MM-DD`. */
  fechamento: { id: string; por: string; em: string } | null;
  /** Os fechamentos já reabertos, do mais recente ao mais antigo. */
  historico: {
    id: string;
    fechadoPor: string;
    fechadoEm: string;
    reabertoPor: string;
    reabertoEm: string;
    justificativa: string;
  }[];
  /** OS fechadas no período e, delas, quantas ainda não têm o termo assinado. */
  fechadas: number;
  semTermo: number;
  /** Números das OS com horas que ainda não fecharam: impedem fechar o período. */
  aFaturar: string[];
  /** Já teve fechamento: as datas não mudam mais e ele não pode ser excluído. */
  usado: boolean;
}

export interface DatasDoPeriodo {
  inicio: string;
  fim: string;
}

@Injectable({ providedIn: 'root' })
export class PeriodosApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/periodos';

  /** Do mais recente ao mais antigo. */
  listar(): Observable<PeriodoCadastrado[]> {
    return this.http.get<PeriodoCadastrado[]>(this.base);
  }

  criar(datas: DatasDoPeriodo): Observable<unknown> {
    return this.http.post(this.base, datas);
  }

  editar(id: string, datas: DatasDoPeriodo): Observable<unknown> {
    return this.http.put(`${this.base}/${id}`, datas);
  }

  excluir(id: string): Observable<unknown> {
    return this.http.delete(`${this.base}/${id}`);
  }

  fechar(id: string): Observable<unknown> {
    return this.http.post(`${this.base}/${id}/fechar`, null);
  }

  /** Vai com o fechamento que a tela mostrou: se já é outro, o servidor não reabre (422). */
  reabrir(id: string, corpo: { fechamentoId: string; justificativa: string }): Observable<unknown> {
    return this.http.post(`${this.base}/${id}/reabrir`, corpo);
  }
}
