import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { ErroRegra } from '../ordens-servico/erro-regra.js';
import {
  ARVORE,
  VERSAO,
  alteradoAgora,
  foraDaUnidade,
  proprioLancamento,
} from './alcance.js';
import {
  acertarAlmoco,
  osDosDias,
  travarDias,
  travarOs,
  travarPessoa,
} from './almoco.js';
import type { EntradaAprovar, EntradaRecusar, FiltrosFila } from './dto.js';
import { PERIODO_FECHADO } from './periodo-fechado.js';
import type { PessoaAgindo } from './pessoa-agindo.js';

export interface LancamentoDaFila {
  id: string;
  data: string;
  /** HH:MM; nulos nos lançamentos anteriores à entrada e saída (DN-26). */
  entrada: string | null;
  saida: string | null;
  minutos: number;
  /** Minutos de almoço já descontados de `minutos` (RN-34). */
  almoco: number;
  atividade: string;
  /** Quantas vezes já foi alterado; volta no pedido de aprovar, recusar e editar. */
  versao: number;
  pessoa: { id: string; nome: string };
  itemOsId: string;
  os: { id: string; numero: string; situacao: string };
  perfil: string;
  /** O período do lançamento já fechou para a OS: não dá para editar (RN-44). */
  periodoFechado: boolean;
}

export interface Fila {
  lancamentos: LancamentoDaFila[];
  /** OS para o seletor: as que têm lançamento pendente ou aprovado ao alcance do gestor. */
  os: { id: string; numero: string }[];
  /** Quantos há em cada aba com os mesmos filtros de OS e de data. */
  contagens: { pendentes: number; aprovados: number };
}

/** Dentro das unidades do gestor e nunca os próprios (RN-28, DN-23). $1 e $2 vêm do gestor. */
const AO_ALCANCE = `a.situacao IN ('pendente', 'aprovado')
          AND o.unidade_id IN (SELECT id FROM arvore)
          AND a.pessoa_id <> $2::uuid`;

/** Filtros da tela; o que vem nulo não filtra. */
const FILTRADO = `($3::text IS NULL OR o.numero = $3)
          AND ($4::date IS NULL OR a.data >= $4)
          AND ($5::date IS NULL OR a.data <= $5)`;

interface LinhaTravada {
  id: string;
  pessoaId: string;
  situacao: string;
  versao: number;
  nome: string;
  /** DD/MM. */
  dia: string;
  dentro: boolean;
}

@Injectable()
export class AprovacaoService {
  constructor(private readonly ds: DataSource) {}

  /**
   * Lançamentos das OS da unidade do gestor e das abaixo dela, na situação pedida. O pendente mais
   * antigo vem primeiro, para ser decidido antes; o aprovado, do mais recente ao mais antigo (DN-33).
   */
  async fila(g: PessoaAgindo, f: FiltrosFila): Promise<Fila> {
    const gestor = [g.unidadeId, g.id];
    const filtros = [f.os ?? null, f.inicio ?? null, f.fim ?? null];
    const ordem = f.situacao === 'pendente' ? 'ASC' : 'DESC';
    const [lancamentos, os, contagens] = await Promise.all([
      this.ds.query<LancamentoDaFila[]>(
        `${ARVORE}
       SELECT a.id,
              to_char(a.data, 'YYYY-MM-DD') AS data,
              to_char(a.hora_entrada, 'HH24:MI') AS entrada,
              to_char(a.hora_saida, 'HH24:MI') AS saida,
              a.minutos,
              a.almoco_minutos AS almoco,
              a.atividade,
              ${VERSAO} AS versao,
              json_build_object('id', p.id, 'nome', p.nome) AS pessoa,
              a.item_os_id AS "itemOsId",
              json_build_object('id', o.id, 'numero', o.numero, 'situacao', o.situacao) AS os,
              ic.perfil,
              ${PERIODO_FECHADO} AS "periodoFechado"
         FROM apontamentos a
         JOIN pessoas p ON p.id = a.pessoa_id
         JOIN itens_os io ON io.id = a.item_os_id
         JOIN ordens_servico o ON o.id = io.os_id
         JOIN itens_contrato ic ON ic.id = io.item_contrato_id
        WHERE ${AO_ALCANCE}
          AND ${FILTRADO}
          AND a.situacao = $6
        ORDER BY a.data ${ordem}, p.nome, a.criado_em, a.id`,
        [...gestor, ...filtros, f.situacao],
      ),
      this.ds.query<Fila['os']>(
        `${ARVORE}
       SELECT o.id, o.numero
         FROM ordens_servico o
        WHERE EXISTS (SELECT 1 FROM apontamentos a
                        JOIN itens_os io ON io.id = a.item_os_id
                       WHERE io.os_id = o.id AND ${AO_ALCANCE})
        ORDER BY split_part(o.numero, '/', 2) DESC, split_part(o.numero, '/', 1)::numeric`,
        gestor,
      ),
      this.ds.query<Fila['contagens'][]>(
        `${ARVORE}
       SELECT count(*) FILTER (WHERE a.situacao = 'pendente')::int AS pendentes,
              count(*) FILTER (WHERE a.situacao = 'aprovado')::int AS aprovados
         FROM apontamentos a
         JOIN itens_os io ON io.id = a.item_os_id
         JOIN ordens_servico o ON o.id = io.os_id
        WHERE ${AO_ALCANCE}
          AND ${FILTRADO}`,
        [...gestor, ...filtros],
      ),
    ]);
    return { lancamentos, os, contagens: contagens[0] };
  }

