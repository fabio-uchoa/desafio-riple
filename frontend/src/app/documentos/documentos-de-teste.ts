// Os documentos de uma OS em cada etapa, para os testes das telas.
import { Etapa, RespostaDada, SituacaoDosDocumentos } from './documentos.api';

const aprovado = (por: string, hora: string): RespostaDada => ({
  aprovado: true,
  por,
  em: '2026-12-23',
  hora,
  motivo: null,
});
export const rejeitado = (por: string, motivo: string): RespostaDada => ({
  aprovado: false,
  por,
  em: '2026-12-23',
  hora: '15:00',
  motivo,
});

const RELATORIO = { id: 'relatorio-1', em: '2026-12-23', resposta: null };
const RELATORIO_APROVADO = { ...RELATORIO, resposta: aprovado('Conta do Fornecedor', '11:00') };
const RST = {
  id: 'rst-1',
  arquivo: 'rst-dezembro.pdf',
  bytes: 122880,
  por: 'Conta do Fornecedor',
  em: '2026-12-23',
  hora: '11:30',
  resposta: null,
};
const RST_APROVADO = { ...RST, resposta: aprovado('Ana Souza', '14:10') };
const TERMO = { versao: 2, emitidoEm: '2026-12-23', assinadoPor: null, assinadoEm: null };

/** O que há em cada etapa quando nada foi rejeitado. */
export const NA_ETAPA: Record<Etapa, SituacaoDosDocumentos> = {
  horas_a_disponibilizar: {
    etapa: 'horas_a_disponibilizar',
    relatorio: null,
    rst: null,
    termo: null,
  },
  horas_a_validar: { etapa: 'horas_a_validar', relatorio: RELATORIO, rst: null, termo: null },
  rst_a_enviar: { etapa: 'rst_a_enviar', relatorio: RELATORIO_APROVADO, rst: null, termo: null },
  rst_a_validar: { etapa: 'rst_a_validar', relatorio: RELATORIO_APROVADO, rst: RST, termo: null },
  termo_a_emitir: {
    etapa: 'termo_a_emitir',
    relatorio: RELATORIO_APROVADO,
    rst: RST_APROVADO,
    termo: null,
  },
  termo_a_assinar: {
    etapa: 'termo_a_assinar',
    relatorio: RELATORIO_APROVADO,
    rst: RST_APROVADO,
    termo: TERMO,
  },
  concluido: {
    etapa: 'concluido',
    relatorio: RELATORIO_APROVADO,
    rst: RST_APROVADO,
    termo: { ...TERMO, assinadoPor: 'Ana Souza', assinadoEm: '2026-12-24' },
  },
};

/** O fornecedor rejeitou as horas: a vez voltou para o gestor. */
export const HORAS_REJEITADAS: SituacaoDosDocumentos = {
  ...NA_ETAPA.horas_a_disponibilizar,
  relatorio: { ...RELATORIO, resposta: rejeitado('Conta do Fornecedor', 'Faltam 8 horas.') },
};

/** O gestor rejeitou o RST: a vez voltou para o fornecedor. */
export const RST_REJEITADO: SituacaoDosDocumentos = {
  ...NA_ETAPA.rst_a_enviar,
  rst: { ...RST, resposta: rejeitado('Ana Souza', 'Sem a assinatura do responsável.') },
};
