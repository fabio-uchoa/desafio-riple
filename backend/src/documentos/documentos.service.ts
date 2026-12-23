import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import type { Usuario } from '../acesso/usuarios.repositorio.js';
import type { PessoaAgindo } from '../apontamentos/pessoa-agindo.js';
import {
  FechamentoService,
  dia,
  travarOs,
  type Alvo,
} from '../fechamento/fechamento.service.js';
import { FornecedorService } from '../fechamento/fornecedor.service.js';
import { formatarData } from '../fechamento/formatos.js';
import { nomeDoPeriodo } from '../fechamento/regras.js';
import { ErroRegra } from '../ordens-servico/erro-regra.js';
import type { EntradaTermo } from './dto.js';
import {
  relatorioDeHoras,
  termoDeAceite,
  type CamposDoTermo,
  type DadosDoPeriodo,
  type Identificacao,
  type Termo,
} from './modelos.js';
import { GeradorDePdf, simboloSemDesenho } from './pdf.js';

export interface DocumentosDaOs extends DadosDoPeriodo {
  termo: Termo | null;
  /** Com o que o formulário começa quando ainda não há termo. */
  sugestao: CamposDoTermo;
}

export interface Arquivo {
  nome: string;
  pdf: Buffer;
}

interface TermoGravado {
  termo: Termo;
  /** A OS como estava na emissão: ela ainda pode ser editada depois. */
  identificacao: Identificacao;
}

/** Caracteres que o objeto e as entregas precisam ter, sem contar as pontas (RN-47). */
const TEXTO_MINIMO = 20;

const hora = (coluna: string): string =>
  `to_char(${coluna} AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI')`;

/**
 * Relatório de horas e termo de aceite de uma OS num período fechado. Os números são sempre os da
 * fotografia do fechamento. O PDF não é guardado: é montado a cada download.
 */
@Injectable()
export class DocumentosService {
  constructor(
    private readonly ds: DataSource,
    private readonly fechamento: FechamentoService,
    private readonly fornecedor: FornecedorService,
    private readonly gerador: GeradorDePdf,
  ) {}

  // ---- quem alcança o fechamento ----

  async fechamentoDoGestor(
    g: PessoaAgindo,
    periodoId: string,
    osId: string,
  ): Promise<string> {
    const alvo = await this.fechamento.alvo(
      this.ds.manager,
      g,
      periodoId,
      osId,
    );
    return exigirFechada(alvo);
  }

  async fechamentoDoFornecedor(
    fornecedorId: string,
    periodoId: string,
    osId: string,
  ): Promise<string> {
    const o = await this.fornecedor.ordem(fornecedorId, periodoId, osId);
    if (!o.fechamento) throw naoFechada(o.os.numero);
    return o.fechamento.id;
  }

  // ---- o que a tela mostra e os arquivos ----

  async daOs(fechamentoId: string): Promise<DocumentosDaOs> {
    const dados = await this.dados(fechamentoId);
    const [itens, gravado] = await Promise.all([
      this.itens(dados),
      this.termo(fechamentoId),
    ]);
    const perfis = [...new Set(itens.map((i) => i.perfil))].join(', ');
    return {
      ...dados,
      termo: gravado?.termo ?? null,
      sugestao: {
        tipo: 'total',
        dataEmissao: hoje(),
        dataEntrega: dados.periodo.fim,
        objeto: `Serviços técnicos do projeto ${dados.projeto}, prestados por ${dados.fornecedor}.`,
        // Sem horas no texto: elas saem do fechamento, e aqui poderiam ficar diferentes.
        entregas: perfis
          ? `Horas de ${perfis} no projeto ${dados.projeto}, conforme o relatório de horas do período.`
          : '',
        indiceAtraso: null,
        local: 'São Paulo',
      },
    };
  }

  async relatorio(fechamentoId: string): Promise<Arquivo> {
    const dados = await this.dados(fechamentoId);
    const itens = await this.itens(dados);
    return {
      nome: nomeDoArquivo('relatorio-de-horas', dados),
      pdf: await this.gerador.gerar(relatorioDeHoras(dados, itens, agora())),
    };
  }

  async termoEmPdf(fechamentoId: string): Promise<Arquivo> {
    const [atuais, gravado] = await Promise.all([
      this.dados(fechamentoId),
      this.termo(fechamentoId),
    ]);
    if (!gravado) throw naoEmitido(atuais.os.numero);
    const dados = { ...atuais, ...gravado.identificacao };
    return {
      nome: nomeDoArquivo('termo-de-aceite', dados),
      pdf: await this.gerador.gerar(
        termoDeAceite(dados, gravado.termo, agora()),
      ),
    };
  }

  // ---- emitir e corrigir ----

