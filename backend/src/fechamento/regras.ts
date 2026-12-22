const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/** RN-42: o período leva o nome do mês em que termina. `fim` em AAAA-MM-DD. */
export function nomeDoPeriodo(fim: string): string {
  const [ano, mes] = fim.split('-');
  return `${MESES[Number(mes) - 1]} de ${ano}`;
}
