import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type SituacaoOs = 'ativa' | 'suspensa' | 'concluida' | 'cancelada';

/** Horas e valores chegam como strings decimais (ex.: "150.000000", "14000.00"). */
export interface ResumoOs {
  id: string;
  numero: string;
  processoSei: string;
  projeto: { codigo: string; nome: string };
  fornecedor: { razaoSocial: string };
  situacao: SituacaoOs;
  horasTotais: string;
  horasConsumidas: string;
  saldoHoras: string;
  valorTotal: string;
  /** Datas no formato `YYYY-MM-DD`. */
  vigenciaInicio: string;
  vigenciaFim: string;
}

export interface PessoaAlocada {
  pessoaId: string;
  nome: string;
}

export interface ItemOsDetalhe {
  id: string;
  itemContratoId: string;
  perfil: string;
  horas: string;
  valorUnitario: string;
  valorTotal: string;
  horasConsumidas: string;
  /** Parte do item do contrato: horas desta OS, das outras OS e livres. */
  noContrato: {
    horasTotais: string;
    horasDestaOs: string;
    horasOutrasOs: string;
    horasLivres: string;
  };
  alocados: PessoaAlocada[];
}

export interface DetalheOs extends Omit<ResumoOs, 'projeto'> {
  projeto: { id: string; codigo: string; nome: string };
  contrato: { id: string; numero: string; vigenciaInicio: string; vigenciaFim: string };
  /** Valor da ESP repartido entre esta OS, as outras OS e o saldo disponível. */
  esp: {
    id: string;
    numero: string;
    cliente: string;
    saldoDisponivel: string;
    valorTotal: string;
    valorDestaOs: string;
    valorOutrasOs: string;
  };
  unidade: { id: string; nome: string };
  itens: ItemOsDetalhe[];
}

/** A OS para quem está alocado nela: só os próprios itens, sem valores, contrato, ESP nem pessoas. */
export interface OsAlocada extends Pick<
  ResumoOs,
  'id' | 'numero' | 'situacao' | 'projeto' | 'vigenciaInicio' | 'vigenciaFim'
> {
  itens: {
    id: string;
    perfil: string;
    horas: string;
    horasConsumidas: string;
    saldoHoras: string;
  }[];
}

/** Corpo de criar e editar. As horas vão como número JSON. */
export interface EntradaOs {
  numero: string;
  processoSei: string;
  contratoId: string;
  projetoId: string;
  espId: string;
  unidadeId: string;
  vigenciaInicio: string;
  vigenciaFim: string;
  itens: { itemContratoId: string; horas: number }[];
}

export interface PessoaElegivel {
  id: string;
  nome: string;
  unidadeId: string;
}

export interface ItemContrato {
  id: string;
  perfil: string;
  horas: string;
  valorUnitario: string;
  horasDisponiveis: string;
}

export interface Contrato {
  id: string;
  numero: string;
  fornecedor: { id: string; razaoSocial: string; ativo: boolean };
  vigenciaInicio: string;
  vigenciaFim: string;
  itens: ItemContrato[];
}

export interface EspDoProjeto {
  id: string;
  numero: string;
  cliente: string;
  valorTotal: string;
  valorComprometido: string;
  saldoDisponivel: string;
}

export interface Projeto {
  id: string;
  codigo: string;
  nome: string;
  esps: EspDoProjeto[];
}

export interface Unidade {
  id: string;
  nome: string;
  tipo: string;
  unidadeMaeId: string | null;
}

@Injectable({ providedIn: 'root' })
export class OrdensServicoApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/ordens-servico';

  listar(): Observable<ResumoOs[]> {
    return this.http.get<ResumoOs[]>(this.base);
  }

  detalhar(id: string): Observable<DetalheOs> {
    return this.http.get<DetalheOs>(`${this.base}/${id}`);
  }

  detalharAlocada(id: string): Observable<OsAlocada> {
    return this.http.get<OsAlocada>(`${this.base}/${id}/alocada`);
  }

  criar(entrada: EntradaOs): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(this.base, entrada);
  }

  editar(id: string, entrada: EntradaOs): Observable<{ id: string }> {
    return this.http.put<{ id: string }>(`${this.base}/${id}`, entrada);
  }

  mudarSituacao(
    id: string,
    situacao: SituacaoOs,
  ): Observable<{ id: string; situacao: SituacaoOs }> {
    return this.http.patch<{ id: string; situacao: SituacaoOs }>(`${this.base}/${id}/situacao`, {
      situacao,
    });
  }

  pessoasElegiveis(id: string): Observable<PessoaElegivel[]> {
    return this.http.get<PessoaElegivel[]>(`${this.base}/${id}/pessoas-elegiveis`);
  }

  alocar(id: string, itemOsId: string, pessoaId: string): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${this.base}/${id}/itens/${itemOsId}/alocacoes`, {
      pessoaId,
    });
  }

  desalocar(id: string, itemOsId: string, pessoaId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}/itens/${itemOsId}/alocacoes/${pessoaId}`);
  }

  contratos(): Observable<Contrato[]> {
    return this.http.get<Contrato[]>('/api/contratos');
  }

  projetos(): Observable<Projeto[]> {
    return this.http.get<Projeto[]>('/api/projetos');
  }

  unidades(): Observable<Unidade[]> {
    return this.http.get<Unidade[]>('/api/unidades');
  }
}
