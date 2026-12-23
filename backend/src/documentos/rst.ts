import { ErroRegra } from '../ordens-servico/erro-regra.js';

/** O arquivo como o Nest o entrega. */
export interface ArquivoRecebido {
  originalname: string;
  buffer: Buffer;
}

/** 10 MB, como no Riple. */
export const TAMANHO_DO_RST = 10 * 1024 * 1024;

const NOME_MAXIMO = 200;

/**
 * Quem diz se é PDF é o conteúdo: o tipo e o nome vêm do navegador. A marca do formato pode não ser
 * o primeiro byte, e os leitores a procuram no começo do arquivo.
 */
export function lerRst(recebido: ArquivoRecebido | undefined): {
  arquivo: string;
  conteudo: Buffer;
} {
  if (!recebido?.buffer.subarray(0, 1024).includes('%PDF-')) {
    throw new ErroRegra('RST_NAO_E_PDF', 'O RST precisa ser um arquivo PDF.');
  }
  const nome = recebido.originalname
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .trim();
  return {
    // Do nome comprido fica o fim, que tem a extensão.
    arquivo: Array.from(nome).slice(-NOME_MAXIMO).join('') || 'rst.pdf',
    conteudo: recebido.buffer,
  };
}
