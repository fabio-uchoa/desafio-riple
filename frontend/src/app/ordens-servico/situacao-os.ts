import { InjectionToken } from '@angular/core';
import { formatarHoras } from '../formatacao';
import { SituacaoOs } from './ordens-servico.api';

/** Data local de `data` no formato da API, `YYYY-MM-DD`. */
export function dataLocalIso(data: Date): string {
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${data.getFullYear()}-${mes}-${dia}`;
}

/**
 * Data de hoje (`YYYY-MM-DD`), referência para prazo e vigência. Por padrão é a data local do
 * navegador; telas e testes podem fixá-la com `{ provide: HOJE, useValue: '2026-12-21' }`.
 */
export const HOJE = new InjectionToken<string>('HOJE', {
  providedIn: 'root',
  factory: () => dataLocalIso(new Date()),
});

const MS_POR_DIA = 86_400_000;

/** Dia de uma data `YYYY-MM-DD` contado em UTC, para a conta de dias não depender de fuso. */
function diaUtc(data: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(data);
  if (!m) return Number.NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / MS_POR_DIA;
}

/** Parte das horas totais já consumida, em % (passa de 100 se o consumo excede). Total 0 dá 0. */
export function percentualConsumo(consumidas: string, totais: string): number {
  const total = Number(totais);
  if (!(total > 0)) return 0;
  return Math.max((Number(consumidas) / total) * 100, 0);
}

export type AlertaConsumo = 'atencao' | 'critico';

/** RN-22 (check-os-alerts do Riple): a criticidade começa em 85% do consumo das horas. */
const LIMITE_CRITICO = 85;

/**
 * Alerta de consumo da OS (RN-22): atenção a partir de `limiteAtencao`% das horas (padrão 70,
 * o parâmetro padrão do Riple) e crítico a partir de 85%. Compara por produto cruzado para que
 * os limites exatos (70% e 85%) não dependam de arredondamento de ponto flutuante.
 */
export function alertaDeConsumo(
  consumidas: string,
  totais: string,
  limiteAtencao = 70,
): AlertaConsumo | null {
  const total = Number(totais);
  const consumo = Number(consumidas);
  if (!(total > 0) || consumo * 100 < total * limiteAtencao) return null;
  return consumo * 100 >= total * LIMITE_CRITICO ? 'critico' : 'atencao';
}

/** Dias corridos de `hoje` até `vigenciaFim` (datas `YYYY-MM-DD`); negativo se o fim já passou. */
export function diasParaOFim(vigenciaFim: string, hoje: string): number {
  return Math.round(diaUtc(vigenciaFim) - diaUtc(hoje));
}

export interface PrazoDecorrido {
  /** Dias passados desde o início, entre 0 e `total`. */
  dias: number;
  /** Dias da vigência, contando o primeiro e o último. */
  total: number;
  /** `dias` sobre `total`, em % (0 a 100). */
  percentual: number;
}

/** Quanto da vigência já passou em `hoje` (datas `YYYY-MM-DD`). */
export function prazoDecorrido(inicio: string, fim: string, hoje: string): PrazoDecorrido {
  const total = Math.max(Math.round(diaUtc(fim) - diaUtc(inicio)) + 1, 0);
  const passados = Math.round(diaUtc(hoje) - diaUtc(inicio));
  const dias = Math.min(Math.max(passados, 0), total);
  return { dias, total, percentual: total > 0 ? (dias / total) * 100 : 0 };
}

export const ROTULOS_SITUACAO: Record<SituacaoOs, string> = {
  ativa: 'Ativa',
  suspensa: 'Suspensa',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
};

/** Largura do trecho de saldo da régua, em %. Só desenha: o dado exibido vem sempre do texto decimal. */
export function larguraDoSaldo(saldoHoras: string, horasTotais: string): string {
  const total = Number(horasTotais);
  const razao = total > 0 ? Math.min(Math.max(Number(saldoHoras) / total, 0), 1) : 0;
  return `${Number((razao * 100).toFixed(4))}%`;
}

export interface ExibicaoSaldo {
  /** Texto do saldo; OS cancelada não tem saldo, as horas voltaram ao contrato. */
  saldo: string;
  /** Texto de apoio exibido sob o saldo, quando há. */
  apoio: string | null;
  descricaoRegua: string;
  larguraSaldo: string;
  /** OS concluída ou cancelada não recebe mais trabalho: régua em tom neutro. */
  reguaInativa: boolean;
  /** OS concluída ou cancelada mostra o saldo (ou o traço) em tom secundário. */
  saldoSecundario: boolean;
}

export function exibicaoDoSaldo(
  situacao: SituacaoOs,
  saldoHoras: string,
  horasTotais: string,
): ExibicaoSaldo {
  const saldo = formatarHoras(saldoHoras);
  const total = formatarHoras(horasTotais);
  const larguraSaldo = larguraDoSaldo(saldoHoras, horasTotais);
  if (situacao === 'cancelada') {
    return {
      saldo: '—',
      apoio: 'Horas devolvidas ao contrato',
      descricaoRegua: 'OS cancelada: horas devolvidas ao contrato',
      larguraSaldo,
      reguaInativa: true,
      saldoSecundario: true,
    };
  }
  return {
    saldo,
    apoio: null,
    descricaoRegua: `Saldo de ${saldo} de ${total}`,
    larguraSaldo,
    reguaInativa: situacao === 'concluida',
    saldoSecundario: situacao === 'concluida',
  };
}