  /**
   * Emite o termo do fechamento em vigor ou corrige o que já existe (RN-47), com os dados que a
   * OS tem agora. Depois que o fornecedor confirma o recebimento, o termo não muda mais (DN-43). A
   * versão conta por OS e período: fechada de novo, a OS não repete o número de um termo antigo.
   */
  emitir(
    g: PessoaAgindo,
    periodoId: string,
    osId: string,
    entrada: EntradaTermo,
  ): Promise<{ versao: number }> {
    return this.ds.transaction(async (m) => {
      await travarOs(m, osId);
      const alvo = await this.fechamento.alvo(m, g, periodoId, osId);
      const fechamentoId = exigirFechada(alvo);
      if (fechamentoId !== entrada.fechamentoId) {
        throw new ErroRegra(
          'FE_ALTERADO_AGORA',
          `A OS ${alvo.numero} foi fechada de novo depois que você abriu a tela. O termo não foi salvo: confira os valores novos.`,
        );
      }
      const [atual]: { versao: number; recebido: boolean }[] = await m.query(
        `SELECT versao, recebido_em IS NOT NULL AS recebido
           FROM termos_aceite WHERE fechamento_id = $1 FOR UPDATE`,
        [fechamentoId],
      );
      if (atual?.recebido) {
        throw new ErroRegra(
          'TA_RECEBIDO',
          `O fornecedor já confirmou o recebimento do termo da OS ${alvo.numero}. Para corrigir, ele precisa desfazer a confirmação.`,
        );
      }
      if ((atual?.versao ?? 0) !== entrada.versao) {
        throw new ErroRegra(
          'TA_ALTERADO_AGORA',
          `O termo da OS ${alvo.numero} mudou depois que você abriu a tela. Nada foi salvo: confira a versão atual.`,
        );
      }
      const objeto = exigirTexto(entrada.objeto, 'O objeto dos serviços');
      const entregas = exigirTexto(entrada.entregas, 'O texto das entregas');
      exigirDesenho(entrada.local, 'O local');
      const d = await this.dados(fechamentoId, m);
      const identificacao: Identificacao = {
        os: d.os,
        projeto: d.projeto,
        cliente: d.cliente,
        contrato: d.contrato,
        fornecedor: d.fornecedor,
        unidade: d.unidade,
        processoSei: d.processoSei,
      };
      const [{ versao }]: { versao: number }[] = await m.query(
        `INSERT INTO termos_aceite
           (versao, fechamento_id, tipo, data_emissao, data_entrega, objeto, entregas,
            indice_atraso, local, emitido_por, identificacao)
         VALUES ((SELECT COALESCE(max(t.versao), 0) + 1
                    FROM termos_aceite t JOIN fechamentos f ON f.id = t.fechamento_id
                   WHERE f.os_id = $11 AND f.periodo_id = $12),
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
          identificacao,
          osId,
          periodoId,
        ],
      );
      return { versao };
    });
  }

  // ---- recebimento pelo fornecedor ----
  // Os dois só gravam no termo em vigor: a OS pode ser reaberta com o pedido já a caminho.

  /** RN-48: confirma a versão que o fornecedor viu. Confirmar de novo não troca quem confirmou. */
  async receber(
    usuario: Usuario,
    fechamentoId: string,
    versao: number,
  ): Promise<void> {
    const [, confirmados]: [unknown, number] = await this.ds.query(
      `UPDATE termos_aceite t
          SET recebido_por = COALESCE(t.recebido_por, $3),
              recebido_em = COALESCE(t.recebido_em, clock_timestamp())
         FROM fechamentos f
        WHERE f.id = t.fechamento_id AND f.reaberto_em IS NULL
          AND f.id = $1 AND t.versao = $2`,
      [fechamentoId, versao, usuario.id],
    );
    if (confirmados > 0) return;
    const { os } = await this.dados(fechamentoId);
    const gravado = await this.termo(fechamentoId);
    if (!gravado) throw naoEmitido(os.numero);
    if (gravado.termo.versao === versao) throw naoFechada(os.numero);
    throw new ErroRegra(
      'TA_ALTERADO_AGORA',
      `O gestor emitiu outra versão do termo da OS ${os.numero} depois que você abriu a tela. O recebimento não foi confirmado: baixe a versão nova.`,
    );
  }

  async desfazerRecebimento(fechamentoId: string): Promise<void> {
    await this.ds.query(
      `UPDATE termos_aceite t SET recebido_por = NULL, recebido_em = NULL
         FROM fechamentos f
        WHERE f.id = t.fechamento_id AND f.reaberto_em IS NULL AND f.id = $1`,
      [fechamentoId],
    );
  }

  // ---- leitura ----

  private async dados(
    fechamentoId: string,
    m: EntityManager = this.ds.manager,
  ): Promise<DadosDoPeriodo> {
    const [linha]: DadosDoPeriodo[] = await m.query(
      `SELECT json_build_object('id', o.id, 'numero', o.numero) AS os,
              json_build_object('id', p.id,
                'inicio', to_char(p.inicio, 'YYYY-MM-DD'),
                'fim', to_char(p.fim, 'YYYY-MM-DD')) AS periodo,
              pr.codigo || ' ' || pr.nome AS projeto, cl.nome AS cliente,
              c.numero AS contrato, fo.razao_social AS fornecedor, u.nome AS unidade,
              o.processo_sei AS "processoSei",
              json_build_object('id', f.id, 'minutos', f.minutos, 'valor', f.valor::text,
                'por', quem.nome, 'em', ${dia('f.fechado_em')},
                'hora', ${hora('f.fechado_em')}) AS fechamento
         FROM fechamentos f
         JOIN periodos p ON p.id = f.periodo_id
         JOIN ordens_servico o ON o.id = f.os_id
         JOIN projetos pr ON pr.id = o.projeto_id
         JOIN esps e ON e.id = o.esp_id
         JOIN clientes cl ON cl.id = e.cliente_id
         JOIN contratos c ON c.id = o.contrato_id
         JOIN fornecedores fo ON fo.id = c.fornecedor_id
         JOIN unidades u ON u.id = o.unidade_id
         JOIN pessoas quem ON quem.id = f.fechado_por
        WHERE f.id = $1`,
      [fechamentoId],
    );
    const { id, inicio, fim } = linha.periodo;
    return {
      ...linha,
      periodo: { id, nome: nomeDoPeriodo(fim), inicio, fim },
    };
  }

  private itens({ periodo, os, fechamento }: DadosDoPeriodo) {
    return this.fechamento.itens(periodo.id, os.id, fechamento.id);
  }

  private async termo(fechamentoId: string): Promise<TermoGravado | null> {
    const linhas: (Termo & Pick<TermoGravado, 'identificacao'>)[] =
      await this.ds.query(
        `SELECT t.identificacao, t.versao, t.tipo,
                to_char(t.data_emissao, 'YYYY-MM-DD') AS "dataEmissao",
                to_char(t.data_entrega, 'YYYY-MM-DD') AS "dataEntrega",
                t.objeto, t.entregas, t.indice_atraso::text AS "indiceAtraso", t.local,
                quem.nome AS "emitidoPor", ${dia('t.emitido_em')} AS "emitidoEm",
                r.nome AS "recebidoPor", ${dia('t.recebido_em')} AS "recebidoEm",
                ${hora('t.recebido_em')} AS "recebidoHora"
           FROM termos_aceite t
           JOIN pessoas quem ON quem.id = t.emitido_por
           LEFT JOIN usuarios r ON r.id = t.recebido_por
          WHERE t.fechamento_id = $1`,
        [fechamentoId],
      );
    if (linhas.length === 0) return null;
    const { identificacao, ...termo } = linhas[0];
    return { termo, identificacao };
  }
}

/** O fechamento em vigor da OS, ou o 422 de quem ainda não fechou. */
function exigirFechada({ numero, fim, fechamentoId }: Alvo): string {
  if (!fechamentoId) {
    throw new ErroRegra(
      'FE_NAO_FECHADO',
      `A OS ${numero} não está fechada no período de ${nomeDoPeriodo(fim)}.`,
    );
  }
  return fechamentoId;
}

const naoFechada = (numero: string): ErroRegra =>
  new ErroRegra(
    'FE_NAO_FECHADO',
    `A OS ${numero} não está fechada neste período.`,
  );

const naoEmitido = (numero: string): ErroRegra =>
  new ErroRegra(
    'TA_NAO_EMITIDO',
    `O termo de aceite da OS ${numero} ainda não foi emitido.`,
  );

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

/** "relatorio-de-horas-2026-12-os-2-2026.pdf". */
const nomeDoArquivo = (
  documento: string,
  { os, periodo }: DadosDoPeriodo,
): string =>
  `${documento}-${periodo.fim.slice(0, 7)}-os-${os.numero.replace('/', '-')}.pdf`;

const FUSO = 'America/Sao_Paulo';

/** O dia em São Paulo, AAAA-MM-DD, que é como o sueco escreve a data. */
const hoje = (): string =>
  new Date().toLocaleDateString('sv-SE', { timeZone: FUSO });

/** "23/12/2026 às 12:30", em São Paulo. */
const agora = (): string =>
  `${formatarData(hoje())} às ${new Date().toLocaleTimeString('pt-BR', {
    timeZone: FUSO,
    hour: '2-digit',
    minute: '2-digit',
  })}`;
