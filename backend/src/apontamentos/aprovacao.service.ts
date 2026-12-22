import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { ErroRegra } from '../ordens-servico/erro-regra.js';
import { ARVORE, foraDaUnidade, proprioLancamento } from './alcance.js';
import type { FiltrosFila } from './dto.js';
import type { PessoaAgindo } from './pessoa-agindo.js';

export interface LancamentoDaFila {
  id: string;
  data: string;
  /** HH:MM; nulos nos lançamentos anteriores à entrada e saída (DN-26). */
  entrada: string | null;
  saida: string | null;
  minutos: number;
  atividade: string;
  pessoa: { id: string; nome: string };
  itemOsId: string;
  os: { id: string; numero: string; situacao: string };
  perfil: string;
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
              a.atividade,
              json_build_object('id', p.id, 'nome', p.nome) AS pessoa,
              a.item_os_id AS "itemOsId",
              json_build_object('id', o.id, 'numero', o.numero, 'situacao', o.situacao) AS os,
              ic.perfil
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

  /** Tudo ou nada. Aprovar não muda o consumo, então só os lançamentos são travados. */
  async aprovar(
    g: PessoaAgindo,
    ids: string[],
  ): Promise<{ aprovados: number }> {
    const unicos = [...new Set(ids)];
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
      await m.query(
        `UPDATE apontamentos
            SET situacao = 'aprovado', decidido_por = $1, decidido_em = now()
          WHERE id = ANY($2::uuid[])`,
        [g.id, unicos],
      );
      return { aprovados: unicos.length };
    });
  }

  async recusar(
    g: PessoaAgindo,
    id: string,
    motivo: string,
  ): Promise<{ id: string }> {
    const limpo = motivo.trim();
    return this.ds.transaction(async (m) => {
      const existe: unknown[] = await m.query(
        'SELECT 1 FROM apontamentos WHERE id = $1',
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
      const linhas = await this.travar(m, g, [id]);
      // Excluído entre a checagem e a trava: some como não encontrado.
      if (linhas.length === 0) {
        throw new NotFoundException('Lançamento não encontrado.');
      }
      if (linhas[0].pessoaId === g.id) throw proprioLancamento(PROPRIO);
      if (!linhas[0].dentro) throw foraDaUnidade();
      if (linhas[0].situacao !== 'pendente') throw naoPendente();
      await m.query(
        `UPDATE apontamentos
            SET situacao = 'recusado', motivo_recusa = $3,
                decidido_por = $1, decidido_em = now()
          WHERE id = $2`,
        [g.id, id, limpo],
      );
      return { id };
    });
  }

  /**
   * Trava os lançamentos e só depois lê a OS de cada um: numa consulta só, quem espera uma edição
   * que troca o item leria o item antigo, e o lançamento sumiria do resultado.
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
       SELECT a.id, a.pessoa_id AS "pessoaId", a.situacao, (o.unidade_id IN (SELECT id FROM arvore)) AS dentro
         FROM apontamentos a
         JOIN itens_os io ON io.id = a.item_os_id
         JOIN ordens_servico o ON o.id = io.os_id
        WHERE a.id = ANY($2::uuid[])`,
      [g.unidadeId, ids],
    );
  }
}

const PROPRIO = 'Ninguém aprova nem recusa os próprios lançamentos.';

function naoPendente(): ErroRegra {
  return new ErroRegra(
    'AP_NAO_PENDENTE',
    'O lançamento já foi decidido e não está mais pendente.',
  );
}
