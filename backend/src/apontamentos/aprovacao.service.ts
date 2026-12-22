import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ErroRegra } from '../ordens-servico/erro-regra.js';
import type { PessoaAgindo } from './pessoa-agindo.js';

export interface Pendente {
  id: string;
  data: string;
  /** HH:MM; nulos nos lançamentos anteriores à entrada e saída (DN-26). */
  entrada: string | null;
  saida: string | null;
  minutos: number;
  atividade: string;
  pessoa: { id: string; nome: string };
  os: { id: string; numero: string };
  perfil: string;
}

interface LinhaTravada {
  id: string;
  pessoaId: string;
  situacao: string;
  dentro: boolean;
}

// Unidade do gestor e todas as abaixo dela (RN-28). O $1 é a unidade do gestor.
const ARVORE = `WITH RECURSIVE arvore AS (
       SELECT $1::uuid AS id
       UNION
       SELECT u.id FROM unidades u JOIN arvore a ON u.unidade_mae_id = a.id
     )`;

@Injectable()
export class AprovacaoService {
  constructor(private readonly ds: DataSource) {}

  /** Pendentes das OS da unidade do gestor e das abaixo dela. */
  pendentes(g: PessoaAgindo): Promise<Pendente[]> {
    return this.ds.query(
      `${ARVORE}
       SELECT a.id,
              to_char(a.data, 'YYYY-MM-DD') AS data,
              to_char(a.hora_entrada, 'HH24:MI') AS entrada,
              to_char(a.hora_saida, 'HH24:MI') AS saida,
              a.minutos,
              a.atividade,
              json_build_object('id', p.id, 'nome', p.nome) AS pessoa,
              json_build_object('id', o.id, 'numero', o.numero) AS os,
              ic.perfil
         FROM apontamentos a
         JOIN pessoas p ON p.id = a.pessoa_id
         JOIN itens_os io ON io.id = a.item_os_id
         JOIN ordens_servico o ON o.id = io.os_id
         JOIN itens_contrato ic ON ic.id = io.item_contrato_id
        WHERE a.situacao = 'pendente'
          AND o.unidade_id IN (SELECT id FROM arvore)
          AND a.pessoa_id <> $2::uuid
        ORDER BY a.data, p.nome, a.criado_em, a.id`,
      [g.unidadeId, g.id],
    );
  }

  /** Tudo ou nada. Aprovar não muda o consumo, então só os lançamentos são travados. */
  async aprovar(
    g: PessoaAgindo,
    ids: string[],
  ): Promise<{ aprovados: number }> {
    const unicos = [...new Set(ids)];
    return this.ds.transaction(async (m) => {
      const linhas: LinhaTravada[] = await m.query(
        `${ARVORE}
         SELECT a.id, a.pessoa_id AS "pessoaId", a.situacao, (o.unidade_id IN (SELECT id FROM arvore)) AS dentro
           FROM apontamentos a
           JOIN itens_os io ON io.id = a.item_os_id
           JOIN ordens_servico o ON o.id = io.os_id
          WHERE a.id = ANY($2::uuid[])
          ORDER BY a.id
            FOR UPDATE OF a`,
        [g.unidadeId, unicos],
      );
      if (linhas.length !== unicos.length) {
        throw new ErroRegra(
          'AP_LANCAMENTO_INEXISTENTE',
          'Algum lançamento informado não existe mais.',
        );
      }
      if (linhas.some((l) => l.pessoaId === g.id)) throw proprioLancamento();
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
      const linhas: LinhaTravada[] = await m.query(
        `${ARVORE}
         SELECT a.id, a.pessoa_id AS "pessoaId", a.situacao, (o.unidade_id IN (SELECT id FROM arvore)) AS dentro
           FROM apontamentos a
           JOIN itens_os io ON io.id = a.item_os_id
           JOIN ordens_servico o ON o.id = io.os_id
          WHERE a.id = $2
            FOR UPDATE OF a`,
        [g.unidadeId, id],
      );
      // Excluído entre a checagem e a trava: some como não encontrado.
      if (linhas.length === 0) {
        throw new NotFoundException('Lançamento não encontrado.');
      }
      if (linhas[0].pessoaId === g.id) throw proprioLancamento();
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
}

function proprioLancamento(): ErroRegra {
  return new ErroRegra(
    'AP_PROPRIO_LANCAMENTO',
    'Ninguém aprova nem recusa os próprios lançamentos.',
  );
}

function foraDaUnidade(): ErroRegra {
  return new ErroRegra(
    'AP_FORA_DA_UNIDADE',
    'O lançamento é de uma OS fora da sua unidade.',
  );
}

function naoPendente(): ErroRegra {
  return new ErroRegra(
    'AP_NAO_PENDENTE',
    'O lançamento já foi decidido e não está mais pendente.',
  );
}
