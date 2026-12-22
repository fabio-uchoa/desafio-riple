import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ErroRegra } from '../ordens-servico/erro-regra.js';
import { ROTULO_SITUACAO, type SituacaoOs } from '../ordens-servico/regras.js';
import type { PessoaAgindo } from '../perfis/agindo.js';
import type { EntradaApontamento } from './dto.js';
import {
  formatarDataBr,
  formatarMinutos,
  LIMITE_MINUTOS_DIA,
} from './regras.js';

export type SituacaoApontamento = 'pendente' | 'aprovado' | 'recusado';

export interface ItemDisponivel {
  itemOsId: string;
  os: { id: string; numero: string };
  perfil: string;
  vigenciaInicio: string;
  vigenciaFim: string;
  horas: string;
  horasConsumidas: string;
  saldoHoras: string;
  saldoMinutos: number;
}

export interface Lancamento {
  id: string;
  data: string;
  minutos: number;
  atividade: string;
  situacao: SituacaoApontamento;
  motivoRecusa: string | null;
  itemOsId: string;
  os: { id: string; numero: string; situacao: SituacaoOs };
  perfil: string;
}

export interface LancamentosDoMes {
  mes: string;
  /** Minutos: `minutos` soma pendentes e aprovados; os demais, cada situação. */
  totais: {
    minutos: number;
    aprovados: number;
    pendentes: number;
    recusados: number;
  };
  lancamentos: Lancamento[];
}

/** Data de hoje no servidor, sempre no fuso de São Paulo e calculada pelo banco. */
const HOJE = `(now() AT TIME ZONE 'America/Sao_Paulo')::date`;

@Injectable()
export class ApontamentosService {
  constructor(private readonly ds: DataSource) {}

  /** Itens onde a pessoa está alocada, em OS ativa, com o saldo de cada um. */
  itensDisponiveis(p: PessoaAgindo): Promise<ItemDisponivel[]> {
    return this.ds.query(
      `SELECT io.id AS "itemOsId",
              json_build_object('id', o.id, 'numero', o.numero) AS os,
              ic.perfil,
              to_char(o.vigencia_inicio, 'YYYY-MM-DD') AS "vigenciaInicio",
              to_char(o.vigencia_fim, 'YYYY-MM-DD') AS "vigenciaFim",
              io.horas::numeric(15,6)::text AS horas,
              (c.minutos / 60.0)::numeric(15,6)::text AS "horasConsumidas",
              (io.horas - (c.minutos / 60.0)::numeric(15,6))::numeric(15,6)::text AS "saldoHoras",
              (floor(io.horas * 60) - c.minutos)::int AS "saldoMinutos"
         FROM alocacoes a
         JOIN itens_os io ON io.id = a.item_os_id
         JOIN ordens_servico o ON o.id = io.os_id
         JOIN itens_contrato ic ON ic.id = io.item_contrato_id
         JOIN consumo_itens_os c ON c.item_os_id = io.id
        WHERE a.pessoa_id = $1 AND o.situacao = 'ativa'
        -- Número da OS em ordem natural (ano, depois número): "2/2026" antes de "10/2026".
        ORDER BY split_part(o.numero, '/', 2), length(split_part(o.numero, '/', 1)),
                 o.numero, ic.perfil, io.id`,
      [p.id],
    );
  }

  /** Lançamentos da pessoa no mês AAAA-MM, do mais recente ao mais antigo. */
  async doMes(p: PessoaAgindo, mes: string): Promise<LancamentosDoMes> {
    const params = [p.id, `${mes}-01`];
    const filtro = `a.pessoa_id = $1
       AND a.data >= $2::date
       AND a.data < ($2::date + interval '1 month')`;
    const [totais]: LancamentosDoMes['totais'][] = await this.ds.query(
      `SELECT COALESCE(sum(a.minutos) FILTER (WHERE a.situacao IN ('pendente','aprovado')), 0)::int AS minutos,
              COALESCE(sum(a.minutos) FILTER (WHERE a.situacao = 'aprovado'), 0)::int AS aprovados,
              COALESCE(sum(a.minutos) FILTER (WHERE a.situacao = 'pendente'), 0)::int AS pendentes,
              COALESCE(sum(a.minutos) FILTER (WHERE a.situacao = 'recusado'), 0)::int AS recusados
         FROM apontamentos a
        WHERE ${filtro}`,
      params,
    );
    const lancamentos: Lancamento[] = await this.ds.query(
      `SELECT a.id,
              to_char(a.data, 'YYYY-MM-DD') AS data,
              a.minutos,
              a.atividade,
              a.situacao,
              a.motivo_recusa AS "motivoRecusa",
              a.item_os_id AS "itemOsId",
              json_build_object('id', o.id, 'numero', o.numero, 'situacao', o.situacao) AS os,
              ic.perfil
         FROM apontamentos a
         JOIN itens_os io ON io.id = a.item_os_id
         JOIN ordens_servico o ON o.id = io.os_id
         JOIN itens_contrato ic ON ic.id = io.item_contrato_id
        WHERE ${filtro}
        ORDER BY a.data DESC, a.criado_em DESC, a.id`,
      params,
    );
    return { mes, totais, lancamentos };
  }

