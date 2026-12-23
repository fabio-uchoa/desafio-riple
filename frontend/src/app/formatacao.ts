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

/**
 * Horas sem a unidade e sem as casas quando são inteiras ("300.000000" vira "300" e "40.500000",
 * "40,50"), para a lista, onde o espaço é curto.
 */
export function formatarHorasCurtas(horas: string): string {
  return formatarHorasSemUnidade(horas).replace(/,00$/, '');
}

export function formatarReais(valor: string): string {
  const texto = comMilhar(arredondar2(valor));
  return texto.startsWith('-') ? `-R$ ${texto.slice(1)}` : `R$ ${texto}`;
}

export function formatarData(data: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(data);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : data;
}

const KB = 1024;
const MB = KB * 1024;

/** Tamanho de um arquivo: "120 KB" ou "1,5 MB". */
export function formatarTamanho(bytes: number): string {
  if (bytes < MB) return `${Math.max(1, Math.round(bytes / KB))} KB`;
  return `${(bytes / MB).toFixed(1).replace('.', ',')} MB`;
}

// ---------------------------------------------------------------------------------------------
// Minutos de lançamento: a API guarda o lançamento em minutos inteiros; a tela fala em H:MM.
// ---------------------------------------------------------------------------------------------

/** Minutos inteiros como "H:MM" (450 vira "7:30"; 6720 vira "112:00"). */
export function formatarMinutos(minutos: number): string {
  // O sinal sai do valor já truncado: -0,5 minuto vira "0:00", não "-0:00".
  const truncado = Math.trunc(minutos);
  const sinal = truncado < 0 ? '-' : '';
  const total = Math.abs(truncado);
  return `${sinal}${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * Lê as horas digitadas em minutos: "7:30" e "07:30" (minutos de 00 a 59) e horas inteiras
 * ("8" dá 480). Qualquer outra coisa ("8:60", "7h30", "7,5", vazio) dá null. A faixa permitida
 * fica com quem valida: "25:00" dá 1500.
 */
export function lerMinutos(texto: string): number | null {
  const limpo = texto.trim();
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(limpo);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  return /^\d{1,2}$/.test(limpo) ? Number(limpo) * 60 : null;
}
