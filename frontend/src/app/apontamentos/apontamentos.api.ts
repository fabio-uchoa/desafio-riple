import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SituacaoOs } from '../ordens-servico/ordens-servico.api';
import { Bloco } from './jornada';

export type SituacaoLancamento = 'pendente' | 'aprovado' | 'recusado';

/** Item de OS ativa em que a pessoa está alocada. Horas em texto decimal; o saldo também em minutos. */
export interface ItemDisponivel {
  itemOsId: string;
  os: { id: string; numero: string };
  perfil: string;
  /** Datas no formato `YYYY-MM-DD`. */
  vigenciaInicio: string;
  vigenciaFim: string;
  horas: string;
  horasConsumidas: string;
  saldoHoras: string;
  saldoMinutos: number;
}

export interface Lancamento {
  id: string;
  /** `YYYY-MM-DD`. */
  data: string;
  /** `HH:MM`; nulos nos lançamentos anteriores à entrada e saída. */
  entrada: string | null;
  saida: string | null;
  minutos: number;
  /** Minutos de almoço já descontados de `minutos`. */
  almoco: number;
  atividade: string;
  situacao: SituacaoLancamento;
  motivoRecusa: string | null;
  /** A última edição feita pelo gestor; `em` é `YYYY-MM-DD`. */
  alteracao: { por: string; em: string; justificativa: string } | null;
  /** Quem lançou, se não foi a própria pessoa. */
  lancadoPor: string | null;
  itemOsId: string;
  os: { id: string; numero: string; situacao: SituacaoOs };
  perfil: string;
  /** O período já fechou para a OS: nada muda no lançamento. */
  periodoFechado: boolean;
}

export interface LancamentosDoMes {
  /** `YYYY-MM`. */
  mes: string;
  /** Minutos do mês: `minutos` soma pendentes e aprovados; os demais são por situação. */
  totais: { minutos: number; aprovados: number; pendentes: number; recusados: number };
  lancamentos: Lancamento[];
}

/** Corpo de lançar. */
export interface EntradaLancamento {
  itemOsId: string;
  data: string;
  /** `HH:MM`; o servidor calcula os minutos. */
  entrada: string;
  saida: string;
  saidaNoDiaSeguinte: boolean;
  atividade: string;
}

/** Corpo da edição pelo gestor. */
export interface EntradaEdicao extends EntradaLancamento {
  justificativa: string;
  /** A versão que o formulário mostrou. */
  versao: number;
}

/**
 * Os lançamentos da conta ou, com `pessoa`, os da pessoa que o administrador escolheu (DN-47).
 */
@Injectable({ providedIn: 'root' })
export class ApontamentosApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/apontamentos';

  /** Quem o administrador pode escolher. */
  pessoas(): Observable<{ id: string; nome: string }[]> {
    return this.http.get<{ id: string; nome: string }[]>(`${this.base}/pessoas`);
  }

  itensDisponiveis(pessoa: string | null = null): Observable<ItemDisponivel[]> {
    return this.http.get<ItemDisponivel[]>(`${this.base}/itens`, { params: de(pessoa) });
  }

  doMes(mes: string, pessoa: string | null = null): Observable<LancamentosDoMes> {
    return this.http.get<LancamentosDoMes>(this.base, { params: { mes, ...de(pessoa) } });
  }

  /** Os horários que a pessoa já ocupou no dia, para a prévia do almoço. */
  dia(data: string, pessoa: string | null = null): Observable<Bloco[]> {
    return this.http.get<Bloco[]>(`${this.base}/dia`, { params: { data, ...de(pessoa) } });
  }

  lancar(e: EntradaLancamento, pessoa: string | null = null): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(this.base, e, { params: de(pessoa) });
  }

  excluir(id: string, pessoa: string | null = null): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`, { params: de(pessoa) });
  }
}

const de = (pessoa: string | null): Record<string, string> => (pessoa ? { pessoa } : {});

/** Lançamento na tela do gestor: das OS da unidade dele e das unidades abaixo. */
export interface LancamentoDaFila {
  id: string;
  /** `YYYY-MM-DD`. */
  data: string;
  /** `HH:MM`; nulos nos lançamentos anteriores à entrada e saída. */
  entrada: string | null;
  saida: string | null;
  minutos: number;
  /** Minutos de almoço já descontados de `minutos`. */
  almoco: number;
  atividade: string;
  /** Quantas vezes já foi alterado: volta nas ações, e o servidor avisa se mudou. */
  versao: number;
  pessoa: { id: string; nome: string };
  itemOsId: string;
  os: { id: string; numero: string; situacao: SituacaoOs };
  perfil: string;
  /** O período já fechou para a OS: não dá para editar. */
  periodoFechado: boolean;
}

/** O lançamento como a tela o mostrou. */
export type LancamentoVisto = Pick<LancamentoDaFila, 'id' | 'versao'>;

/** Filtros da tela do gestor; texto vazio não filtra. */
export interface FiltrosFila {
  situacao: 'pendente' | 'aprovado';
  /** Número da OS, `N/AAAA`. */
  os: string;
  /** `YYYY-MM-DD`, inclusivas. */
  inicio: string;
  fim: string;
}

export interface Fila {
  lancamentos: LancamentoDaFila[];
  /** As OS com lançamento pendente ou aprovado, para o seletor: não dependem dos filtros. */
  os: { id: string; numero: string }[];
  /** Quantos há em cada aba com os mesmos filtros de OS e de data. */
  contagens: { pendentes: number; aprovados: number };
}

@Injectable({ providedIn: 'root' })
export class AprovacaoApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/aprovacao';

  fila(f: FiltrosFila): Observable<Fila> {
    const params = Object.fromEntries(Object.entries(f).filter(([, valor]) => valor !== ''));
    return this.http.get<Fila>(this.base, { params });
  }

  /** Tudo ou nada: se um não pode ser aprovado, ou mudou desde que foi visto, nenhum é (422). */
  aprovar(vistos: LancamentoVisto[]): Observable<{ aprovados: number }> {
    const lancamentos = vistos.map(({ id, versao }) => ({ id, versao }));
    return this.http.post<{ aprovados: number }>(`${this.base}/aprovar`, { lancamentos });
  }

  recusar({ id, versao }: LancamentoVisto, motivo: string): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${this.base}/${id}/recusar`, { motivo, versao });
  }

  /** Itens para onde o lançamento pode ir: os da pessoa dona, nas OS que o gestor alcança. */
  itens(id: string): Observable<ItemDisponivel[]> {
    return this.http.get<ItemDisponivel[]>(`${this.base}/${id}/itens`);
  }

  /** Os outros horários da pessoa no dia, sem o do próprio lançamento. */
  dia(id: string, data: string): Observable<Bloco[]> {
    return this.http.get<Bloco[]>(`${this.base}/${id}/dia`, { params: { data } });
  }

  editar(id: string, e: EntradaEdicao): Observable<{ id: string }> {
    return this.http.put<{ id: string }>(`${this.base}/${id}`, e);
  }
}
