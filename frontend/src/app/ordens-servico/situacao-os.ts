import { DOCUMENT, DestroyRef, InjectionToken, Provider, inject, signal } from '@angular/core';
import { formatarHoras, paraMicro } from '../formatacao';
import { SituacaoOs } from './ordens-servico.api';

// ---------------------------------------------------------------------------------------------
// Relógio: a data de hoje, referência do prazo e da vigência.
// ---------------------------------------------------------------------------------------------

const FORMATO_SAO_PAULO = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Data de `data` em São Paulo, no formato da API, `YYYY-MM-DD`, qualquer que seja o fuso do navegador. */
export function dataLocalIso(data: Date): string {
  return FORMATO_SAO_PAULO.format(data);
}

export interface Relogio {
  /**
   * Data de hoje (`YYYY-MM-DD`), lida a cada uso. O relógio padrão é um signal: dentro de um
   * `computed` ou de um template, a tela se refaz sozinha quando o dia vira.
   */
  hoje(): string;
}

const DIA_MS = 24 * 60 * 60 * 1000;
/** São Paulo está em UTC-3 o ano todo (sem horário de verão desde 2019). */
const DESLOCAMENTO_SP_MS = 3 * 60 * 60 * 1000;

/** Milissegundos de `agora` até a próxima meia-noite de São Paulo, com uma folga de meio segundo. */
function ateAMeiaNoite(agora: Date): number {
  const emSp = agora.getTime() - DESLOCAMENTO_SP_MS;
  return DIA_MS - (((emSp % DIA_MS) + DIA_MS) % DIA_MS) + 500;
}

/**
 * Relógio do navegador: a data de São Paulo num signal que se atualiza à meia-noite. Também confere a
 * data quando a aba volta a ficar visível, porque o computador pode ter dormido e o temporizador
 * atrasado.
 */
function relogioDoNavegador(): Relogio {
  const documento = inject(DOCUMENT);
  const hoje = signal(dataLocalIso(new Date()));
  let espera: ReturnType<typeof setTimeout> | undefined;

  const conferir = (): void => {
    const agora = new Date();
    hoje.set(dataLocalIso(agora));
    clearTimeout(espera);
    espera = setTimeout(conferir, ateAMeiaNoite(agora));
  };
  const aoMudarVisibilidade = (): void => {
    if (documento.visibilityState === 'visible') conferir();
  };

  conferir();
  documento.addEventListener('visibilitychange', aoMudarVisibilidade);
  inject(DestroyRef).onDestroy(() => {
    clearTimeout(espera);
    documento.removeEventListener('visibilitychange', aoMudarVisibilidade);
  });
  return { hoje: hoje.asReadonly() };
}

/**
 * Relógio das telas de OS e do casco. Por padrão segue a data local do navegador e vira à
 * meia-noite; telas e testes podem fixar a data com `fixarHoje('2026-12-21')`.
 */
export const RELOGIO = new InjectionToken<Relogio>('RELOGIO', {
  providedIn: 'root',
  factory: relogioDoNavegador,
});

/** Provider que fixa a data de hoje (`YYYY-MM-DD`), para testes e demonstrações. */
export function fixarHoje(data: string): Provider {
  const relogio: Relogio = { hoje: signal(data).asReadonly() };
  return { provide: RELOGIO, useValue: relogio };
}

// ---------------------------------------------------------------------------------------------
// Percentual e largura de barra: uma só política para a lista e o detalhe.
// ---------------------------------------------------------------------------------------------

/** Parte inteira de `parte / total`, em %, sem ponto flutuante. Total ou parte até 0 dá 0. */
function porcentoTruncado(parte: bigint, total: bigint): number {
  if (total <= 0n || parte <= 0n) return 0;
  return Number((parte * 100n) / total);
}

/**
 * Percentual de `parte` em `total` (strings decimais da API, de horas ou de reais), truncado no
 * inteiro e calculado em micro-unidades inteiras. É a política de percentual das telas de OS:
 * 84,99% aparece como 84%, então "84%" nunca sai ao lado de um alerta crítico (85%), e a mesma
 * OS mostra o mesmo número na lista e no detalhe. Passa de 100 se a parte excede o total;
 * total 0 dá 0.
 */
export function percentualInteiro(parte: string, total: string): number {
  return porcentoTruncado(paraMicro(parte), paraMicro(total));
}

/**
 * Parte de `parte` em `total` (strings decimais), em % com fração, sem limite superior. Só para
 * desenhar barras: o número escrito vem de `percentualInteiro`. Total 0 dá 0.
 */
export function percentualConsumo(parte: string, total: string): number {
  const t = Number(total);
  if (!(t > 0)) return 0;
  return Math.max((Number(parte) / t) * 100, 0);
}

/** Largura de barra para o `style`, em %: limitada de 0 a 100, com até duas casas. Só desenha. */
export function largura(percentual: number): string {
  const p = Number.isFinite(percentual) ? Math.min(Math.max(percentual, 0), 100) : 0;
  return `${Number(p.toFixed(2))}%`;
}

/** Largura da barra de `parte` sobre `total` (strings decimais da API). Só desenha. */
export function larguraDaParte(parte: string, total: string): string {
  return largura(percentualConsumo(parte, total));
}

