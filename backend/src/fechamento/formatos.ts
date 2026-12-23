/** "2026-12-20" vira "20/12/2026". */
export const formatarData = (iso: string): string =>
  iso.split('-').reverse().join('/');

/** Minutos inteiros como "H:MM". */
export const formatarHoras = (minutos: number): string =>
  `${Math.floor(minutos / 60)}:${String(minutos % 60).padStart(2, '0')}`;

/** Texto decimal com duas casas: "9600.00" vira "R$ 9.600,00". */
export function formatarReais(valor: string): string {
  const [inteiro, centavos] = valor.split('.');
  return `R$ ${inteiro.replace(/\B(?=(\d{3})+$)/g, '.')},${centavos}`;
}
