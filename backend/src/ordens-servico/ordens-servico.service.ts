import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import type { EntradaOs } from './dto.js';
import { ErroRegra } from './erro-regra.js';
import {
  numeroOsValido,
  processoSeiValido,
  vigenciaDentroDoContrato,
} from './regras.js';

const UNIQUE_VIOLATION = '23505';

function violouUnicidade(erro: unknown): boolean {
  const e = erro as { code?: string; driverError?: { code?: string } };
  return (
    e?.driverError?.code === UNIQUE_VIOLATION || e?.code === UNIQUE_VIOLATION
  );
}

@Injectable()
export class OrdensServicoService {
  constructor(private readonly ds: DataSource) {}

  async criar(entrada: EntradaOs): Promise<{ id: string }> {
    if (!numeroOsValido(entrada.numero)) {
      throw new ErroRegra(
        'OS_NUMERO_INVALIDO',
        'O número da OS deve ter o formato N/AAAA, por exemplo 1/2026.',
      );
    }
    if (!processoSeiValido(entrada.processoSei)) {
      throw new ErroRegra(
        'OS_SEI_INVALIDO',
        'O processo SEI deve ter o formato 359.00000000/AAAA-00.',
      );
    }
    // Pré-checagem na ordem do brief; a violação 23505 no insert segue como guarda contra corrida.
    const duplicada: unknown[] = await this.ds.query(
      'SELECT 1 FROM ordens_servico WHERE numero = $1',
      [entrada.numero],
    );
    if (duplicada.length > 0) throw numeroDuplicado();
    if (entrada.itens.length === 0) {
      throw new ErroRegra('OS_SEM_ITENS', 'Informe ao menos um item na OS.');
    }
    if (
      new Set(entrada.itens.map((i) => i.itemContratoId)).size !==
      entrada.itens.length
    ) {
      throw new ErroRegra(
        'OS_ITEM_REPETIDO',
        'O mesmo item do contrato não pode aparecer duas vezes na OS.',
      );
    }
    return this.ds.transaction((m) => this.gravar(m, entrada));
  }

