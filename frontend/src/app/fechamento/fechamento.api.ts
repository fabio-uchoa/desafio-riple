import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Arquivo, pedirArquivo } from '../arquivo';
import { SituacaoDosDocumentos } from '../documentos/documentos.api';
import { SituacaoOs } from '../ordens-servico/ordens-servico.api';

export interface Periodo {
  id: string;
  /** "dezembro de 2026". */
  nome: string;
  /** `YYYY-MM-DD`, inclusivas. */
  inicio: string;
  fim: string;
  terminou: boolean;
  /** Ainda não começou: não fecha. */
  futuro: boolean;
  /** Fechado por inteiro: nenhuma OS dele fecha nem reabre. */
  fechado: boolean;
}

/** Texto vazio não filtra. */
export interface FiltrosDoPainel {
  /** Número da OS, `N/AAAA`. */
  os: string;
  /** Id do projeto. */
  projeto: string;
}

export interface OsNoPeriodo {
  os: { id: string; numero: string; situacao: SituacaoOs };
  projeto: string;
  fornecedor: { id: string; razaoSocial: string };
  pendentes: number;
  /** Só os aprovados. O valor vem em texto decimal ("9600.00"). */
  minutos: number;
  valor: string;
  /** Quem fechou e o dia, `YYYY-MM-DD`; nulo na OS aberta. */
  fechamento: { id: string; por: string; em: string; documentos: SituacaoDosDocumentos } | null;
  /** Só na OS aberta: quem a reabriu por último neste período. */
  reabertura: { por: string; em: string } | null;
}

export interface Painel {
  /** Do mais recente ao mais antigo. */
  periodos: Periodo[];
  /** O pedido ou, sem pedir nenhum, o último que terminou. */
  periodo: Periodo | null;
  ordens: OsNoPeriodo[];
  consolidado: Consolidado;
  /** Tudo o que há no período, filtrado ou não. */
  opcoes: { os: string[]; projetos: { id: string; nome: string }[] };
}

/** Horas e valor do que já fechou; `emAberto` ainda pode mudar. */
export interface SomaDoPeriodo {
  ordens: number;
  fechadas: number;
  minutos: number;
  valor: string;
  emAberto: { minutos: number; valor: string; pendentes: number };
}

/** As mesmas OS da lista, somadas por fornecedor. */
export interface Consolidado {
  fornecedores: (SomaDoPeriodo & { fornecedor: OsNoPeriodo['fornecedor'] })[];
  total: SomaDoPeriodo;
}

export interface DetalheDaOs {
  itens: {
    itemOsId: string;
    perfil: string;
    /** Preço da hora gravado na OS. */
    valorUnitario: string;
    minutos: number;
    valor: string;
    pessoas: { id: string; nome: string; minutos: number }[];
  }[];
  /** Os fechamentos já reabertos, do mais recente ao mais antigo. */
  historico: {
    id: string;
    minutos: number;
    valor: string;
    fechadoPor: string;
    fechadoEm: string;
    reabertoPor: string;
    reabertoEm: string;
    justificativa: string;
    documentos: SituacaoDosDocumentos;
  }[];
}

const preenchidos = (valores: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(valores).filter(([, valor]) => valor !== ''));

@Injectable({ providedIn: 'root' })
export class FechamentoApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/fechamento';

  painel(periodoId: string | null, filtros: FiltrosDoPainel): Observable<Painel> {
    return this.http.get<Painel>(this.base, {
      params: preenchidos({ periodo: periodoId ?? '', ...filtros }),
    });
  }

  detalhe(periodoId: string, osId: string): Observable<DetalheDaOs> {
    return this.http.get<DetalheDaOs>(this.rota(periodoId, osId));
  }

  /** As OS fechadas do período, um item por linha, com os filtros da tela. */
  exportar(periodoId: string, filtros: FiltrosDoPainel): Observable<Arquivo> {
    const query = new URLSearchParams(preenchidos({ ...filtros })).toString();
    return pedirArquivo(this.http, `${this.base}/${periodoId}/csv${query ? `?${query}` : ''}`);
  }

  /** Vai com os totais que a tela mostrou: se mudaram, o servidor não fecha (422). */
  fechar(periodoId: string, o: OsNoPeriodo): Observable<{ id: string }> {
    const { minutos, valor } = o;
    return this.http.post<{ id: string }>(this.rota(periodoId, o.os.id), { minutos, valor });
  }

  /** Vai com o fechamento que a tela mostrou: se já é outro, o servidor não reabre (422). */
  reabrir(
    periodoId: string,
    osId: string,
    corpo: { fechamentoId: string; justificativa: string },
  ): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${this.rota(periodoId, osId)}/reabrir`, corpo);
  }

  private rota(periodoId: string, osId: string): string {
    return `${this.base}/${periodoId}/ordens/${osId}`;
  }
}
