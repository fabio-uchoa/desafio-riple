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
  /** A razão social. */
  fornecedor: string;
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
  /** A razão social; nulo quando o administrador vê todos. */
  fornecedor: string | null;
  /** Os que o administrador pode escolher; vazio para a conta do fornecedor. */
  fornecedores: { id: string; nome: string }[];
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

/** Nulo alcança as OS de todos os fornecedores: só o administrador. */
const doFornecedor = (id: string | null): Alcance => ({
  com: '',
  onde: '($1::uuid IS NULL OR c.fornecedor_id = $1)',
  id,
});

/**
 * O que o gestor do fornecedor acompanha: as OS dos contratos do fornecedor dele. O administrador
 * acompanha as de todos, ou as de um que ele escolhe. O que se faz com os documentos fica em
 * `documentos/`.
 * As respostas são montadas campo a campo: quem reabriu e a justificativa são assunto do gestor.
 */
@Injectable()
export class FornecedorService {
  constructor(
    private readonly ds: DataSource,
    private readonly fechamento: FechamentoService,
  ) {}

  async painel(
    daConta: string | null,
    periodoId?: string,
    escolhido?: string,
  ): Promise<PainelDoFornecedor> {
    const fornecedores: { id: string; nome: string }[] = await this.ds.query(
      `SELECT id, razao_social AS nome FROM fornecedores
        WHERE $1::uuid IS NULL OR id = $1
        ORDER BY razao_social`,
      [daConta],
    );
    // A escolha só vale para quem alcança todos: a conta do fornecedor fica no dela.
    const fornecedorId = daConta ?? escolhido ?? null;
    const fornecedor = fornecedores.find(({ id }) => id === fornecedorId);
    if (daConta && !fornecedor) throw new ForbiddenException();
    if (fornecedorId && !fornecedor) {
      throw new NotFoundException('Fornecedor não encontrado.');
    }
    const { periodos, periodo } =
      await this.fechamento.escolherPeriodo(periodoId);
    if (periodo?.futuro) throw new NotFoundException('Período não encontrado.');
    const ordens = periodo
      ? await this.fechamento.ordens(doFornecedor(fornecedorId), periodo.id)
      : [];
    const { total } = consolidar(ordens);
    return {
      fornecedor: fornecedor?.nome ?? null,
      fornecedores: daConta ? [] : fornecedores,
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
    fornecedorId: string | null,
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
    fornecedorId: string | null,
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
    fornecedor: o.fornecedor.razaoSocial,
    pendentes: o.pendentes,
    minutos: o.minutos,
    valor: o.fechamento ? o.valor : null,
    fechadaEm: o.fechamento?.em ?? null,
    reabertaEm: o.reabertura?.em ?? null,
    documentos: o.fechamento && vistaPeloFornecedor(o.fechamento.documentos),
  };
}
