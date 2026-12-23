import { dia, hora } from '../fechamento/instantes.js';

/**
 * Em que pé estão os documentos de uma OS fechada, na ordem do caminho: relatório de horas, RST e
 * termo de aceite (RN-48 a RN-50). Rejeitado, o documento volta uma etapa.
 */
export type Etapa =
  | 'horas_a_disponibilizar'
  | 'horas_a_validar'
  | 'rst_a_enviar'
  | 'rst_a_validar'
  | 'termo_a_emitir'
  | 'termo_a_assinar'
  | 'concluido';

/** Datas em São Paulo, AAAA-MM-DD; horas em HH:MM. */
export interface Resposta {
  aprovado: boolean;
  por: string;
  em: string;
  hora: string;
  /** Só na rejeição. */
  motivo: string | null;
}

export interface SituacaoDosDocumentos {
  etapa: Etapa;
  /** Nulo até o gestor disponibilizar. O `id` muda a cada envio e a cada resposta. */
  relatorio: { id: string; em: string; resposta: Resposta | null } | null;
  /** Nulo até o fornecedor enviar. O `id` também muda a cada envio e a cada resposta. */
  rst: {
    id: string;
    /** O nome que o arquivo tinha no computador do fornecedor. */
    arquivo: string;
    bytes: number;
    por: string;
    em: string;
    hora: string;
    resposta: Resposta | null;
  } | null;
  termo: {
    versao: number;
    emitidoEm: string;
    assinadoPor: string | null;
    assinadoEm: string | null;
  } | null;
}

const resposta = (doc: string, quem: string): string =>
  `CASE WHEN ${doc}.respondido_em IS NOT NULL THEN json_build_object(
          'aprovado', ${doc}.aprovado, 'por', ${quem}.nome,
          'em', ${dia(`${doc}.respondido_em`)}, 'hora', ${hora(`${doc}.respondido_em`)},
          'motivo', ${doc}.motivo) END`;

/**
 * A `SituacaoDosDocumentos` do fechamento `f`, em JSON. A etapa não é gravada: sai do que existe em
 * cada documento, do último para o primeiro, então nunca discorda deles.
 */
export const DOCUMENTOS = `(
  SELECT json_build_object(
           'etapa', CASE
             WHEN ta.assinado_em IS NOT NULL THEN 'concluido'
             WHEN ta.versao IS NOT NULL THEN 'termo_a_assinar'
             WHEN rst.aprovado THEN 'termo_a_emitir'
             WHEN rst.id IS NOT NULL AND rst.aprovado IS NULL THEN 'rst_a_validar'
             WHEN rh.aprovado THEN 'rst_a_enviar'
             WHEN rh.id IS NOT NULL AND rh.aprovado IS NULL THEN 'horas_a_validar'
             ELSE 'horas_a_disponibilizar'
           END,
           'relatorio', CASE WHEN rh.id IS NOT NULL THEN json_build_object(
             'id', rh.id, 'em', ${dia('rh.disponibilizado_em')},
             'resposta', ${resposta('rh', 'rh_quem')}) END,
           'rst', CASE WHEN rst.id IS NOT NULL THEN json_build_object(
             'id', rst.id, 'arquivo', rst.arquivo, 'bytes', octet_length(rst.conteudo),
             'por', rst_de.nome, 'em', ${dia('rst.enviado_em')}, 'hora', ${hora('rst.enviado_em')},
             'resposta', ${resposta('rst', 'rst_quem')}) END,
           'termo', CASE WHEN ta.versao IS NOT NULL THEN json_build_object(
             'versao', ta.versao, 'emitidoEm', ${dia('ta.emitido_em')},
             'assinadoPor', ta_quem.nome, 'assinadoEm', ${dia('ta.assinado_em')}) END)
    FROM (SELECT 1) uma_linha
    LEFT JOIN relatorios_horas rh ON rh.fechamento_id = f.id
    LEFT JOIN usuarios rh_quem ON rh_quem.id = rh.respondido_por
    LEFT JOIN relatorios_servicos rst ON rst.fechamento_id = f.id
    LEFT JOIN usuarios rst_de ON rst_de.id = rst.enviado_por
    LEFT JOIN pessoas rst_quem ON rst_quem.id = rst.respondido_por
    LEFT JOIN termos_aceite ta ON ta.fechamento_id = f.id
    LEFT JOIN pessoas ta_quem ON ta_quem.id = ta.assinado_por)`;

/** O termo só aparece para o fornecedor depois de assinado (RN-50). */
export const vistaPeloFornecedor = (
  s: SituacaoDosDocumentos,
): SituacaoDosDocumentos => ({
  ...s,
  termo: s.etapa === 'concluido' ? s.termo : null,
});
