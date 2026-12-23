import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import type { PessoaAgindo } from '../apontamentos/pessoa-agindo.js';
import { travarOs } from '../fechamento/fechamento.service.js';
import { ErroRegra } from '../ordens-servico/erro-regra.js';
import { DocumentosService, naoFechada } from './documentos.service.js';
import type {
  EntradaDisponibilizar,
  EntradaResposta,
  EntradaTermo,
} from './dto.js';
import { identificacaoDe } from './modelos.js';
import { simboloSemDesenho } from './pdf.js';
import { lerRst, type ArquivoRecebido } from './rst.js';
import {
  DOCUMENTOS,
  type Etapa,
  type SituacaoDosDocumentos,
} from './situacao.js';

/** Caracteres que o objeto e as entregas precisam ter, sem contar as pontas (RN-47). */
const TEXTO_MINIMO = 20;

const EM_QUE_PE: Record<Etapa, string> = {
  horas_a_disponibilizar: 'falta o gestor disponibilizar o relatório de horas',
  horas_a_validar: 'falta o fornecedor validar o relatório de horas',
  rst_a_enviar: 'falta o fornecedor enviar o RST',
  rst_a_validar: 'falta o gestor validar o RST',
  termo_a_emitir: 'falta o gestor emitir o termo de aceite',
  termo_a_assinar: 'falta o gestor assinar o termo de aceite',
  concluido: 'o termo de aceite já foi assinado',
};

/** Enviado de novo, o documento troca de `id` e perde a resposta anterior. */
const ENVIADO_DE_NOVO = `id = gen_random_uuid(),
  aprovado = NULL, motivo = NULL, respondido_por = NULL, respondido_em = NULL`;

/** Onde fica cada documento que o outro lado aprova ou rejeita. */
const TABELAS = { relatorio: 'relatorios_horas', rst: 'relatorios_servicos' };

/**
 * Os passos dos documentos de um fechamento: relatório de horas, RST, termo de aceite e assinatura.
 * Cada um só vale na etapa dele, para o documento que a pessoa viu, e passa a vez ao outro lado
 * (RN-48 a RN-50, DN-45).
 */
@Injectable()
export class PassosService {
  constructor(
    private readonly ds: DataSource,
    private readonly documentos: DocumentosService,
  ) {}

  /** O gestor passa o relatório de horas ao fornecedor, pela primeira vez ou depois de rejeitado. */
  async disponibilizarRelatorio(
    g: PessoaAgindo,
    fechamentoId: string,
    visto: EntradaDisponibilizar,
  ): Promise<void> {
    await this.passo(
      fechamentoId,
      ['horas_a_disponibilizar'],
      async (m, numero, { relatorio }) => {
        exigirFechamentoVisto(fechamentoId, visto.fechamentoId, numero);
        exigirDocumentoVisto(relatorio, visto.relatorioId, numero);
        const dados = await this.documentos.dados(fechamentoId, m);
        await m.query(
          `INSERT INTO relatorios_horas (fechamento_id, disponibilizado_por, identificacao)
           VALUES ($1, $2, $3)
           ON CONFLICT (fechamento_id) DO UPDATE
              SET disponibilizado_por = EXCLUDED.disponibilizado_por,
                  identificacao = EXCLUDED.identificacao,
                  disponibilizado_em = clock_timestamp(), ${ENVIADO_DE_NOVO}`,
          [fechamentoId, g.id, identificacaoDe(dados)],
        );
      },
    );
  }

  /** O fornecedor aprova o relatório de horas, ou rejeita com motivo. Não há como desfazer. */
  responderRelatorio(
    usuario: Usuario,
    fechamentoId: string,
    resposta: EntradaResposta,
  ): Promise<void> {
    return this.responder(
      'relatorio',
      'horas_a_validar',
      usuario.id,
      fechamentoId,
      resposta,
    );
  }

