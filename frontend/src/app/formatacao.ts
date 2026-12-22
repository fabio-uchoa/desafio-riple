// Formatação só para exibição, a partir das strings decimais da API, e a aritmética decimal
// de horas (em micro-horas inteiras) que as telas precisam para somar e comparar sem erro de
// ponto flutuante.

// ---------------------------------------------------------------------------------------------
// Horas em micro-horas: as strings decimais da API ("127.250000") viram inteiros (BigInt).
// ---------------------------------------------------------------------------------------------

/** "127.250000" em micro-horas (BigInt). Casas além da sexta são descartadas; texto inválido vale 0. */
export function paraMicro(decimal: string): bigint {
  const m = /^(-?)(\d*)(?:\.(\d*))?$/.exec(decimal.trim());
  if (!m || (m[2] === '' && !m[3])) return 0n;
  const [, sinal, inteiro, frac = ''] = m;
  const valor = BigInt((inteiro || '0') + (frac + '000000').slice(0, 6));
  return sinal === '-' ? -valor : valor;
}

/** Micro-horas de volta para a string decimal com seis casas, no formato da API. */
export function deMicro(micro: bigint): string {
  const negativo = micro < 0n;
  const texto = (negativo ? -micro : micro).toString().padStart(7, '0');
  return `${negativo ? '-' : ''}${texto.slice(0, -6)}.${texto.slice(-6)}`;
}

/** Soma exata de horas em string decimal ("120.000000" + "7.250000" = "127.250000"). */
export function somarHoras(valores: readonly string[]): string {
  return deMicro(valores.reduce((soma, valor) => soma + paraMicro(valor), 0n));
}

// ---------------------------------------------------------------------------------------------
// Exibição
// ---------------------------------------------------------------------------------------------

function arredondar2(decimal: string): string {
  const m = /^(-?)(\d+)(?:\.(\d*))?$/.exec(decimal.trim());
  if (!m) return decimal;
  const [, sinal, inteiro, frac = ''] = m;
  const casas = (frac + '00').slice(0, 2);
  let unidades = BigInt(inteiro + casas);
  if (frac.length > 2 && frac.charCodeAt(2) >= 53) unidades += 1n; // 5 ou mais: arredonda para cima
  const texto = unidades.toString().padStart(3, '0');
  const parteInteira = texto.slice(0, -2);
  const negativo = sinal === '-' && unidades !== 0n;
  return `${negativo ? '-' : ''}${parteInteira}.${texto.slice(-2)}`;
}

function comMilhar(decimal2: string): string {
  const [inteiro, frac] = decimal2.split('.');
  const sinal = inteiro.startsWith('-') ? '-' : '';
  const digitos = inteiro.replace('-', '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sinal}${digitos},${frac}`;
}

/**
 * Só o número das horas, sem a unidade ("747.250000" vira "747,25"), para o número grande,
 * que escreve a unidade à parte e menor.
 */
export function formatarHorasSemUnidade(horas: string): string {
  return comMilhar(arredondar2(horas));
}

export function formatarHoras(horas: string): string {
  return `${formatarHorasSemUnidade(horas)} h`;
}

export function formatarReais(valor: string): string {
  const texto = comMilhar(arredondar2(valor));
  return texto.startsWith('-') ? `-R$ ${texto.slice(1)}` : `R$ ${texto}`;
}

export function formatarData(data: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(data);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : data;
}
