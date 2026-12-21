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
