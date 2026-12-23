import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  vistaPeloFornecedor,
  type SituacaoDosDocumentos,
} from '../documentos/situacao.js';
import type { SituacaoOs } from '../ordens-servico/regras.js';
import {
  FechamentoService,
  type Alcance,
  type ItemNoPeriodo,
  type OsNoPeriodo,
  type PeriodoEscolhido,
} from './fechamento.service.js';
import { consolidar } from './regras.js';

export interface OsDoFornecedor {
  os: { id: string; numero: string; situacao: SituacaoOs };
  projeto: string;
  /** Lançamentos que o gestor ainda vai aprovar ou recusar. */
  pendentes: number;
  /** Só os aprovados. */
  minutos: number;
  /** Só depois de fechada: até lá, as horas ainda podem mudar. */
  valor: string | null;
  /** AAAA-MM-DD, em São Paulo. */
  fechadaEm: string | null;
  reabertaEm: string | null;
  /** Nulo até a OS fechar. */
  documentos: SituacaoDosDocumentos | null;
}

export interface PainelDoFornecedor extends PeriodoEscolhido {
  /** A razão social. */
  fornecedor: string;
  ordens: OsDoFornecedor[];
  total: {
    ordens: number;
    fechadas: number;
    minutos: number;
    valor: string;
    emAberto: { minutos: number; pendentes: number };
  };
}

export interface DetalheDoFornecedor {
  itens: (Omit<ItemNoPeriodo, 'valorUnitario' | 'valor'> & {
    valorUnitario: string | null;
    valor: string | null;
  })[];
}

const doFornecedor = (id: string): Alcance => ({
  com: '',
  onde: 'c.fornecedor_id = $1',
  id,
});

/**
 * O que o gestor do fornecedor acompanha: as OS dos contratos do fornecedor dele. O que ele faz com
 * os documentos fica em `documentos/`.
 * As respostas são montadas campo a campo: quem reabriu e a justificativa são assunto do gestor.
 */
@Injectable()
export class FornecedorService {
  constructor(
    private readonly ds: DataSource,
    private readonly fechamento: FechamentoService,
  ) {}

  async painel(
    fornecedorId: string,
    periodoId?: string,
  ): Promise<PainelDoFornecedor> {
    const [fornecedor]: { nome: string }[] = await this.ds.query(
      'SELECT razao_social AS nome FROM fornecedores WHERE id = $1',
      [fornecedorId],
    );
    if (!fornecedor) throw new ForbiddenException();
    const { periodos, periodo } =
      await this.fechamento.escolherPeriodo(periodoId);
    if (periodo?.futuro) throw new NotFoundException('Período não encontrado.');
    const ordens = periodo
      ? await this.fechamento.ordens(doFornecedor(fornecedorId), periodo.id)
      : [];
    const { total } = consolidar(ordens);
    return {
      fornecedor: fornecedor.nome,
      periodos: periodos.filter((p) => !p.futuro),
      periodo,
      ordens: ordens.map(paraFornecedor),
      total: {
        ordens: total.ordens,
        fechadas: total.fechadas,
        minutos: total.minutos,
        valor: total.valor,
        emAberto: {
          minutos: total.emAberto.minutos,
          pendentes: total.emAberto.pendentes,
        },
      },
    };
  }

  /** Só acha o que está na lista: a OS de outro fornecedor responde como a que não existe. */
  async ordem(
    fornecedorId: string,
    periodoId: string,
    osId: string,
  ): Promise<OsNoPeriodo> {
    const ordens = await this.fechamento.ordens(
      doFornecedor(fornecedorId),
      periodoId,
    );
    const o = ordens.find(({ os }) => os.id === osId);
    if (!o) {
      throw new NotFoundException(
        'Ordem de serviço ou período não encontrado.',
      );
    }
    return o;
  }

  async detalhe(
    fornecedorId: string,
    periodoId: string,
    osId: string,
  ): Promise<DetalheDoFornecedor> {
    const o = await this.ordem(fornecedorId, periodoId, osId);
    const itens = await this.fechamento.itens(
      periodoId,
      osId,
      o.fechamento?.id ?? null,
    );
    return {
      itens: itens.map((i) => ({
        itemOsId: i.itemOsId,
        perfil: i.perfil,
        minutos: i.minutos,
        valorUnitario: o.fechamento ? i.valorUnitario : null,
        valor: o.fechamento ? i.valor : null,
        pessoas: i.pessoas,
      })),
    };
  }
}

function paraFornecedor(o: OsNoPeriodo): OsDoFornecedor {
  return {
    os: o.os,
    projeto: o.projeto,
    pendentes: o.pendentes,
    minutos: o.minutos,
    valor: o.fechamento ? o.valor : null,
    fechadaEm: o.fechamento?.em ?? null,
    reabertaEm: o.reabertura?.em ?? null,
    documentos: o.fechamento && vistaPeloFornecedor(o.fechamento.documentos),
  };
}