  /**
   * Tudo ou nada, e só o que o gestor viu: um lançamento alterado depois que a tela abriu segura o
   * lote (DN-31). Aprovar não muda o consumo, então só os lançamentos são travados.
   */
  async aprovar(
    g: PessoaAgindo,
    vistos: EntradaAprovar['lancamentos'],
  ): Promise<{ aprovados: number }> {
    const unicos = [...new Set(vistos.map((v) => v.id))];
    return this.ds.transaction(async (m) => {
      const linhas = await this.travar(m, g, unicos);
      if (linhas.length !== unicos.length) {
        throw new ErroRegra(
          'AP_LANCAMENTO_INEXISTENTE',
          'Algum lançamento informado não existe mais.',
        );
      }
      if (linhas.some((l) => l.pessoaId === g.id))
        throw proprioLancamento(PROPRIO);
      if (linhas.some((l) => !l.dentro)) throw foraDaUnidade();
      if (linhas.some((l) => l.situacao !== 'pendente')) throw naoPendente();
      const alterados = linhas.filter((l) =>
        vistos.some((v) => v.id === l.id && v.versao !== l.versao),
      );
      if (alterados.length > 0) throw loteAlterado(alterados);
      await m.query(
        `UPDATE apontamentos
            SET situacao = 'aprovado', decidido_por = $1, decidido_em = now()
          WHERE id = ANY($2::uuid[])`,
        [g.id, unicos],
      );
      return { aprovados: unicos.length };
    });
  }

  /**
   * O recusado deixa de ocupar o dia, e o almoço dos outros lançamentos pode mudar (DN-24): as OS do
   * dia e a pessoa são travadas antes, como na edição.
   */
  async recusar(
    g: PessoaAgindo,
    id: string,
    { motivo, versao }: EntradaRecusar,
  ): Promise<{ id: string }> {
    const limpo = motivo.trim();
    return this.ds.transaction(async (m) => {
      const existe: { pessoaId: string; data: string }[] = await m.query(
        `SELECT pessoa_id AS "pessoaId", to_char(data, 'YYYY-MM-DD') AS data
           FROM apontamentos WHERE id = $1 AND excluido_em IS NULL`,
        [id],
      );
      if (existe.length === 0) {
        throw new NotFoundException('Lançamento não encontrado.');
      }
      if (limpo.length === 0) {
        throw new ErroRegra(
          'AP_MOTIVO_OBRIGATORIO',
          'Informe o motivo da recusa.',
        );
      }
      const [{ pessoaId, data }] = existe;
      const travadas = await osDosDias(m, pessoaId, [data]);
      await travarOs(m, travadas);
      await travarPessoa(m, pessoaId);
      await travarDias(m, pessoaId, [data], id);
      const linhas = await this.travar(m, g, [id]);
      // Excluído entre a checagem e a trava: some como não encontrado.
      if (linhas.length === 0) {
        throw new NotFoundException('Lançamento não encontrado.');
      }
      if (linhas[0].pessoaId === g.id) throw proprioLancamento(PROPRIO);
      if (!linhas[0].dentro) throw foraDaUnidade();
      if (linhas[0].situacao !== 'pendente') throw naoPendente();
      if (linhas[0].versao !== versao) throw alteradoAgora();
      await m.query(
        `UPDATE apontamentos
            SET situacao = 'recusado', motivo_recusa = $3,
                decidido_por = $1, decidido_em = now()
          WHERE id = $2`,
        [g.id, id, limpo],
      );
      // A versão conferida garante que a data ainda é a lida antes das travas.
      await acertarAlmoco(
        m,
        g,
        { pessoaId, data },
        travadas,
        'Acerto do almoço: outro lançamento do dia foi recusado.',
      );
      return { id };
    });
  }

  /**
   * Trava os lançamentos e só depois lê a OS de cada um: numa consulta só, quem espera uma edição
   * que troca o item leria o item antigo, e o lançamento sumiria do resultado. A versão também só
   * vale lida depois da trava. O excluído fica de fora, como se não existisse.
   */
  private async travar(
    m: EntityManager,
    g: PessoaAgindo,
    ids: string[],
  ): Promise<LinhaTravada[]> {
    await m.query(
      'SELECT 1 FROM apontamentos WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
      [ids],
    );
    return m.query(
      `${ARVORE}
       SELECT a.id, a.pessoa_id AS "pessoaId", a.situacao, ${VERSAO} AS versao,
              p.nome, to_char(a.data, 'DD/MM') AS dia,
              (o.unidade_id IN (SELECT id FROM arvore)) AS dentro
         FROM apontamentos a
         JOIN pessoas p ON p.id = a.pessoa_id
         JOIN itens_os io ON io.id = a.item_os_id
         JOIN ordens_servico o ON o.id = io.os_id
        WHERE a.id = ANY($2::uuid[]) AND a.excluido_em IS NULL
        ORDER BY a.data, p.nome, a.id`,
      [g.unidadeId, ids],
    );
  }
}

const PROPRIO = 'Ninguém aprova nem recusa os próprios lançamentos.';

/** Quantos lançamentos alterados o aviso cita pelo nome; os demais viram "e mais N". */
const CITADOS_NO_AVISO = 3;

function loteAlterado(linhas: LinhaTravada[]): ErroRegra {
  const citados = linhas
    .slice(0, CITADOS_NO_AVISO)
    .map((l) => `${l.nome} em ${l.dia}`)
    .join(', ');
  const resto = linhas.length - CITADOS_NO_AVISO;
  return alteradoAgora(
    `${linhas.length === 1 ? 'Foi alterado' : 'Foram alterados'} depois que você abriu a tela: ` +
      `${citados}${resto > 0 ? ` e mais ${resto}` : ''}. ` +
      'Nada foi aprovado: confira os valores novos e aprove de novo.',
  );
}

function naoPendente(): ErroRegra {
  return new ErroRegra(
    'AP_NAO_PENDENTE',
    'O lançamento já foi decidido e não está mais pendente.',
  );
}
