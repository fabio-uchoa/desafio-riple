import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import type { PessoaAgindo } from '../apontamentos/pessoa-agindo.js';
import { FechamentoService } from '../fechamento/fechamento.service.js';
import { FornecedorService } from '../fechamento/fornecedor.service.js';
import { formatarData } from '../fechamento/formatos.js';
import { dia, hora } from '../fechamento/instantes.js';
import { nomeDoPeriodo } from '../fechamento/regras.js';
import { ErroRegra } from '../ordens-servico/erro-regra.js';
import {
  relatorioDeHoras,
  termoDeAceite,
  type CamposDoTermo,
  type DadosDoPeriodo,
  type Identificacao,
  type Termo,
} from './modelos.js';
import { GeradorDePdf } from './pdf.js';
import { DOCUMENTOS, type SituacaoDosDocumentos } from './situacao.js';

export interface DocumentosDaOs
  extends DadosDoPeriodo, Omit<SituacaoDosDocumentos, 'termo'> {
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

/** O fechamento em vigor de uma OS do fornecedor. */
export interface FechamentoDoFornecedor {
  id: string;
  numero: string;
  documentos: SituacaoDosDocumentos;
}

/**
 * Os documentos de uma OS num período fechado: o que cada tela mostra e os arquivos. Os números são
 * sempre os da fotografia do fechamento. O relatório de horas e o termo não são guardados: o PDF é
 * montado a cada download. Os passos que mudam os documentos ficam em `PassosService`.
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
    const { fechamentoId, numero } = await this.fechamento.alvo(
      this.ds.manager,
      g,
      periodoId,
      osId,
    );
    if (!fechamentoId) throw naoFechada(numero);
    return fechamentoId;
  }

  async fechamentoDoFornecedor(
    fornecedorId: string | null,
    periodoId: string,
    osId: string,
  ): Promise<FechamentoDoFornecedor> {
    const { os, fechamento } = await this.fornecedor.ordem(
      fornecedorId,
      periodoId,
      osId,
    );
    if (!fechamento) throw naoFechada(os.numero);
    const { id, documentos } = fechamento;
    return { id, numero: os.numero, documentos };
  }

  // ---- o que a tela mostra e os arquivos ----

  async daOs(fechamentoId: string): Promise<DocumentosDaOs> {
    const dados = await this.dados(fechamentoId);
    const [itens, documentos, gravado] = await Promise.all([
      this.itens(dados),
      this.documentos(fechamentoId),
      this.termo(fechamentoId),
    ]);
    const perfis = [...new Set(itens.map((i) => i.perfil))].join(', ');
    return {
      ...dados,
      ...documentos,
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

  /**
   * Com o fornecedor, o relatório traz a OS de quando foi disponibilizado: o que ele aprova não muda
   * mais. Antes disso e depois de rejeitado, traz a de agora, para o gestor conferir o que vai mandar.
   */
  async relatorio(fechamentoId: string): Promise<Arquivo> {
    const [atuais, enviados]: [
      DadosDoPeriodo,
      Pick<TermoGravado, 'identificacao'>[],
    ] = await Promise.all([
      this.dados(fechamentoId),
      this.ds.query(
        `SELECT identificacao FROM relatorios_horas
          WHERE fechamento_id = $1 AND aprovado IS NOT FALSE`,
        [fechamentoId],
      ),
    ]);
    const dados = { ...atuais, ...enviados[0]?.identificacao };
    const itens = await this.itens(dados);
    return {
      nome: nomeDoArquivo('relatorio-de-horas', dados),
      pdf: await this.gerador.gerar(relatorioDeHoras(dados, itens, agora())),
    };
  }

  /** O fornecedor só vê o relatório disponibilizado; o que ele rejeitou some até vir outro (RN-48). */
  relatorioDoFornecedor({
    id,
    numero,
    documentos: { etapa, relatorio },
  }: FechamentoDoFornecedor): Promise<Arquivo> {
    if (etapa === 'horas_a_disponibilizar') {
      throw new ErroRegra(
        'RH_NAO_DISPONIVEL',
        relatorio
          ? `O relatório de horas da OS ${numero} foi rejeitado. Aguarde o gestor disponibilizar outro.`
          : `O gestor ainda não disponibilizou o relatório de horas da OS ${numero}.`,
      );
    }
    return this.relatorio(id);
  }

  /** O arquivo que o fornecedor enviou, com o nome no padrão dos outros dois. */
  async rst(fechamentoId: string): Promise<Arquivo> {
    const dados = await this.dados(fechamentoId);
    const [enviado]: { conteudo: Buffer }[] = await this.ds.query(
      'SELECT conteudo FROM relatorios_servicos WHERE fechamento_id = $1',
      [fechamentoId],
    );
    if (!enviado) {
      throw new ErroRegra(
        'RST_NAO_ENVIADO',
        `O fornecedor ainda não enviou o RST da OS ${dados.os.numero}.`,
      );
    }
    return { nome: nomeDoArquivo('rst', dados), pdf: enviado.conteudo };
  }

  async termoEmPdf(fechamentoId: string): Promise<Arquivo> {
    const [atuais, gravado] = await Promise.all([
      this.dados(fechamentoId),
      this.termo(fechamentoId),
    ]);
    if (!gravado) {
      throw new ErroRegra(
        'TA_NAO_EMITIDO',
        `O termo de aceite da OS ${atuais.os.numero} ainda não foi emitido.`,
      );
    }
    const dados = { ...atuais, ...gravado.identificacao };
    return {
      nome: nomeDoArquivo('termo-de-aceite', dados),
      pdf: await this.gerador.gerar(
        termoDeAceite(dados, gravado.termo, agora()),
      ),
    };
  }

  /** O fornecedor só vê o termo depois de assinado (RN-50). */
  termoDoFornecedor(f: FechamentoDoFornecedor): Promise<Arquivo> {
    if (f.documentos.etapa !== 'concluido') {
      throw new ErroRegra(
        'TA_NAO_ASSINADO',
        `O termo de aceite da OS ${f.numero} ainda não foi assinado.`,
      );
    }
    return this.termoEmPdf(f.id);
  }

  // ---- leitura ----

  /** De que OS, período e fechamento os documentos falam. */
  async dados(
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

  private async documentos(
    fechamentoId: string,
  ): Promise<SituacaoDosDocumentos> {
    const [{ documentos }]: { documentos: SituacaoDosDocumentos }[] =
      await this.ds.query(
        `SELECT ${DOCUMENTOS} AS documentos FROM fechamentos f WHERE f.id = $1`,
        [fechamentoId],
      );
    return documentos;
  }

  private async termo(fechamentoId: string): Promise<TermoGravado | null> {
    const linhas: (Termo & Pick<TermoGravado, 'identificacao'>)[] =
      await this.ds.query(
        `SELECT t.identificacao, t.versao, t.tipo,
                to_char(t.data_emissao, 'YYYY-MM-DD') AS "dataEmissao",
                to_char(t.data_entrega, 'YYYY-MM-DD') AS "dataEntrega",
                t.objeto, t.entregas, t.indice_atraso::text AS "indiceAtraso", t.local,
                quem.nome AS "emitidoPor", ${dia('t.emitido_em')} AS "emitidoEm",
                a.nome AS "assinadoPor", ${dia('t.assinado_em')} AS "assinadoEm",
                ${hora('t.assinado_em')} AS "assinadoHora"
           FROM termos_aceite t
           JOIN pessoas quem ON quem.id = t.emitido_por
           LEFT JOIN pessoas a ON a.id = t.assinado_por
          WHERE t.fechamento_id = $1`,
        [fechamentoId],
      );
    if (linhas.length === 0) return null;
    const { identificacao, ...termo } = linhas[0];
    return { termo, identificacao };
  }
}

export const naoFechada = (numero: string): ErroRegra =>
  new ErroRegra(
    'FE_NAO_FECHADO',
    `A OS ${numero} não está fechada neste período.`,
  );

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
