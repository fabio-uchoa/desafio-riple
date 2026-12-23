import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** O que as listas de OS mostram do termo. Datas em `YYYY-MM-DD`. */
export interface SituacaoDoTermo {
  /** Quantas vezes já foi emitido ou corrigido. */
  versao: number;
  emitidoEm: string;
  /** Nulos até o fornecedor confirmar que recebeu. */
  recebidoPor: string | null;
  recebidoEm: string | null;
}

/** O que o gestor preenche. */
export interface CamposDoTermo {
  tipo: 'total' | 'parcial';
  dataEmissao: string;
  dataEntrega: string;
  objeto: string;
  entregas: string;
  /** Percentual em texto decimal ("12.50"); nulo sem atraso. */
  indiceAtraso: string | null;
  local: string;
}

export interface Termo extends CamposDoTermo, SituacaoDoTermo {
  emitidoPor: string;
  /** `HH:MM`. */
  recebidoHora: string | null;
}

/** Os documentos de uma OS num período fechado. */
export interface Documentos {
  os: { id: string; numero: string };
  periodo: { id: string; nome: string; inicio: string; fim: string };
  projeto: string;
  cliente: string;
  contrato: string;
  fornecedor: string;
  unidade: string;
  fechamento: {
    id: string;
    minutos: number;
    valor: string;
    por: string;
    em: string;
    hora: string;
  };
  termo: Termo | null;
  /** Com o que o formulário começa quando ainda não há termo. */
  sugestao: CamposDoTermo;
}

/** Os dois arquivos, no mesmo lugar para o gestor e para o fornecedor da OS. */
export const arquivosDaOs = (rota: string): { relatorio: string; termo: string } => ({
  relatorio: `${rota}/relatorio-de-horas`,
  termo: `${rota}/termo`,
});

@Injectable({ providedIn: 'root' })
export class DocumentosApi {
  private readonly http = inject(HttpClient);

  rota(periodoId: string, osId: string): string {
    return `/api/fechamento/${periodoId}/ordens/${osId}`;
  }

  daOs(periodoId: string, osId: string): Observable<Documentos> {
    return this.http.get<Documentos>(`${this.rota(periodoId, osId)}/documentos`);
  }

  /** Vai com o fechamento e a versão do termo que a tela mostrou (0 sem termo). */
  emitir(
    { periodo, os, fechamento, termo }: Documentos,
    campos: CamposDoTermo,
  ): Observable<{ versao: number }> {
    return this.http.put<{ versao: number }>(`${this.rota(periodo.id, os.id)}/termo`, {
      fechamentoId: fechamento.id,
      versao: termo?.versao ?? 0,
      ...campos,
    });
  }
}
