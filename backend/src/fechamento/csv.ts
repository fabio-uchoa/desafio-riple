/** Um item de uma OS fechada; `perfil` e `valorUnitario` são nulos na OS que fechou sem horas. */
export interface LinhaExportada {
  numero: string;
  projeto: string;
  fornecedor: string;
  perfil: string | null;
  valorUnitario: string | null;
  minutos: number;
  valor: string;
  fechadoPor: string;
  /** AAAA-MM-DD, em São Paulo. */
  fechadoEm: string;
}

const CABECALHO = [
  'Período',
  'Início',
  'Fim',
  'OS',
  'Projeto',
  'Fornecedor',
  'Perfil',
  'Valor da hora (R$)',
  'Horas',
  'Minutos',
  'Valor (R$)',
  'Fechada por',
  'Fechada em',
];

const data = (iso: string): string => iso.split('-').reverse().join('/');
const decimal = (valor: string): string => valor.replace('.', ',');
const horas = (minutos: number): string =>
  `${Math.floor(minutos / 60)}:${String(minutos % 60).padStart(2, '0')}`;

/** Texto livre: o que a planilha leria como fórmula ganha um apóstrofo na frente. */
function texto(valor: string): string {
  const seguro = /^\s*[=+\-@]/.test(valor) ? `'${valor}` : valor;
  return /[;"\r\n]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro;
}

/**
 * O fechamento de um período para abrir no Excel em português: BOM, ponto e vírgula entre as
 * colunas e vírgula nos decimais.
 */
export function csvDoFechamento(
  periodo: { nome: string; inicio: string; fim: string },
  linhas: readonly LinhaExportada[],
): string {
  const corpo = linhas.map((l) => [
    periodo.nome,
    data(periodo.inicio),
    data(periodo.fim),
    // Sozinho, "2/2026" viraria a data fev/26 no Excel.
    `OS ${l.numero}`,
    texto(l.projeto),
    texto(l.fornecedor),
    texto(l.perfil ?? ''),
    decimal(l.valorUnitario ?? ''),
    horas(l.minutos),
    String(l.minutos),
    decimal(l.valor),
    texto(l.fechadoPor),
    data(l.fechadoEm),
  ]);
  return `\uFEFF${[CABECALHO, ...corpo].map((c) => `${c.join(';')}\r\n`).join('')}`;
}
