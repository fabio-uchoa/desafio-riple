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

export interface FornecedorDaOs {
  id: string;
  razaoSocial: string;
}

export interface Soma {
  minutos: number;
  /** Texto decimal com duas casas. */
  valor: string;
}

/** O que já fechou no período e, à parte, o que ainda pode mudar. */
export interface Consolidado extends Soma {
  ordens: number;
  fechadas: number;
  emAberto: Soma & { pendentes: number };
}

export interface ConsolidadoDoPeriodo {
  fornecedores: (Consolidado & { fornecedor: FornecedorDaOs })[];
  total: Consolidado;
}

interface OsParaConsolidar extends Soma {
  fornecedor: FornecedorDaOs;
  pendentes: number;
  fechamento: object | null;
}

/** Soma em centavos inteiros: valor em reais não passa por ponto flutuante. */
function somar(ordens: readonly OsParaConsolidar[]): Soma {
  const centavos = ordens
    .reduce((soma, o) => soma + BigInt(o.valor.replace('.', '')), 0n)
    .toString()
    .padStart(3, '0');
  return {
    minutos: ordens.reduce((soma, o) => soma + o.minutos, 0),
    valor: `${centavos.slice(0, -2)}.${centavos.slice(-2)}`,
  };
}

function resumir(ordens: readonly OsParaConsolidar[]): Consolidado {
  const fechadas = ordens.filter((o) => o.fechamento);
  const abertas = ordens.filter((o) => !o.fechamento);
  return {
    ordens: ordens.length,
    fechadas: fechadas.length,
    ...somar(fechadas),
    emAberto: {
      ...somar(abertas),
      pendentes: abertas.reduce((soma, o) => soma + o.pendentes, 0),
    },
  };
}

/** DN-38: por fornecedor, só a OS fechada conta como hora e valor do período. */
export function consolidar(
  ordens: readonly OsParaConsolidar[],
): ConsolidadoDoPeriodo {
  const porFornecedor = new Map<string, OsParaConsolidar[]>();
  for (const o of ordens) {
    const dele = porFornecedor.get(o.fornecedor.id);
    if (dele) dele.push(o);
    else porFornecedor.set(o.fornecedor.id, [o]);
  }
  return {
    fornecedores: [...porFornecedor.values()]
      .map((dele) => ({ fornecedor: dele[0].fornecedor, ...resumir(dele) }))
      .sort((a, b) =>
        a.fornecedor.razaoSocial.localeCompare(
          b.fornecedor.razaoSocial,
          'pt-BR',
        ),
      ),
    total: resumir(ordens),
  };
}
