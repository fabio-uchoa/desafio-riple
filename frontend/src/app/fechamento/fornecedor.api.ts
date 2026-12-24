import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SituacaoDosDocumentos } from '../documentos/documentos.api';
import { SituacaoOs } from '../ordens-servico/ordens-servico.api';
import { Periodo } from './fechamento.api';
import { ItemDoPeriodo } from './itens-do-periodo';

export interface OsDoFornecedor {
  os: { id: string; numero: string; situacao: SituacaoOs };
  projeto: string;
  /** A razão social. */
  fornecedor: string;
  /** Lançamentos que o gestor ainda vai aprovar ou recusar. */
  pendentes: number;
  /** Só os aprovados. */
  minutos: number;
  /** Texto decimal ("9600.00"); nulo até a OS fechar. */
  valor: string | null;
  /** `YYYY-MM-DD`. */
  fechadaEm: string | null;
  reabertaEm: string | null;
  /** Os documentos do fechamento em vigor; nulo até a OS fechar. */
  documentos: SituacaoDosDocumentos | null;
}

export interface PainelDoFornecedor {
  /** A razão social; nulo quando o administrador vê todos. */
  fornecedor: string | null;
  /** Os que o administrador pode escolher; vazio para a conta do fornecedor. */
  fornecedores: { id: string; nome: string }[];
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

  /** `fornecedorId` só vale para o administrador. */
  painel(
    periodoId: string | null,
    fornecedorId: string | null = null,
  ): Observable<PainelDoFornecedor> {
    return this.http.get<PainelDoFornecedor>(this.base, {
      params: {
        ...(periodoId ? { periodo: periodoId } : {}),
        ...(fornecedorId ? { fornecedor: fornecedorId } : {}),
      },
    });
  }

  detalhe(periodoId: string, osId: string): Observable<{ itens: ItemDoPeriodo[] }> {
    return this.http.get<{ itens: ItemDoPeriodo[] }>(this.rota(periodoId, osId));
  }

  rota(periodoId: string, osId: string): string {
    return `${this.base}/${periodoId}/ordens/${osId}`;
  }
}
