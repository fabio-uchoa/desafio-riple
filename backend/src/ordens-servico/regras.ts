export type SituacaoOs = 'ativa' | 'suspensa' | 'concluida' | 'cancelada';

/** Rótulo em português de cada situação, para mensagens. */
export const ROTULO_SITUACAO: Readonly<Record<SituacaoOs, string>> = {
  ativa: 'Ativa',
  suspensa: 'Suspensa',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
};

const NUMERO_OS = /^(0|[1-9][0-9]*)\/[0-9]{4}$/;
const PROCESSO_SEI = /^359\.\d{8}\/\d{4}-\d{2}$/;

const TRANSICOES: Record<SituacaoOs, SituacaoOs[]> = {
  ativa: ['suspensa', 'concluida', 'cancelada'],
  suspensa: ['ativa', 'cancelada'],
  concluida: [],
  cancelada: [],
};

/** RN-09 */
export function numeroOsValido(numero: string): boolean {
  return NUMERO_OS.test(numero);
}

/** RN-10 */
export function processoSeiValido(processo: string): boolean {
  return PROCESSO_SEI.test(processo);
}

/** RN-12: datas AAAA-MM-DD, comparáveis como texto. */
export function vigenciaDentroDoContrato(
  os: { inicio: string; fim: string },
  contrato: { inicio: string; fim: string },
): boolean {
  return os.inicio <= os.fim && os.inicio >= contrato.inicio && os.fim <= contrato.fim;
}

/** DN-01 */
export function transicaoPermitida(de: SituacaoOs, para: SituacaoOs): boolean {
  return TRANSICOES[de].includes(para);
}

/** DN-01 */
export function osEditavel(situacao: SituacaoOs): boolean {
  return situacao === 'ativa' || situacao === 'suspensa';
}

/** RN-20: soma em minutos inteiros para evitar erro de ponto flutuante. */
export function horasConsumidas(horasPorApontamento: number[]): number {
  const minutos = horasPorApontamento.reduce((soma, h) => soma + Math.round(h * 60), 0);
  return minutos / 60;
}
