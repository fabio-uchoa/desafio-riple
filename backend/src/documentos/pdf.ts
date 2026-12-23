import { createRequire } from 'node:module';
import { Injectable } from '@nestjs/common';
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

@Injectable()
export class GeradorDePdf {
  gerar(documento: TDocumentDefinitions): Promise<Buffer> {
    return pdfmake.createPdf(documento).getBuffer();
  }
}