// ---------------------------------------------------------------------------------------------
// Situação e alerta de consumo (RN-22)
// ---------------------------------------------------------------------------------------------

export const ROTULOS_SITUACAO: Record<SituacaoOs, string> = {
  ativa: 'Ativa',
  suspensa: 'Suspensa',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
};

/** Ativa ou suspensa: a OS ainda pode ser editada e receber pessoas (DN-01). */
export function emAndamento(situacao: SituacaoOs): boolean {
  return situacao === 'ativa' || situacao === 'suspensa';
}

export type AlertaConsumo = 'atencao' | 'critico';

/** Parâmetro padrão do Riple (`percentual_alerta_os`): atenção a partir de 70% das horas. */
const LIMITE_ATENCAO = 70;
/** RN-22 (check-os-alerts do Riple): a criticidade começa em 85% do consumo das horas. */
const LIMITE_CRITICO = 85n;

/**
 * Alerta de consumo da OS (RN-22). Como no Riple (`check-os-alerts` filtra `status = 'ativo'`),
 * só a OS ativa alerta: suspensa, concluída e cancelada nunca. Atenção a partir de
 * `limiteAtencao`% das horas totais (inteiro; padrão 70) e crítico a partir de 85%.
 * Compara em micro-horas inteiras (BigInt), então os limites exatos valem: 2,55 de 3 h é 85%
 * (crítico) e 2,03 de 2,9 h é 70% (atenção), dois casos que o ponto flutuante erra.
 */
export function alertaDeConsumo(
  situacao: SituacaoOs,
  consumidas: string,
  totais: string,
  limiteAtencao = LIMITE_ATENCAO,
): AlertaConsumo | null {
  if (situacao !== 'ativa') return null;
  const total = paraMicro(totais);
  if (total <= 0n) return null;
  const consumoVezesCem = paraMicro(consumidas) * 100n;
  if (consumoVezesCem < total * BigInt(Math.trunc(limiteAtencao))) return null;
  return consumoVezesCem >= total * LIMITE_CRITICO ? 'critico' : 'atencao';
}

// ---------------------------------------------------------------------------------------------
// Prazo da vigência (informação neutra: o Riple não alerta por prazo)
// ---------------------------------------------------------------------------------------------

const MS_POR_DIA = 86_400_000;

/** Dia de uma data `YYYY-MM-DD` contado em UTC, para a conta de dias não depender de fuso. */
function diaUtc(data: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(data);
  if (!m) return Number.NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / MS_POR_DIA;
}

/** Dias corridos de `hoje` até `vigenciaFim` (datas `YYYY-MM-DD`); negativo se o fim já passou. */
export function diasParaOFim(vigenciaFim: string, hoje: string): number {
  return Math.round(diaUtc(vigenciaFim) - diaUtc(hoje));
}

export interface PrazoDecorrido {
  /** Dias já decorridos, contando hoje, entre 0 e `total`. */
  dias: number;
  /** Dias da vigência, contando o primeiro e o último. */
  total: number;
  /** `dias` sobre `total`, em % inteiro e truncado, a mesma política das horas. */
  percentual: number;
  /** Comprimento da barra do prazo, em % com até duas casas. Só desenha. */
  largura: string;
}

/**
 * Quanto da vigência já passou em `hoje` (datas `YYYY-MM-DD`). O dia de hoje conta como
 * decorrido: `dias = hoje - início + 1`, limitado de 0 ao total. Assim, dentro da vigência,
 * `total - dias` é igual a `diasParaOFim`: em 21/12, com fim em 31/12, são 10 dias para o fim
 * e 324 de 334 decorridos. No último dia, 334 de 334; antes do início, 0.
 */
export function prazoDecorrido(inicio: string, fim: string, hoje: string): PrazoDecorrido {
  const total = Math.max(Math.round(diaUtc(fim) - diaUtc(inicio)) + 1, 0);
  const contados = Math.round(diaUtc(hoje) - diaUtc(inicio)) + 1;
  const dias = Number.isFinite(contados) ? Math.min(Math.max(contados, 0), total) : 0;
  return {
    dias,
    total,
    percentual: porcentoTruncado(BigInt(dias), BigInt(total)),
    largura: largura(total > 0 ? (dias / total) * 100 : 0),
  };
}

// ---------------------------------------------------------------------------------------------
// Saldo exibido conforme a situação
// ---------------------------------------------------------------------------------------------

export interface ExibicaoSaldo {
  /** Texto do saldo; OS cancelada não tem saldo, as horas voltaram ao contrato. */
  saldo: string;
  /** Texto de apoio exibido sob o saldo, quando há. */
  apoio: string | null;
  /** Na OS cancelada, as horas que voltaram ao contrato (as horas totais); senão, null. */
  devolvidas: string | null;
  /** Frase do saldo para leitor de tela. */
  descricao: string;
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
  if (situacao === 'cancelada') {
    return {
      saldo: '—',
      apoio: 'Horas devolvidas ao contrato',
      devolvidas: total,
      descricao: `OS cancelada: ${total} devolvidas ao contrato`,
      saldoSecundario: true,
    };
  }
  return {
    saldo,
    apoio: null,
    devolvidas: null,
    descricao: `Saldo de ${saldo} de ${total}`,
    saldoSecundario: situacao === 'concluida',
  };
}