  /** O fornecedor envia o RST, e pode trocar o arquivo até o gestor aprovar (RN-49). */
  async enviarRst(
    usuario: Usuario,
    fechamentoId: string,
    visto: string | null,
    recebido: ArquivoRecebido | undefined,
  ): Promise<void> {
    const { arquivo, conteudo } = lerRst(recebido);
    await this.passo(
      fechamentoId,
      ['rst_a_enviar', 'rst_a_validar'],
      (m, numero, { rst }) => {
        exigirDocumentoVisto(rst, visto, numero);
        return m.query(
          `INSERT INTO relatorios_servicos (fechamento_id, arquivo, conteudo, enviado_por)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (fechamento_id) DO UPDATE
              SET arquivo = EXCLUDED.arquivo, conteudo = EXCLUDED.conteudo,
                  enviado_por = EXCLUDED.enviado_por,
                  enviado_em = clock_timestamp(), ${ENVIADO_DE_NOVO}`,
          [fechamentoId, arquivo, conteudo, usuario.id],
        );
      },
    );
  }

  /** O gestor aprova o RST, ou rejeita com motivo e espera outro. */
  responderRst(
    g: PessoaAgindo,
    fechamentoId: string,
    resposta: EntradaResposta,
  ): Promise<void> {
    return this.responder('rst', 'rst_a_validar', g.id, fechamentoId, resposta);
  }

  /**
   * Emite o termo do fechamento ou corrige o que já existe (RN-47), com os dados que a OS tem
   * agora. A versão conta por OS e período: fechada de novo, a OS não repete o número de um termo
   * antigo (DN-43).
   */
  emitirTermo(
    g: PessoaAgindo,
    fechamentoId: string,
    entrada: EntradaTermo,
  ): Promise<{ versao: number }> {
    return this.passo(
      fechamentoId,
      ['termo_a_emitir', 'termo_a_assinar'],
      async (m, numero, { termo }) => {
        exigirFechamentoVisto(fechamentoId, entrada.fechamentoId, numero);
        exigirVersaoVista(termo?.versao ?? 0, entrada.versao, numero);
        const objeto = exigirTexto(entrada.objeto, 'O objeto dos serviços');
        const entregas = exigirTexto(entrada.entregas, 'O texto das entregas');
        exigirDesenho(entrada.local, 'O local');
        const dados = await this.documentos.dados(fechamentoId, m);
        const [{ versao }]: { versao: number }[] = await m.query(
          `INSERT INTO termos_aceite
             (versao, fechamento_id, tipo, data_emissao, data_entrega, objeto, entregas,
              indice_atraso, local, emitido_por, identificacao)
           VALUES ((SELECT COALESCE(max(t.versao), 0) + 1
                      FROM termos_aceite t
                      JOIN fechamentos f ON f.id = t.fechamento_id
                      JOIN fechamentos este ON este.id = $1
                     WHERE f.os_id = este.os_id AND f.periodo_id = este.periodo_id),
                   $1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT (fechamento_id) DO UPDATE
              SET versao = EXCLUDED.versao, tipo = EXCLUDED.tipo,
                  data_emissao = EXCLUDED.data_emissao, data_entrega = EXCLUDED.data_entrega,
                  objeto = EXCLUDED.objeto, entregas = EXCLUDED.entregas,
                  indice_atraso = EXCLUDED.indice_atraso, local = EXCLUDED.local,
                  emitido_por = EXCLUDED.emitido_por, identificacao = EXCLUDED.identificacao,
                  emitido_em = clock_timestamp()
           RETURNING versao`,
          [
            fechamentoId,
            entrada.tipo,
            entrada.dataEmissao,
            entrada.dataEntrega,
            objeto,
            entregas,
            entrada.indiceAtraso,
            entrada.local,
            g.id,
            identificacaoDe(dados),
          ],
        );
        return { versao };
      },
    );
  }

  /** No lugar da assinatura no SEI (DN-44). Assinado, o termo não muda mais e o fornecedor o vê. */
  async assinarTermo(
    g: PessoaAgindo,
    fechamentoId: string,
    versao: number,
  ): Promise<void> {
    await this.passo(
      fechamentoId,
      ['termo_a_assinar'],
      (m, numero, { termo }) => {
        exigirVersaoVista(termo!.versao, versao, numero);
        return m.query(
          `UPDATE termos_aceite SET assinado_por = $2, assinado_em = clock_timestamp()
            WHERE fechamento_id = $1`,
          [fechamentoId, g.id],
        );
      },
    );
  }

