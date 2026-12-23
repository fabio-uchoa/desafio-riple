import { createRequire } from 'node:module';
import { Injectable } from '@nestjs/common';
import { openSync, type Font } from 'fontkit';
import pdfmake from 'pdfmake';
import type { TDocumentDefinitions } from 'pdfmake/interfaces.js';

const { resolve } = createRequire(import.meta.url);
const fonte = (corte: string): string =>
  resolve(`pdfmake/fonts/Roboto/Roboto-${corte}.ttf`);

// A fonte vai dentro do arquivo: ele abre igual em qualquer computador.
const ROBOTO = {
  normal: fonte('Regular'),
  bold: fonte('Medium'),
  italics: fonte('Italic'),
  bolditalics: fonte('MediumItalic'),
};
const FONTES = new Set(Object.values(ROBOTO));

pdfmake.setFonts({ Roboto: ROBOTO });
// Só as fontes entram: nem endereço da internet, nem outro arquivo do servidor.
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((caminho) => FONTES.has(caminho));

const letra = openSync(ROBOTO.normal) as Font;

/** O primeiro símbolo do texto que a letra não tem: no PDF, ele sairia como um quadrado. */
export const simboloSemDesenho = (texto: string): string | undefined =>
  Array.from(texto).find(
    (c) => c !== '\n' && !letra.hasGlyphForCodePoint(c.codePointAt(0)!),
  );

@Injectable()
export class GeradorDePdf {
  gerar(documento: TDocumentDefinitions): Promise<Buffer> {
    return pdfmake.createPdf(documento).getBuffer();
  }
}
