import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SituacaoDoTermo } from '../documentos/documentos.api';
import { SituacaoOs } from '../ordens-servico/ordens-servico.api';
import { Periodo } from './fechamento.api';
import { ItemDoPeriodo } from './itens-do-periodo';

export interface OsDoFornecedor {
  os: { id: string; numero: string; situacao: SituacaoOs };
  projeto: string;
  /** Lançamentos que o gestor ainda vai aprovar ou recusar. */
  pendentes: number;
  /** Só os aprovados. */
  minutos: number;
  /** Texto decimal ("9600.00"); nulo até a OS fechar. */
  valor: string | null;
  /** `YYYY-MM-DD`. */
  fechadaEm: string | null;
  reabertaEm: string | null;
  /** O termo de aceite do fechamento em vigor; nulo até o gestor emitir. */
  termo: SituacaoDoTermo | null;
}

export interface PainelDoFornecedor {
  /** A razão social. */
  fornecedor: string;
  /** Do mais recente ao mais antigo, sem os que ainda não começaram. */
  periodos: Periodo[];
  periodo: Periodo | null;
  ordens: OsDoFornecedor[];
  total: {
    ordens: number;
    fechadas: number;
    minutos: number;
    valor: string;
    emAberto: { minutos: number; pendentes: number };
  };
}

@Injectable({ providedIn: 'root' })
export class FornecedorApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/fornecedor/periodos';

  painel(periodoId: string | null): Observable<PainelDoFornecedor> {
    return this.http.get<PainelDoFornecedor>(this.base, {
      params: periodoId ? { periodo: periodoId } : {},
    });
  }

  detalhe(periodoId: string, osId: string): Observable<{ itens: ItemDoPeriodo[] }> {
    return this.http.get<{ itens: ItemDoPeriodo[] }>(this.rota(periodoId, osId));
  }

  /** Vai com a versão que a tela mostrou: se o gestor corrigiu, nada é confirmado (422). */
  confirmarRecebimento(periodoId: string, osId: string, versao: number): Observable<void> {
    return this.http.put<void>(`${this.rota(periodoId, osId)}/termo/recebimento`, { versao });
  }

  desfazerRecebimento(periodoId: string, osId: string): Observable<void> {
    return this.http.delete<void>(`${this.rota(periodoId, osId)}/termo/recebimento`);
  }

  rota(periodoId: string, osId: string): string {
    return `${this.base}/${periodoId}/ordens/${osId}`;
  }
}