  /**
   * Respondido, o documento também troca de `id`: quem estava com ele aberto, para trocar o arquivo
   * ou disponibilizar de novo, precisa antes ler a resposta.
   */
  private async responder(
    documento: keyof typeof TABELAS,
    etapa: Etapa,
    quem: string,
    fechamentoId: string,
    { id, aprovado, motivo }: EntradaResposta,
  ): Promise<void> {
    const limpo = motivo.trim();
    if (!aprovado && !limpo) {
      throw new ErroRegra(
        'DO_MOTIVO_OBRIGATORIO',
        'Informe o motivo da rejeição.',
      );
    }
    await this.passo(fechamentoId, [etapa], (m, numero, documentos) => {
      exigirDocumentoVisto(documentos[documento], id, numero);
      return m.query(
        `UPDATE ${TABELAS[documento]}
            SET id = gen_random_uuid(), aprovado = $2, motivo = $3,
                respondido_por = $4, respondido_em = clock_timestamp()
          WHERE fechamento_id = $1`,
        [fechamentoId, aprovado, aprovado ? null : limpo, quem],
      );
    });
  }

  /**
   * Segura a OS, como fechar e reabrir, e só age se o fechamento ainda vale e a etapa é uma das
   * esperadas. Quem vem de uma tela velha recebe em que pé a OS está, e nada é gravado.
   */
  private passo<T>(
    fechamentoId: string,
    etapas: readonly Etapa[],
    agir: (
      m: EntityManager,
      numero: string,
      documentos: SituacaoDosDocumentos,
    ) => Promise<T>,
  ): Promise<T> {
    return this.ds.transaction(async (m) => {
      const [{ osId }]: { osId: string }[] = await m.query(
        'SELECT os_id AS "osId" FROM fechamentos WHERE id = $1',
        [fechamentoId],
      );
      await travarOs(m, osId);
      const [{ numero, reaberto, documentos }]: {
        numero: string;
        reaberto: boolean;
        documentos: SituacaoDosDocumentos;
      }[] = await m.query(
        `SELECT o.numero, f.reaberto_em IS NOT NULL AS reaberto, ${DOCUMENTOS} AS documentos
           FROM fechamentos f JOIN ordens_servico o ON o.id = f.os_id
          WHERE f.id = $1`,
        [fechamentoId],
      );
      if (reaberto) throw naoFechada(numero);
      if (!etapas.includes(documentos.etapa)) {
        throw new ErroRegra(
          'DO_FORA_DA_ETAPA',
          `Nada foi salvo. Na OS ${numero}, ${EM_QUE_PE[documentos.etapa]}.`,
        );
      }
      return agir(m, numero, documentos);
    });
  }
}

function exigirFechamentoVisto(
  atual: string,
  visto: string,
  numero: string,
): void {
  if (atual !== visto) {
    throw new ErroRegra(
      'FE_ALTERADO_AGORA',
      `Nada foi salvo. A OS ${numero} foi fechada de novo depois que você abriu a tela: confira os valores novos.`,
    );
  }
}

/** Nulo dos dois lados quando o documento ainda não existia. */
function exigirDocumentoVisto(
  atual: { id: string } | null,
  visto: string | null,
  numero: string,
): void {
  if ((atual?.id ?? null) !== visto) {
    throw new ErroRegra(
      'DO_ALTERADO_AGORA',
      `Nada foi salvo. O documento da OS ${numero} mudou depois que você abriu a tela: confira o atual.`,
    );
  }
}

function exigirVersaoVista(atual: number, vista: number, numero: string): void {
  if (atual !== vista) {
    throw new ErroRegra(
      'TA_ALTERADO_AGORA',
      `Nada foi salvo. O termo da OS ${numero} mudou depois que você abriu a tela: confira a versão atual.`,
    );
  }
}

function exigirTexto(texto: string, campo: string): string {
  const limpo = texto.trim();
  if (Array.from(limpo).length < TEXTO_MINIMO) {
    throw new ErroRegra(
      'TA_TEXTO_CURTO',
      `${campo} precisa ter pelo menos ${TEXTO_MINIMO} caracteres.`,
    );
  }
  exigirDesenho(limpo, campo);
  return limpo;
}

function exigirDesenho(texto: string, campo: string): void {
  const simbolo = simboloSemDesenho(texto);
  if (simbolo) {
    throw new ErroRegra(
      'TA_SIMBOLO',
      `${campo} tem o símbolo “${simbolo}”, que o PDF não mostra. Troque por outro.`,
    );
  }
}
