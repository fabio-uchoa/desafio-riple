// Formatação só para exibição, a partir das strings decimais da API.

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

export function formatarHoras(horas: string): string {
  return `${comMilhar(arredondar2(horas))} h`;
}

export function formatarReais(valor: string): string {
  const texto = comMilhar(arredondar2(valor));
  return texto.startsWith('-') ? `-R$ ${texto.slice(1)}` : `R$ ${texto}`;
}

export function formatarData(data: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(data);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : data;
}
