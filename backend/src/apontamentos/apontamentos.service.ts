import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { ErroRegra } from '../ordens-servico/erro-regra.js';
import { ROTULO_SITUACAO, type SituacaoOs } from '../ordens-servico/regras.js';
import type { PessoaAgindo } from './pessoa-agindo.js';
import type { EntradaApontamento } from './dto.js';
import {
  calcularJornada,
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
  /** HH:MM; nulos nos lançamentos anteriores à entrada e saída (DN-26). */
  entrada: string | null;
  saida: string | null;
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

/** Data e hora de agora no servidor, sempre no fuso de São Paulo e calculadas pelo banco. */
const AGORA = `(now() AT TIME ZONE 'America/Sao_Paulo')`;
const HOJE = `${AGORA}::date`;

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
              to_char(a.hora_entrada, 'HH24:MI') AS entrada,
              to_char(a.hora_saida, 'HH24:MI') AS saida,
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
   * alocação, OS ativa, data futura, vigência, saída depois da entrada (DN-25), saída futura
   * (RN-39), sobreposição (RN-38), limite do dia (DN-11) e saldo (DN-14).
   */
  lancar(p: PessoaAgindo, e: EntradaApontamento): Promise<{ id: string }> {
    return this.ds.transaction(async (m) => {
      const minutos = await this.conferir(m, p.id, e, null);
      const [{ id }]: { id: string }[] = await m.query(
        `INSERT INTO apontamentos (pessoa_id, item_os_id, data, hora_entrada, hora_saida, minutos, atividade)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [p.id, e.itemOsId, e.data, e.entrada, e.saida, minutos, e.atividade],
      );
      return { id };
    });
  }

  /**
   * Edita horário, data, atividade e item de um lançamento pendente (DN-12).
   * Trava a OS atual e a do item novo em ordem de id, depois a pessoa e o lançamento.
   */
  editar(
    p: PessoaAgindo,
    id: string,
    e: EntradaApontamento,
  ): Promise<{ id: string }> {
    return this.ds.transaction(async (m) => {
      const antes = await this.localizar(m, p.id, id);
      const novas: { osId: string }[] = await m.query(
        'SELECT os_id AS "osId" FROM itens_os WHERE id = $1',
        [e.itemOsId],
      );
      await this.travarOs(m, [antes.osId, ...novas.map((n) => n.osId)]);
      const atual = await this.travarPessoaELancamento(m, p.id, id);

      // DN-12: só o pendente muda, e isso vem antes da situação da OS.
      if (atual.situacao !== 'pendente') {
        throw new ErroRegra(
          'AP_NAO_EDITAVEL',
          `O lançamento está ${atual.situacao} e não pode ser editado: só o pendente.`,
        );
      }
      await this.exigirOsAtiva(m, atual.osId);

      const minutos = await this.conferir(m, p.id, e, {
        id,
        minutos: atual.minutos,
        itemOsId: atual.itemOsId,
      });
      await m.query(
        `UPDATE apontamentos
            SET item_os_id = $2, data = $3, hora_entrada = $4, hora_saida = $5,
                minutos = $6, atividade = $7
          WHERE id = $1`,
        [id, e.itemOsId, e.data, e.entrada, e.saida, minutos, e.atividade],
      );
      return { id };
    });
  }

  /** Exclui o lançamento: pendente só com a OS ativa, recusado sempre, aprovado nunca. */
  excluir(p: PessoaAgindo, id: string): Promise<void> {
    return this.ds.transaction(async (m) => {
      const antes = await this.localizar(m, p.id, id);
      await this.travarOs(m, [antes.osId]);
      const atual = await this.travarPessoaELancamento(m, p.id, id);
      if (atual.situacao === 'aprovado') {
        throw new ErroRegra(
          'AP_NAO_EXCLUIVEL',
          'O lançamento aprovado não pode ser excluído.',
        );
      }
      if (atual.situacao === 'pendente') {
        await this.exigirOsAtiva(m, atual.osId);
      }
      await m.query('DELETE FROM apontamentos WHERE id = $1', [id]);
    });
  }

  private naoEncontrado(): NotFoundException {
    return new NotFoundException('Lançamento não encontrado.');
  }

  /** Lançamento da pessoa, sem travar: dá a OS a travar. Outra pessoa ou id inexistente: 404. */
  private async localizar(
    m: EntityManager,
    pessoaId: string,
    id: string,
  ): Promise<{ osId: string }> {
    const rows: { osId: string }[] = await m.query(
      `SELECT io.os_id AS "osId"
         FROM apontamentos a
         JOIN itens_os io ON io.id = a.item_os_id
        WHERE a.id = $1 AND a.pessoa_id = $2`,
      [id, pessoaId],
    );
    if (rows.length === 0) throw this.naoEncontrado();
    return rows[0];
  }

  /** Trava as OS em ordem de id, sem repetir. */
  private async travarOs(m: EntityManager, osIds: string[]): Promise<void> {
    await m.query(
      'SELECT 1 FROM ordens_servico WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
      [[...new Set(osIds)]],
    );
  }

  /** Depois das OS: trava a pessoa e o lançamento, e lê o estado atual dele. */
  private async travarPessoaELancamento(
    m: EntityManager,
    pessoaId: string,
    id: string,
  ): Promise<{
    situacao: SituacaoApontamento;
    minutos: number;
    itemOsId: string;
    osId: string;
  }> {
    await m.query('SELECT 1 FROM pessoas WHERE id = $1 FOR UPDATE', [pessoaId]);
    // O lançamento pode ter sido decidido ou excluído enquanto esperava as travas.
    const rows: {
      situacao: SituacaoApontamento;
      minutos: number;
      itemOsId: string;
      osId: string;
    }[] = await m.query(
      `SELECT a.situacao, a.minutos, a.item_os_id AS "itemOsId", io.os_id AS "osId"
         FROM apontamentos a
         JOIN itens_os io ON io.id = a.item_os_id
        WHERE a.id = $1 AND a.pessoa_id = $2
          FOR UPDATE OF a`,
      [id, pessoaId],
    );
    if (rows.length === 0) throw this.naoEncontrado();
    return rows[0];
  }

  private async exigirOsAtiva(m: EntityManager, osId: string): Promise<void> {
    const [os]: { numero: string; situacao: SituacaoOs }[] = await m.query(
      'SELECT numero, situacao FROM ordens_servico WHERE id = $1',
      [osId],
    );
    if (os.situacao !== 'ativa') {
      throw new ErroRegra(
        'AP_OS_NAO_ATIVA',
        `A OS ${os.numero} está ${ROTULO_SITUACAO[os.situacao].toLowerCase()}: só OS ativa recebe lançamentos.`,
      );
    }
  }

  /**
   * As conferências de lançar e editar, na ordem. `proprio` é o lançamento que está
   * sendo editado: ele não conta na sobreposição, na soma do dia nem no saldo do item.
   * Devolve os minutos do horário, já sem o almoço.
   */
  private async conferir(
    m: EntityManager,
    pessoaId: string,
    e: EntradaApontamento,
    proprio: { id: string; minutos: number; itemOsId: string } | null,
  ): Promise<number> {
    // 1. A trava da OS serializa o saldo do item com outros lançamentos e com a edição da OS.
    const oss: {
      numero: string;
      situacao: SituacaoOs;
      inicio: string;
      fim: string;
      futura: boolean;
      saidaFutura: boolean;
      fora: boolean;
    }[] = await m.query(
      `SELECT o.numero, o.situacao,
              to_char(o.vigencia_inicio, 'YYYY-MM-DD') AS inicio,
              to_char(o.vigencia_fim, 'YYYY-MM-DD') AS fim,
              $2::date > ${HOJE} AS futura,
              $2::date + $3::time > ${AGORA} AS "saidaFutura",
              $2::date NOT BETWEEN o.vigencia_inicio AND o.vigencia_fim AS fora
         FROM itens_os io
         JOIN ordens_servico o ON o.id = io.os_id
        WHERE io.id = $1
          FOR UPDATE OF o`,
      [e.itemOsId, e.data, e.saida],
    );
    if (oss.length === 0) {
      throw new ErroRegra(
        'AP_ITEM_INEXISTENTE',
        'O item de OS informado não existe.',
      );
    }
    const os = oss[0];

    // 2. A trava da pessoa serializa os horários e a soma do dia.
    await m.query('SELECT 1 FROM pessoas WHERE id = $1 FOR UPDATE', [pessoaId]);

    // 3. RN-19
    const alocada: unknown[] = await m.query(
      'SELECT 1 FROM alocacoes WHERE item_os_id = $1 AND pessoa_id = $2',
      [e.itemOsId, pessoaId],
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

    // 7. DN-25: no formato HH:MM, a ordem do texto é a do relógio.
    if (e.saida <= e.entrada) {
      throw new ErroRegra(
        'AP_SAIDA_ANTES_DA_ENTRADA',
        'A saída precisa ser depois da entrada, no mesmo dia.',
      );
    }
    const { minutos } = calcularJornada(e.entrada, e.saida);

    // 8. RN-39
    if (os.saidaFutura) {
      throw new ErroRegra(
        'AP_SAIDA_FUTURA',
        'A saída não pode ser depois de agora.',
      );
    }

    // 9. RN-38: encostar pode; recusados e lançamentos sem horário não ocupam o dia.
    const sobrepostos: { entrada: string; saida: string }[] = await m.query(
      `SELECT to_char(hora_entrada, 'HH24:MI') AS entrada,
              to_char(hora_saida, 'HH24:MI') AS saida
         FROM apontamentos
        WHERE pessoa_id = $1 AND data = $2 AND situacao IN ('pendente','aprovado')
          AND id IS DISTINCT FROM $3
          AND hora_entrada < $5::time AND hora_saida > $4::time
        ORDER BY hora_entrada
        LIMIT 1`,
      [pessoaId, e.data, proprio?.id ?? null, e.entrada, e.saida],
    );
    if (sobrepostos.length > 0) {
      const [outro] = sobrepostos;
      throw new ErroRegra(
        'AP_HORARIO_SOBREPOSTO',
        `O horário se sobrepõe a outro lançamento seu em ${formatarDataBr(e.data)}: ${outro.entrada} às ${outro.saida}.`,
      );
    }

    // 10. RN-26, DN-11: recusados não contam.
    const [{ noDia }]: { noDia: number }[] = await m.query(
      `SELECT COALESCE(sum(minutos), 0)::int AS "noDia"
         FROM apontamentos
        WHERE pessoa_id = $1 AND data = $2 AND situacao IN ('pendente','aprovado')
            AND id IS DISTINCT FROM $3`,
      [pessoaId, e.data, proprio?.id ?? null],
    );
    if (noDia + minutos > LIMITE_MINUTOS_DIA) {
      throw new ErroRegra(
        'AP_LIMITE_DO_DIA',
        `Com este lançamento, o dia ${formatarDataBr(e.data)} passa de ${formatarMinutos(LIMITE_MINUTOS_DIA)} h. Já lançadas no dia: ${formatarMinutos(noDia)} h.`,
      );
    }

    // 11. RN-27, DN-14
    const [{ saldo }]: { saldo: number }[] = await m.query(
      `SELECT (floor(io.horas * 60) - c.minutos)::int AS saldo
         FROM itens_os io
         JOIN consumo_itens_os c ON c.item_os_id = io.id
        WHERE io.id = $1`,
      [e.itemOsId],
    );
    // O próprio lançamento, se está no mesmo item, não conta no saldo.
    const livre =
      saldo + (proprio?.itemOsId === e.itemOsId ? proprio.minutos : 0);
    if (minutos > livre) {
      throw new ErroRegra(
        'AP_SEM_SALDO',
        `O lançamento passa do saldo do item. Cabem ${formatarMinutos(Math.max(livre, 0))} h neste item.`,
      );
    }
    return minutos;
  }
}