  private async gravar(
    m: EntityManager,
    e: EntradaOs,
  ): Promise<{ id: string }> {
    // ESP: precisa estar no projeto; a linha fica travada até o fim da transação.
    const esps: unknown[] = await m.query(
      `SELECT e.id FROM esps e
         JOIN projetos_esps pe ON pe.esp_id = e.id AND pe.projeto_id = $1
        WHERE e.id = $2
        FOR UPDATE OF e`,
      [e.projetoId, e.espId],
    );
    if (esps.length === 0) {
      throw new ErroRegra(
        'OS_ESP_FORA_DO_PROJETO',
        'A ESP informada não pertence ao projeto.',
      );
    }

    const contratos: { inicio: string; fim: string; ativo: boolean }[] =
      await m.query(
        `SELECT to_char(c.vigencia_inicio, 'YYYY-MM-DD') AS inicio,
              to_char(c.vigencia_fim, 'YYYY-MM-DD') AS fim,
              f.ativo
         FROM contratos c JOIN fornecedores f ON f.id = c.fornecedor_id
        WHERE c.id = $1`,
        [e.contratoId],
      );
    // Contrato e unidade inexistentes: 404 (id inválido na rota). Projeto/ESP inexistentes caem em
    // OS_ESP_FORA_DO_PROJETO, pois a ESP é validada junto do vínculo com o projeto.
    if (contratos.length === 0)
      throw new NotFoundException('Contrato não encontrado.');
    const contrato = contratos[0];
    const unidade: unknown[] = await m.query(
      'SELECT 1 FROM unidades WHERE id = $1',
      [e.unidadeId],
    );
    if (unidade.length === 0)
      throw new NotFoundException('Unidade não encontrada.');

    if (
      !vigenciaDentroDoContrato(
        { inicio: e.vigenciaInicio, fim: e.vigenciaFim },
        contrato,
      )
    ) {
      throw new ErroRegra(
        'OS_VIGENCIA_FORA_DO_CONTRATO',
        'A vigência da OS deve estar dentro da vigência do contrato, com início não posterior ao fim.',
      );
    }
    if (!contrato.ativo) {
      throw new ErroRegra(
        'OS_FORNECEDOR_INATIVO',
        'O fornecedor do contrato está inativo.',
      );
    }

    // Itens do contrato: travados em ordem de id para não gerar deadlock.
    const idsItens = e.itens.map((i) => i.itemContratoId);
    const itensContrato: { id: string; contrato_id: string }[] = await m.query(
      'SELECT id, contrato_id FROM itens_contrato WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
      [idsItens],
    );
    const doContrato = new Set(
      itensContrato
        .filter((i) => i.contrato_id === e.contratoId)
        .map((i) => i.id),
    );
    if (idsItens.some((id) => !doContrato.has(id))) {
      throw new ErroRegra(
        'OS_ITEM_DE_OUTRO_CONTRATO',
        'Há item que não pertence ao contrato da OS.',
      );
    }

    const horas = e.itens.map((i) => String(i.horas));
    const semSaldo: { perfil: string }[] = await m.query(
      `SELECT ic.perfil
         FROM itens_contrato ic
         JOIN unnest($1::uuid[], $2::numeric(15,6)[]) AS p(id, horas) ON p.id = ic.id
        WHERE ic.horas - COALESCE((
                SELECT sum(io.horas)
                  FROM itens_os io JOIN ordens_servico o ON o.id = io.os_id
                 WHERE io.item_contrato_id = ic.id AND o.situacao <> 'cancelada'
              ), 0) < p.horas
        LIMIT 1`,
      [idsItens, horas],
    );
    if (semSaldo.length > 0) {
      throw new ErroRegra(
        'OS_ITEM_SEM_SALDO',
        `As horas pedidas para o item "${semSaldo[0].perfil}" passam do saldo do contrato.`,
      );
    }

    const [{ total }]: { total: string }[] = await m.query(
      `SELECT sum(round(p.horas * ic.valor_unitario, 2))::numeric(14,2) AS total
         FROM itens_contrato ic
         JOIN unnest($1::uuid[], $2::numeric(15,6)[]) AS p(id, horas) ON p.id = ic.id`,
      [idsItens, horas],
    );
    const [esp]: { sem_saldo: boolean; saldo: string }[] = await m.query(
      `SELECT $2::numeric > (valor_total - valor_comprometido) AS sem_saldo,
              (valor_total - valor_comprometido) AS saldo
         FROM esps WHERE id = $1`,
      [e.espId, total],
    );
    if (esp.sem_saldo) {
      throw new ErroRegra(
        'OS_ESP_SEM_SALDO',
        'O valor da OS passa do saldo disponível da ESP.',
      );
    }

    let osId: string;
    try {
      const rows: { id: string }[] = await m.query(
        `INSERT INTO ordens_servico
           (numero, processo_sei, contrato_id, projeto_id, esp_id, unidade_id, vigencia_inicio, vigencia_fim, situacao)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ativa') RETURNING id`,
        [
          e.numero,
          e.processoSei,
          e.contratoId,
          e.projetoId,
          e.espId,
          e.unidadeId,
          e.vigenciaInicio,
          e.vigenciaFim,
        ],
      );
      osId = rows[0].id;
    } catch (erro) {
      if (violouUnicidade(erro)) throw numeroDuplicado();
      throw erro;
    }

    await m.query(
      `INSERT INTO itens_os (os_id, item_contrato_id, horas, valor_unitario)
       SELECT $1, ic.id, p.horas, ic.valor_unitario
         FROM itens_contrato ic
         JOIN unnest($2::uuid[], $3::numeric(15,6)[]) AS p(id, horas) ON p.id = ic.id`,
      [osId, idsItens, horas],
    );
    await m.query(
      'UPDATE esps SET valor_comprometido = valor_comprometido + $2 WHERE id = $1',
      [e.espId, total],
    );
    await m.query(
      `INSERT INTO esp_movimentacoes (esp_id, os_id, tipo, valor, saldo_anterior, saldo_novo)
       VALUES ($1, $2, 'criacao_os', $3::numeric, $4::numeric, $4::numeric - $3::numeric)`,
      [e.espId, osId, total, esp.saldo],
    );
    return { id: osId };
  }
}

function numeroDuplicado(): ErroRegra {
  return new ErroRegra(
    'OS_NUMERO_DUPLICADO',
    'Já existe uma OS com este número.',
  );
}
