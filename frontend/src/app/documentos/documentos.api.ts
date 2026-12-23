import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { codigoDeErro } from '../erro-api';

/** Em que pé estão os documentos de uma OS fechada, na ordem do caminho. */
export type Etapa =
  | 'horas_a_disponibilizar'
  | 'horas_a_validar'
  | 'rst_a_enviar'
  | 'rst_a_validar'
  | 'termo_a_emitir'
  | 'termo_a_assinar'
  | 'concluido';

/** O que quem validou respondeu. Datas em `YYYY-MM-DD` e horas em `HH:MM`, aqui e abaixo. */
export interface RespostaDada {
  aprovado: boolean;
  por: string;
  em: string;
  hora: string;
  /** Só na rejeição. */
  motivo: string | null;
}

/** O que as listas de OS mostram dos documentos. */
export interface SituacaoDosDocumentos {
  etapa: Etapa;
  /** Nulo até o gestor disponibilizar. O `id` muda a cada envio e a cada resposta, como o do RST. */
  relatorio: { id: string; em: string; resposta: RespostaDada | null } | null;
  /** Nulo até o fornecedor enviar. */
  rst: {
    id: string;
    arquivo: string;
    bytes: number;
    por: string;
    em: string;
    hora: string;
    resposta: RespostaDada | null;
  } | null;
  /** Para o fornecedor, nulo até o gestor assinar. */
  termo: {
    /** Quantas vezes já foi emitido ou corrigido. */
    versao: number;
    emitidoEm: string;
    assinadoPor: string | null;
    assinadoEm: string | null;
  } | null;
}

/** A resposta ao relatório de horas ou ao RST que está na tela. */
export interface Validacao {
  id: string;
  aprovado: boolean;
  /** Vazio na aprovação. */
  motivo: string;
}

/** O arquivo do RST e o RST que estava na tela quando ele saiu. */
export interface EnvioDoRst {
  arquivo: File;
  /** Nulo quando ainda não havia. */
  rstId: string | null;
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

export interface Termo extends CamposDoTermo {
  versao: number;
  emitidoPor: string;
  emitidoEm: string;
  /** Nulos até o gestor assinar. */
  assinadoPor: string | null;
  assinadoEm: string | null;
  assinadoHora: string | null;
}

/** Os documentos de uma OS num período fechado. */
export interface Documentos extends Omit<SituacaoDosDocumentos, 'termo'> {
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

/** Os três arquivos, no mesmo lugar na rota do gestor e na do fornecedor. */
export const arquivosDaOs = (rota: string) => ({
  relatorio: `${rota}/relatorio-de-horas`,
  rst: `${rota}/rst`,
  termo: `${rota}/termo`,
});

const DESATUALIZADO = new Set([
  'FE_NAO_FECHADO',
  'FE_ALTERADO_AGORA',
  'DO_FORA_DA_ETAPA',
  'DO_ALTERADO_AGORA',
  'TA_ALTERADO_AGORA',
  // O botão de baixar estava na tela, mas o arquivo não está mais lá.
  'RH_NAO_DISPONIVEL',
  'RST_NAO_ENVIADO',
  'TA_NAO_EMITIDO',
  'TA_NAO_ASSINADO',
]);

/** A OS ou o documento mudou depois que a tela abriu: ela precisa ser pedida de novo. */
export const telaVelha = (erro: unknown): boolean => DESATUALIZADO.has(codigoDeErro(erro) ?? '');

@Injectable({ providedIn: 'root' })
export class DocumentosApi {
  private readonly http = inject(HttpClient);

  rota(periodoId: string, osId: string): string {
    return `/api/fechamento/${periodoId}/ordens/${osId}`;
  }

  daOs(periodoId: string, osId: string): Observable<Documentos> {
    return this.http.get<Documentos>(`${this.rota(periodoId, osId)}/documentos`);
  }

  /** Vai com o fechamento e o relatório que a tela mostrou. */
  disponibilizar({ periodo, os, fechamento, relatorio }: Documentos): Observable<void> {
    return this.http.post<void>(
      `${this.rota(periodo.id, os.id)}/relatorio-de-horas/disponibilizar`,
      { fechamentoId: fechamento.id, relatorioId: relatorio?.id ?? null },
    );
  }

  /** O fornecedor responde ao relatório de horas; o gestor, ao RST. `url` é a do arquivo. */
  responder(url: string, validacao: Validacao): Observable<void> {
    return this.http.post<void>(`${url}/responder`, validacao);
  }

  /** Envia o RST, ou troca o que estava na tela. `url` é a do arquivo. */
  enviarRst(url: string, { arquivo, rstId }: EnvioDoRst): Observable<void> {
    const corpo = new FormData();
    corpo.append('rstId', rstId ?? '');
    corpo.append('arquivo', arquivo);
    return this.http.put<void>(url, corpo);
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

  /** Vai com a versão que a tela mostrou. */
  assinar({ periodo, os }: Documentos, versao: number): Observable<void> {
    return this.http.post<void>(`${this.rota(periodo.id, os.id)}/termo/assinar`, { versao });
  }
}
