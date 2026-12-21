import { formatarHoras } from '../formatacao';
import { SituacaoOs } from './ordens-servico.api';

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
