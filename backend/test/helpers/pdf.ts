import type { TDocumentDefinitions } from 'pdfmake/interfaces.js';

/** Todo o texto de um documento, na ordem em que aparece, com o rodapé da página 1 no fim. */
export function textoDoPdf({ content, footer }: TDocumentDefinitions): string {
  const rodape = typeof footer === 'function' ? footer(1, 1, {} as never) : '';
  return [...textos(content), ...textos(rodape)].join('\n');
}

function textos(no: unknown): string[] {
  if (typeof no === 'string') return no ? [no] : [];
  if (Array.isArray(no)) return no.flatMap(textos);
  if (!no || typeof no !== 'object') return [];
  const { text, stack, columns, table } = no as Record<string, unknown>;
  const corpo = (table as { body: unknown } | undefined)?.body;
  return [text, stack, columns, corpo].flatMap(textos);
}

/** Quantas páginas tem o arquivo pronto. */
export const paginasDe = (pdf: Buffer): number =>
  pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length ?? 0;