  /**
   * Lança horas num item de OS. Trava a OS, depois a pessoa, e confere na ordem:
   * alocação, OS ativa, data futura, vigência, limite do dia (DN-11) e saldo (DN-14).
   */
  lancar(p: PessoaAgindo, e: EntradaApontamento): Promise<{ id: string }> {
    return this.ds.transaction(async (m) => {
      // 1. A trava da OS serializa o saldo do item com outros lançamentos e com a edição da OS.
      const oss: {
        numero: string;
        situacao: SituacaoOs;
        inicio: string;
        fim: string;
        futura: boolean;
        fora: boolean;
      }[] = await m.query(
        `SELECT o.numero, o.situacao,
                to_char(o.vigencia_inicio, 'YYYY-MM-DD') AS inicio,
                to_char(o.vigencia_fim, 'YYYY-MM-DD') AS fim,
                $2::date > ${HOJE} AS futura,
                $2::date NOT BETWEEN o.vigencia_inicio AND o.vigencia_fim AS fora
           FROM itens_os io
           JOIN ordens_servico o ON o.id = io.os_id
          WHERE io.id = $1
            FOR UPDATE OF o`,
        [e.itemOsId, e.data],
      );
      if (oss.length === 0) {
        throw new ErroRegra(
          'AP_ITEM_INEXISTENTE',
          'O item de OS informado não existe.',
        );
      }
      const os = oss[0];

      // 2. A trava da pessoa serializa a soma do dia.
      await m.query('SELECT 1 FROM pessoas WHERE id = $1 FOR UPDATE', [p.id]);

      // 3. RN-19
      const alocada: unknown[] = await m.query(
        'SELECT 1 FROM alocacoes WHERE item_os_id = $1 AND pessoa_id = $2',
        [e.itemOsId, p.id],
      );
      if (alocada.length === 0) {
        throw new ErroRegra(
          'AP_SEM_ALOCACAO',
          'Só quem está alocado no item pode lançar horas nele.',
        );
      }

      // 4. RN-23, DN-18
      if (os.situacao !== 'ativa') {
        throw new ErroRegra(
          'AP_OS_NAO_ATIVA',
          `A OS ${os.numero} está ${ROTULO_SITUACAO[os.situacao].toLowerCase()}: só OS ativa recebe lançamentos.`,
        );
      }

      // 5 e 6. RN-24
      if (os.futura) {
        throw new ErroRegra(
          'AP_DATA_FUTURA',
          'Não é possível lançar horas em data futura.',
        );
      }
      if (os.fora) {
        throw new ErroRegra(
          'AP_DATA_FORA_DA_VIGENCIA',
          `A data fica fora da vigência da OS (${formatarDataBr(os.inicio)} a ${formatarDataBr(os.fim)}).`,
        );
      }

      // 7. RN-26, DN-11: recusados não contam.
      const [{ noDia }]: { noDia: number }[] = await m.query(
        `SELECT COALESCE(sum(minutos), 0)::int AS "noDia"
           FROM apontamentos
          WHERE pessoa_id = $1 AND data = $2 AND situacao IN ('pendente','aprovado')`,
        [p.id, e.data],
      );
      if (noDia + e.minutos > LIMITE_MINUTOS_DIA) {
        throw new ErroRegra(
          'AP_LIMITE_DO_DIA',
          `Com este lançamento, o dia ${formatarDataBr(e.data)} passa de ${formatarMinutos(LIMITE_MINUTOS_DIA)} h. Já lançadas no dia: ${formatarMinutos(noDia)} h.`,
        );
      }

      // 8. RN-27, DN-14
      const [{ saldo }]: { saldo: number }[] = await m.query(
        `SELECT (floor(io.horas * 60) - c.minutos)::int AS saldo
           FROM itens_os io
           JOIN consumo_itens_os c ON c.item_os_id = io.id
          WHERE io.id = $1`,
        [e.itemOsId],
      );
      if (e.minutos > saldo) {
        throw new ErroRegra(
          'AP_SEM_SALDO',
          `O lançamento passa do saldo do item. Cabem ${formatarMinutos(Math.max(saldo, 0))} h neste item.`,
        );
      }

      const [{ id }]: { id: string }[] = await m.query(
        `INSERT INTO apontamentos (pessoa_id, item_os_id, data, minutos, atividade)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [p.id, e.itemOsId, e.data, e.minutos, e.atividade],
      );
      return { id };
    });
  }
}
