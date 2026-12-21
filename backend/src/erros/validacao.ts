import {
  BadRequestException,
  ParseUUIDPipe,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { z } from 'zod';

// Mensagens do zod em português. Roda uma vez, ao carregar o módulo, que o AppModule importa:
// vale para a API e para o app dos testes e2e.
z.config(z.locales.ptBR());

export const ENTRADA_INVALIDA = 'ENTRADA_INVALIDA';

/** Máximo de problemas citados na mensagem; o resto vira "e mais N". */
const MAX_PROBLEMAS = 10;

type Segmento = PropertyKey | { key: PropertyKey };

export interface ProblemaDeValidacao {
  readonly message: string;
  readonly path?: ReadonlyArray<Segmento>;
}

export function entradaInvalida(mensagem: string): BadRequestException {
  return new BadRequestException({ codigo: ENTRADA_INVALIDA, mensagem });
}

/** Junta os problemas como "campo: mensagem; outro.campo: mensagem". */
export function mensagemDeValidacao(
  problemas: ReadonlyArray<ProblemaDeValidacao>,
): string {
  if (problemas.length === 0) return 'Entrada inválida.';
  const partes = problemas.slice(0, MAX_PROBLEMAS).map((p) => {
    const caminho = (p.path ?? [])
      .map((s) => String(typeof s === 'object' ? s.key : s))
      .join('.');
    return caminho ? `${caminho}: ${p.message}` : p.message;
  });
  const resto = problemas.length - MAX_PROBLEMAS;
  if (resto > 0) partes.push(`e mais ${resto} problema(s)`);
  return partes.join('; ');
}

/** Pipe global: entrada fora do schema responde 400 `{ codigo: 'ENTRADA_INVALIDA', mensagem }`. */
export function pipeDeValidacao(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (problemas) =>
      entradaInvalida(mensagemDeValidacao(problemas)),
  });
}

/** UUID na rota; malformado responde 400 citando o parâmetro. */
export function uuidNaRota(nome: string): ParseUUIDPipe {
  return new ParseUUIDPipe({
    exceptionFactory: () =>
      entradaInvalida(`${nome}: Formato do UUID inválido`),
  });
}
