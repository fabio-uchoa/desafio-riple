import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import type { EntradaOs } from './dto.js';
import { ErroRegra } from './erro-regra.js';
import {
  numeroOsValido,
  osEditavel,
  processoSeiValido,
  ROTULO_SITUACAO,
  transicaoPermitida,
  vigenciaDentroDoContrato,
  type SituacaoOs,
} from './regras.js';

const UNIQUE_VIOLATION = '23505';

type Consulta = Pick<EntityManager, 'query'>;

/** OS que está sendo editada: o saldo do item e o da ESP não contam o que ela mesma já ocupa. */
interface OsAtual {
  id: string;
  espId: string;
  contratoId: string;
}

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
    await preValidar(this.ds, entrada, null);
    return this.ds.transaction(async (m) => {
      await travarEspsDoProjeto(m, entrada, [entrada.espId]);
      const { total } = await validarNaTransacao(m, entrada, null);
      let osId: string;
      try {
        const rows: { id: string }[] = await m.query(
          `INSERT INTO ordens_servico
             (numero, processo_sei, contrato_id, projeto_id, esp_id, unidade_id, vigencia_inicio, vigencia_fim, situacao)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ativa') RETURNING id`,
          [
            entrada.numero,
            entrada.processoSei,
            entrada.contratoId,
            entrada.projetoId,
            entrada.espId,
            entrada.unidadeId,
            entrada.vigenciaInicio,
            entrada.vigenciaFim,
          ],
        );
        osId = rows[0].id;
      } catch (erro) {
        if (violouUnicidade(erro)) throw numeroDuplicado();
        throw erro;
      }
      await gravarItens(m, osId, entrada);
      await movimentarEsp(m, entrada.espId, osId, 'criacao_os', total, true);
      return { id: osId };
    });
  }

  async editar(id: string, entrada: EntradaOs): Promise<{ id: string }> {
    return this.ds.transaction(async (m) => {
      // Ordem de travas: OS, ESPs (por id), itens de contrato (por id).
      const os = await travarOs(m, id);
      if (!osEditavel(os.situacao)) throw naoEditavel();
      // DN-07: quem lançou pode já ter saído (DN-41), e dá para fechar um período sem horas, então
      // cada um trava por si. Trocar o contrato levaria o termo de aceite a outro fornecedor.
      const [{ trava }]: { trava: string | null }[] = await m.query(
        `SELECT CASE
                  WHEN EXISTS (
                    SELECT 1 FROM consumo_itens_os c JOIN itens_os io ON io.id = c.item_os_id
                     WHERE io.os_id = $1 AND c.minutos > 0) THEN 'já tem horas lançadas'
                  WHEN EXISTS (
                    SELECT 1 FROM fechamentos
                     WHERE os_id = $1 AND reaberto_em IS NULL) THEN 'tem período fechado'
                  WHEN EXISTS (
                    SELECT 1 FROM alocacoes a JOIN itens_os io ON io.id = a.item_os_id
                     WHERE io.os_id = $1) THEN 'já tem pessoas alocadas'
                END AS trava`,
        [id],
      );
      if (
        trava &&
        (os.contrato_id !== entrada.contratoId ||
          os.projeto_id !== entrada.projetoId ||
          os.esp_id !== entrada.espId)
      ) {
        throw new ErroRegra(
          'OS_NAO_EDITAVEL',
          `Contrato, projeto e ESP não podem mudar em OS que ${trava}.`,
        );
      }
      await preValidar(m, entrada, id);
      await validarLancamentosNaEdicao(m, id, entrada);
      await travarEspsDoProjeto(m, entrada, [os.esp_id, entrada.espId]);
      const atual: OsAtual = {
        id,
        espId: os.esp_id,
        contratoId: os.contrato_id,
      };
      const { total, anterior } = await validarNaTransacao(m, entrada, atual);

      try {
        await m.query(
          `UPDATE ordens_servico
              SET numero = $2, processo_sei = $3, contrato_id = $4, projeto_id = $5,
                  esp_id = $6, unidade_id = $7, vigencia_inicio = $8, vigencia_fim = $9
            WHERE id = $1`,
          [
            id,
            entrada.numero,
            entrada.processoSei,
            entrada.contratoId,
            entrada.projetoId,
            entrada.espId,
            entrada.unidadeId,
            entrada.vigenciaInicio,
            entrada.vigenciaFim,
          ],
        );
      } catch (erro) {
        if (violouUnicidade(erro)) throw numeroDuplicado();
        throw erro;
      }

      // Itens que saíram levam as alocações junto (ON DELETE CASCADE); os que ficam mantêm o id.
      await m.query(
        'DELETE FROM itens_os WHERE os_id = $1 AND item_contrato_id <> ALL($2::uuid[])',
        [id, entrada.itens.map((i) => i.itemContratoId)],
      );
      await gravarItens(m, id, entrada);

      if (os.esp_id === entrada.espId) {
        const diferenca = await subtrair(m, total, anterior);
        await movimentarEsp(m, entrada.espId, id, 'edicao_os', diferenca);
      } else {
        await movimentarEsp(
          m,
          os.esp_id,
          id,
          'edicao_os',
          await subtrair(m, '0', anterior),
        );
        await movimentarEsp(m, entrada.espId, id, 'edicao_os', total);
      }
      return { id };
    });
  }

  async mudarSituacao(
    id: string,
    para: SituacaoOs,
  ): Promise<{ id: string; situacao: SituacaoOs }> {
    return this.ds.transaction(async (m) => {
      const os = await travarOs(m, id);
      if (!transicaoPermitida(os.situacao, para)) {
        throw new ErroRegra(
          'OS_TRANSICAO_INVALIDA',
          `Não é possível mudar a OS de ${ROTULO_SITUACAO[os.situacao]} para ${ROTULO_SITUACAO[para]}.`,
        );
      }
      if (para === 'concluida' || para === 'cancelada') {
        await validarLancamentosNaSituacao(m, id, para);
      }
      if (para === 'cancelada') {
        await m.query('SELECT 1 FROM esps WHERE id = $1 FOR UPDATE', [
          os.esp_id,
        ]);
        const { anterior } = await valorComprometidoDaOs(m, id);
        await movimentarEsp(
          m,
          os.esp_id,
          id,
          'cancelamento_os',
          await subtrair(m, '0', anterior),
        );
      }
      await m.query('UPDATE ordens_servico SET situacao = $2 WHERE id = $1', [
        id,
        para,
      ]);
      return { id, situacao: para };
    });
  }

  // Totais por OS em SQL. O consumo vem da view consumo_itens_os: pendente + aprovado (RN-20).
  listar(): Promise<unknown[]> {
    return this.ds.query(
      `
      SELECT o.id,
             o.numero,
             o.processo_sei AS "processoSei",
             json_build_object('codigo', p.codigo, 'nome', p.nome) AS projeto,
             json_build_object('razaoSocial', f.razao_social) AS fornecedor,
             o.situacao,
             to_char(o.vigencia_inicio, 'YYYY-MM-DD') AS "vigenciaInicio",
             to_char(o.vigencia_fim, 'YYYY-MM-DD') AS "vigenciaFim",
             t.horas::numeric(15,6)::text AS "horasTotais",
             t.consumidas::numeric(15,6)::text AS "horasConsumidas",
             (t.horas - t.consumidas)::numeric(15,6)::text AS "saldoHoras",
             t.valor::numeric(14,2)::text AS "valorTotal"
        FROM ordens_servico o
        JOIN projetos p ON p.id = o.projeto_id
        JOIN contratos c ON c.id = o.contrato_id
        JOIN fornecedores f ON f.id = c.fornecedor_id
        CROSS JOIN LATERAL (
          SELECT COALESCE(sum(io.horas), 0) AS horas,
                 COALESCE(sum(round(io.horas * io.valor_unitario, 2)), 0) AS valor,
                 COALESCE(sum(ci.minutos), 0) / 60.0 AS consumidas
            FROM itens_os io
            LEFT JOIN consumo_itens_os ci ON ci.item_os_id = io.id
           WHERE io.os_id = o.id
        ) t
       ORDER BY o.criado_em DESC, o.numero`,
    );
  }

  async detalhar(id: string): Promise<unknown> {
    const rows: unknown[] = await this.ds.query(
      `SELECT o.id,
              o.numero,
              o.processo_sei AS "processoSei",
              json_build_object('id', p.id, 'codigo', p.codigo, 'nome', p.nome) AS projeto,
              json_build_object('razaoSocial', f.razao_social) AS fornecedor,
              o.situacao,
              t.horas::numeric(15,6)::text AS "horasTotais",
              t.consumidas::numeric(15,6)::text AS "horasConsumidas",
              (t.horas - t.consumidas)::numeric(15,6)::text AS "saldoHoras",
              t.valor::numeric(14,2)::text AS "valorTotal",
              json_build_object(
                'id', c.id,
                'numero', c.numero,
                'vigenciaInicio', to_char(c.vigencia_inicio, 'YYYY-MM-DD'),
                'vigenciaFim', to_char(c.vigencia_fim, 'YYYY-MM-DD')
              ) AS contrato,
              -- valorDestaOs + valorOutrasOs = valor_comprometido da ESP = valorTotal - saldoDisponivel.
              json_build_object(
                'id', e.id,
                'numero', e.numero,
                'cliente', cl.nome,
                'saldoDisponivel', (e.valor_total - e.valor_comprometido)::text,
                'valorTotal', e.valor_total::numeric(14,2)::text,
                'valorDestaOs', v.desta::numeric(14,2)::text,
                'valorOutrasOs', (e.valor_comprometido - v.desta)::numeric(14,2)::text
              ) AS esp,
              json_build_object('id', u.id, 'nome', u.nome) AS unidade,
              to_char(o.vigencia_inicio, 'YYYY-MM-DD') AS "vigenciaInicio",
              to_char(o.vigencia_fim, 'YYYY-MM-DD') AS "vigenciaFim",
              COALESCE((
                SELECT json_agg(
                         json_build_object(
                           'id', io.id,
                           'itemContratoId', io.item_contrato_id,
                           'perfil', ic.perfil,
                           'horas', io.horas::text,
                           'valorUnitario', io.valor_unitario::text,
                           'valorTotal', round(io.horas * io.valor_unitario, 2)::text,
                           'horasConsumidas', (COALESCE(ci.minutos, 0) / 60.0)::numeric(15,6)::text,
                           'noContrato', json_build_object(
                             'horasTotais', ic.horas::numeric(15,6)::text,
                             'horasDestaOs', h.desta::numeric(15,6)::text,
                             'horasOutrasOs', h.outras::numeric(15,6)::text,
                             'horasLivres', (ic.horas - h.desta - h.outras)::numeric(15,6)::text
                           ),
                           'alocados', COALESCE((
                             SELECT json_agg(
                                      json_build_object('pessoaId', pe.id, 'nome', pe.nome)
                                      ORDER BY pe.nome, pe.id)
                               FROM alocacoes a
                               JOIN pessoas pe ON pe.id = a.pessoa_id
                              WHERE a.item_os_id = io.id
                           ), '[]'::json)
                         ) ORDER BY ic.perfil, io.id)
                  FROM itens_os io
                  JOIN itens_contrato ic ON ic.id = io.item_contrato_id
                  LEFT JOIN consumo_itens_os ci ON ci.item_os_id = io.id
                  -- Horas tomadas do item de contrato, na mesma definição da regra de saldo
                  -- (validarNaTransacao, RN-15): só OS não canceladas. Assim horasLivres é o
                  -- que uma OS nova ainda pode pedir, e horasDestaOs + horasLivres é o máximo
                  -- que esta OS aceita na edição.
                  CROSS JOIN LATERAL (
                    SELECT CASE WHEN o.situacao = 'cancelada' THEN 0 ELSE io.horas END AS desta,
                           COALESCE((
                             SELECT sum(io2.horas)
                               FROM itens_os io2
                               JOIN ordens_servico o2 ON o2.id = io2.os_id
                              WHERE io2.item_contrato_id = io.item_contrato_id
                                AND o2.situacao <> 'cancelada'
                                AND o2.id <> o.id
                           ), 0) AS outras
                  ) h
                 WHERE io.os_id = o.id
              ), '[]'::json) AS itens
         FROM ordens_servico o
         JOIN projetos p ON p.id = o.projeto_id
         JOIN contratos c ON c.id = o.contrato_id
         JOIN fornecedores f ON f.id = c.fornecedor_id
         JOIN esps e ON e.id = o.esp_id
         JOIN clientes cl ON cl.id = e.cliente_id
         JOIN unidades u ON u.id = o.unidade_id
         CROSS JOIN LATERAL (
           SELECT COALESCE(sum(i2.horas), 0) AS horas,
                  COALESCE(sum(round(i2.horas * i2.valor_unitario, 2)), 0) AS valor,
                  COALESCE(sum(c2.minutos), 0) / 60.0 AS consumidas
             FROM itens_os i2
             LEFT JOIN consumo_itens_os c2 ON c2.item_os_id = i2.id
            WHERE i2.os_id = o.id
         ) t
         -- RN-17: o que esta OS compromete na ESP. Cancelar libera o valor, então a cancelada é 0.
         CROSS JOIN LATERAL (
           SELECT CASE WHEN o.situacao = 'cancelada' THEN 0 ELSE t.valor END AS desta
         ) v
        WHERE o.id = $1`,
      [id],
    );
    if (rows.length === 0)
      throw new NotFoundException('Ordem de serviço não encontrada.');
    return rows[0];
  }

  /**
   * A OS para quem lança horas nela: só os itens em que a pessoa está alocada, sem valores, contrato,
   * ESP nem outras pessoas (DN-28). Sem alocação responde 404, igual à OS que não existe (DN-20).
   */
  async detalharAlocada(id: string, pessoaId: string | null): Promise<unknown> {
    const rows: unknown[] = await this.ds.query(
      `SELECT o.id,
              o.numero,
              o.situacao,
              json_build_object('codigo', p.codigo, 'nome', p.nome) AS projeto,
              to_char(o.vigencia_inicio, 'YYYY-MM-DD') AS "vigenciaInicio",
              to_char(o.vigencia_fim, 'YYYY-MM-DD') AS "vigenciaFim",
              i.itens
         FROM ordens_servico o
         JOIN projetos p ON p.id = o.projeto_id
         CROSS JOIN LATERAL (
           SELECT json_agg(
                    json_build_object(
                      'id', io.id,
                      'perfil', ic.perfil,
                      'horas', io.horas::numeric(15,6)::text,
                      'horasConsumidas', c.horas::numeric(15,6)::text,
                      'saldoHoras', (io.horas - c.horas)::numeric(15,6)::text
                    ) ORDER BY ic.perfil, io.id) AS itens
             FROM itens_os io
             JOIN alocacoes a ON a.item_os_id = io.id AND a.pessoa_id = $2::uuid
             JOIN itens_contrato ic ON ic.id = io.item_contrato_id
             LEFT JOIN consumo_itens_os ci ON ci.item_os_id = io.id
             CROSS JOIN LATERAL (SELECT COALESCE(ci.minutos, 0) / 60.0 AS horas) c
            WHERE io.os_id = o.id
         ) i
        WHERE o.id = $1 AND i.itens IS NOT NULL`,
      [id, pessoaId],
    );
    if (rows.length === 0)
      throw new NotFoundException('Ordem de serviço não encontrada.');
    return rows[0];
  }

  /** RN-19: pessoas lotadas na unidade da OS ou em qualquer unidade abaixo dela. */
  async pessoasElegiveis(
    id: string,
  ): Promise<{ id: string; nome: string; unidadeId: string }[]> {
    const os: unknown[] = await this.ds.query(
      'SELECT 1 FROM ordens_servico WHERE id = $1',
      [id],
    );
    if (os.length === 0)
      throw new NotFoundException('Ordem de serviço não encontrada.');
    return elegiveis(this.ds, id);
  }

  async alocar(
    id: string,
    itemOsId: string,
    pessoaId: string,
  ): Promise<{ id: string }> {
    return this.ds.transaction(async (m) => {
      // Mesma trava da OS que a mudança de situação usa: alocação e situação se serializam.
      const os = await travarOs(m, id);
      if (!osEditavel(os.situacao)) throw naoEditavel();
      await itemDaOs(m, id, itemOsId);
      const pessoa: unknown[] = await m.query(
        'SELECT 1 FROM pessoas WHERE id = $1',
        [pessoaId],
      );
      if (pessoa.length === 0) {
        throw new ErroRegra(
          'OS_PESSOA_INEXISTENTE',
          'A pessoa informada não existe.',
        );
      }
      const daArvore = (await pessoasDaArvore(m, id)).find(
        (p) => p.id === pessoaId,
      );
      if (!daArvore) {
        throw new ErroRegra(
          'OS_PESSOA_FORA_DA_UNIDADE',
          'A pessoa não está lotada na unidade da OS nem em unidade abaixo dela.',
        );
      }
      if (daArvore.papel !== 'alocada') {
        throw new ErroRegra(
          'OS_PESSOA_NAO_ALOCAVEL',
          'Só pessoas alocadas recebem horas: gestores não são alocados em itens de OS.',
        );
      }
      const ja: unknown[] = await m.query(
        'SELECT 1 FROM alocacoes WHERE item_os_id = $1 AND pessoa_id = $2',
        [itemOsId, pessoaId],
      );
      if (ja.length > 0) throw jaAlocada();
      try {
        const rows: { id: string }[] = await m.query(
          'INSERT INTO alocacoes (item_os_id, pessoa_id) VALUES ($1, $2) RETURNING id',
          [itemOsId, pessoaId],
        );
        return { id: rows[0].id };
      } catch (erro) {
        if (violouUnicidade(erro)) throw jaAlocada();
        throw erro;
      }
    });
  }

  async desalocar(
    id: string,
    itemOsId: string,
    pessoaId: string,
  ): Promise<void> {
    await this.ds.transaction(async (m) => {
      const os = await travarOs(m, id);
      if (!osEditavel(os.situacao)) throw naoEditavel();
      await itemDaOs(m, id, itemOsId);
      // DN-41: só o pendente trava. O período fechado nunca tem pendentes (RN-43).
      const [{ pendentes }]: { pendentes: number }[] = await m.query(
        `SELECT count(*)::int AS pendentes FROM apontamentos
          WHERE item_os_id = $1 AND pessoa_id = $2 AND situacao = 'pendente'`,
        [itemOsId, pessoaId],
      );
      if (pendentes > 0) {
        const quantos =
          pendentes === 1
            ? '1 lançamento pendente'
            : `${pendentes} lançamentos pendentes`;
        throw new ErroRegra(
          'OS_PESSOA_COM_PENDENTES',
          `A pessoa tem ${quantos} neste item: aprove ou recuse antes de desalocar.`,
        );
      }
      const apagadas: unknown[] = await m.query(
        `WITH d AS (DELETE FROM alocacoes WHERE item_os_id = $1 AND pessoa_id = $2 RETURNING id)
         SELECT id FROM d`,
        [itemOsId, pessoaId],
      );
      if (apagadas.length === 0)
        throw new NotFoundException('Alocação não encontrada.');
    });
  }
}

/** Checagens de forma que não dependem de travas. Na edição, o número só conflita com outra OS. */
async function preValidar(
  q: Consulta,
  e: EntradaOs,
  excluirOsId: string | null,
): Promise<void> {
  if (!numeroOsValido(e.numero)) {
    throw new ErroRegra(
      'OS_NUMERO_INVALIDO',
      'O número da OS deve ter o formato N/AAAA, por exemplo 1/2026.',
    );
  }
  if (!processoSeiValido(e.processoSei)) {
    throw new ErroRegra(
      'OS_SEI_INVALIDO',
      'O processo SEI deve ter o formato 359.00000000/AAAA-00.',
    );
  }
  // Pré-checagem na ordem do brief; a violação 23505 na gravação segue como guarda contra corrida.
  const duplicada: unknown[] = await q.query(
    'SELECT 1 FROM ordens_servico WHERE numero = $1 AND id IS DISTINCT FROM $2::uuid',
    [e.numero, excluirOsId],
  );
  if (duplicada.length > 0) throw numeroDuplicado();
  if (e.itens.length === 0) {
    throw new ErroRegra('OS_SEM_ITENS', 'Informe ao menos um item na OS.');
  }
  if (new Set(e.itens.map((i) => i.itemContratoId)).size !== e.itens.length) {
    throw new ErroRegra(
      'OS_ITEM_REPETIDO',
      'O mesmo item do contrato não pode aparecer duas vezes na OS.',
    );
  }
}

/** Trava as ESPs em ordem de id (sem deadlock) e confere que a nova está no projeto. */
async function travarEspsDoProjeto(
  m: Consulta,
  e: EntradaOs,
  espIds: string[],
): Promise<void> {
  const ids = [...new Set(espIds)];
  await m.query(
    'SELECT id FROM esps WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
    [ids],
  );
  const noProjeto: unknown[] = await m.query(
    'SELECT 1 FROM projetos_esps WHERE projeto_id = $1 AND esp_id = $2',
    [e.projetoId, e.espId],
  );
  if (noProjeto.length === 0) {
    throw new ErroRegra(
      'OS_ESP_FORA_DO_PROJETO',
      'A ESP informada não pertence ao projeto.',
    );
  }
}

/**
 * Validações da criação e da edição, com as travas já tomadas. `os` é a OS sendo editada
 * (null na criação). Devolve o valor novo e o valor que a OS já tinha comprometido.
 */
async function validarNaTransacao(
  m: Consulta,
  e: EntradaOs,
  os: OsAtual | null,
): Promise<{ total: string; anterior: string }> {
  const contratos: { inicio: string; fim: string; ativo: boolean }[] =
    await m.query(
      `SELECT to_char(c.vigencia_inicio, 'YYYY-MM-DD') AS inicio,
              to_char(c.vigencia_fim, 'YYYY-MM-DD') AS fim,
              f.ativo
         FROM contratos c JOIN fornecedores f ON f.id = c.fornecedor_id
        WHERE c.id = $1`,
      [e.contratoId],
    );
  // Id inexistente no corpo é regra (422), não 404 (que fica para o id da rota). Projeto/ESP
  // inexistentes caem em OS_ESP_FORA_DO_PROJETO, pois a ESP é validada junto do vínculo com o projeto.
  if (contratos.length === 0) {
    throw new ErroRegra(
      'OS_CONTRATO_INEXISTENTE',
      'O contrato informado não existe.',
    );
  }
  const contrato = contratos[0];
  const unidade: unknown[] = await m.query(
    'SELECT 1 FROM unidades WHERE id = $1',
    [e.unidadeId],
  );
  if (unidade.length === 0) {
    throw new ErroRegra(
      'OS_UNIDADE_INEXISTENTE',
      'A unidade informada não existe.',
    );
  }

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
  // DN-02: vale na criação e quando a edição leva a OS para outro contrato. A OS que fica
  // no próprio contrato segue editável mesmo com o fornecedor inativo.
  if ((os === null || e.contratoId !== os.contratoId) && !contrato.ativo) {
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
  const osId = os?.id ?? null;
  const semSaldo: { perfil: string }[] = await m.query(
    `SELECT ic.perfil
       FROM itens_contrato ic
       JOIN unnest($1::uuid[], $2::numeric(15,6)[]) AS p(id, horas) ON p.id = ic.id
      WHERE ic.horas - COALESCE((
              SELECT sum(io.horas)
                FROM itens_os io JOIN ordens_servico o ON o.id = io.os_id
               WHERE io.item_contrato_id = ic.id AND o.situacao <> 'cancelada'
                 AND o.id IS DISTINCT FROM $3::uuid
            ), 0) < p.horas
      LIMIT 1`,
    [idsItens, horas, osId],
  );
  if (semSaldo.length > 0) {
    throw new ErroRegra(
      'OS_ITEM_SEM_SALDO',
      `As horas pedidas para o item "${semSaldo[0].perfil}" passam do saldo do contrato.`,
    );
  }

  // DN-03: nenhum item cai abaixo das horas já consumidas por ele (pendente + aprovado).
  if (osId !== null) {
    const atuais: {
      item_contrato_id: string;
      perfil: string;
      consumidas: string;
    }[] = await m.query(
      `SELECT io.item_contrato_id, ic.perfil,
              (COALESCE(ci.minutos, 0) / 60.0)::numeric(15,6)::text AS consumidas
         FROM itens_os io
         JOIN itens_contrato ic ON ic.id = io.item_contrato_id
         LEFT JOIN consumo_itens_os ci ON ci.item_os_id = io.id
        WHERE io.os_id = $1`,
      [osId],
    );
    const novas = new Map(
      e.itens.map((i) => [i.itemContratoId, String(i.horas)] as const),
    );
    // Comparação em SQL (numeric), sem ponto flutuante.
    const abaixo = atuais.length
      ? await m.query(
          `SELECT t.perfil
             FROM unnest($1::text[], $2::numeric[], $3::numeric[]) AS t(perfil, nova, consumida)
            WHERE t.nova < t.consumida
            LIMIT 1`,
          [
            atuais.map((a) => a.perfil),
            atuais.map((a) => novas.get(a.item_contrato_id) ?? null),
            atuais.map((a) => a.consumidas),
          ],
        )
      : [];
    // Item que sai da OS é tratado em validarLancamentosNaEdicao (DN-17).
    const estoura = (abaixo as { perfil: string }[])[0];
    if (estoura) {
      throw new ErroRegra(
        'OS_ITEM_ABAIXO_DO_CONSUMO',
        `O item "${estoura.perfil}" não pode ficar abaixo das horas já consumidas.`,
      );
    }
  }

  const [{ total }]: { total: string }[] = await m.query(
    `SELECT sum(round(p.horas * COALESCE(io.valor_unitario, ic.valor_unitario), 2))::numeric(14,2) AS total
       FROM itens_contrato ic
       JOIN unnest($1::uuid[], $2::numeric(15,6)[]) AS p(id, horas) ON p.id = ic.id
       LEFT JOIN itens_os io ON io.item_contrato_id = ic.id AND io.os_id = $3::uuid`,
    [idsItens, horas, osId],
  );
  // Na mesma ESP, o que a OS já tem comprometido volta ao saldo antes da comparação.
  const { anterior } =
    osId === null ? { anterior: '0.00' } : await valorComprometidoDaOs(m, osId);
  const devolvido = os !== null && os.espId === e.espId ? anterior : '0.00';
  const [esp]: { sem_saldo: boolean }[] = await m.query(
    `SELECT $2::numeric > (valor_total - valor_comprometido + $3::numeric) AS sem_saldo
       FROM esps WHERE id = $1`,
    [e.espId, total, devolvido],
  );
  if (esp.sem_saldo) {
    throw new ErroRegra(
      'OS_ESP_SEM_SALDO',
      'O valor da OS passa do saldo disponível da ESP.',
    );
  }
  return { total, anterior };
}

/** RN-14: item novo copia o preço do contrato; item que já está na OS só muda as horas e mantém o preço gravado. */
async function gravarItens(
  m: Consulta,
  osId: string,
  e: EntradaOs,
): Promise<void> {
  await m.query(
    `INSERT INTO itens_os (os_id, item_contrato_id, horas, valor_unitario)
     SELECT $1, ic.id, p.horas, ic.valor_unitario
       FROM itens_contrato ic
       JOIN unnest($2::uuid[], $3::numeric(15,6)[]) AS p(id, horas) ON p.id = ic.id
     ON CONFLICT (os_id, item_contrato_id)
     DO UPDATE SET horas = EXCLUDED.horas`,
    [
      osId,
      e.itens.map((i) => i.itemContratoId),
      e.itens.map((i) => String(i.horas)),
    ],
  );
}

/**
 * DN-17: item com lançamento não sai da OS, e a vigência nova tem de conter todos os lançamentos.
 * O excluído ainda aponta para o item e por isso o prende (DN-32), mas não limita a vigência.
 */
async function validarLancamentosNaEdicao(
  m: Consulta,
  osId: string,
  e: EntradaOs,
): Promise<void> {
  const itemComLancamento: { perfil: string; visivel: boolean }[] =
    await m.query(
      `SELECT ic.perfil, bool_or(a.excluido_em IS NULL) AS visivel
       FROM itens_os io
       JOIN apontamentos a ON a.item_os_id = io.id
       JOIN itens_contrato ic ON ic.id = io.item_contrato_id
      WHERE io.os_id = $1
        AND io.item_contrato_id <> ALL($2::uuid[])
      GROUP BY io.id, ic.perfil
      ORDER BY visivel DESC
      LIMIT 1`,
      [osId, e.itens.map((i) => i.itemContratoId)],
    );
  if (itemComLancamento.length > 0) {
    const { perfil, visivel } = itemComLancamento[0];
    const motivo = visivel
      ? 'tem horas lançadas'
      : 'tem lançamentos excluídos guardados no histórico';
    throw new ErroRegra(
      'OS_ITEM_COM_APONTAMENTOS',
      `O item "${perfil}" ${motivo} e não pode sair da OS.`,
    );
  }
  const fora: unknown[] = await m.query(
    `SELECT 1
       FROM apontamentos a JOIN itens_os io ON io.id = a.item_os_id
      WHERE io.os_id = $1 AND a.excluido_em IS NULL
        AND (a.data < $2::date OR a.data > $3::date)
      LIMIT 1`,
    [osId, e.vigenciaInicio, e.vigenciaFim],
  );
  if (fora.length > 0) {
    throw new ErroRegra(
      'OS_VIGENCIA_DEIXA_APONTAMENTOS',
      'A nova vigência deixa de fora datas que já têm horas lançadas na OS.',
    );
  }
}

/** DN-16: concluir exige zero pendentes; cancelar exige zero pendentes e aprovados. */
async function validarLancamentosNaSituacao(
  m: Consulta,
  osId: string,
  para: 'concluida' | 'cancelada',
): Promise<void> {
  const situacoes =
    para === 'concluida' ? ['pendente'] : ['pendente', 'aprovado'];
  const achou: unknown[] = await m.query(
    `SELECT 1
       FROM apontamentos a JOIN itens_os io ON io.id = a.item_os_id
      WHERE io.os_id = $1 AND a.situacao = ANY($2::text[])
      LIMIT 1`,
    [osId, situacoes],
  );
  if (achou.length === 0) return;
  if (para === 'concluida') {
    throw new ErroRegra(
      'OS_COM_APONTAMENTOS_PENDENTES',
      'Há lançamentos pendentes nesta OS: aprove ou recuse antes de concluir.',
    );
  }
  throw new ErroRegra(
    'OS_COM_APONTAMENTOS',
    'A OS tem horas lançadas pendentes ou aprovadas e não pode ser cancelada.',
  );
}

async function travarOs(
  m: Consulta,
  id: string,
): Promise<{
  situacao: SituacaoOs;
  esp_id: string;
  contrato_id: string;
  projeto_id: string;
}> {
  const rows: {
    situacao: SituacaoOs;
    esp_id: string;
    contrato_id: string;
    projeto_id: string;
  }[] = await m.query(
    `SELECT situacao, esp_id, contrato_id, projeto_id
       FROM ordens_servico WHERE id = $1 FOR UPDATE`,
    [id],
  );
  if (rows.length === 0)
    throw new NotFoundException('Ordem de serviço não encontrada.');
  return rows[0];
}

/** Valor hoje comprometido pela OS, a partir dos itens gravados. */
async function valorComprometidoDaOs(
  m: Consulta,
  osId: string,
): Promise<{ anterior: string }> {
  const [r]: { anterior: string }[] = await m.query(
    `SELECT COALESCE(sum(round(horas * valor_unitario, 2)), 0)::numeric(14,2) AS anterior
       FROM itens_os WHERE os_id = $1`,
    [osId],
  );
  return r;
}

async function subtrair(m: Consulta, a: string, b: string): Promise<string> {
  const [r]: { d: string }[] = await m.query(
    'SELECT ($1::numeric - $2::numeric)::numeric(14,2) AS d',
    [a, b],
  );
  return r.d;
}

/** Soma `valor` (pode ser negativo) ao comprometido da ESP e registra a movimentação. Valor zero não faz nada, salvo `registrarZero` (criação sempre registra). */
async function movimentarEsp(
  m: Consulta,
  espId: string,
  osId: string,
  tipo: 'criacao_os' | 'edicao_os' | 'cancelamento_os',
  valor: string,
  registrarZero = false,
): Promise<void> {
  await m.query(
    `WITH atual AS (
       UPDATE esps SET valor_comprometido = valor_comprometido + $2::numeric
        WHERE id = $1 AND ($2::numeric <> 0 OR $5::boolean)
        RETURNING valor_total - valor_comprometido AS saldo_novo
     )
     INSERT INTO esp_movimentacoes (esp_id, os_id, tipo, valor, saldo_anterior, saldo_novo)
     SELECT $1, $3, $4, $2::numeric, saldo_novo + $2::numeric, saldo_novo FROM atual`,
    [espId, valor, osId, tipo, registrarZero],
  );
}

function naoEditavel(): ErroRegra {
  return new ErroRegra(
    'OS_NAO_EDITAVEL',
    'OS concluída ou cancelada não pode ser alterada.',
  );
}

function numeroDuplicado(): ErroRegra {
  return new ErroRegra(
    'OS_NUMERO_DUPLICADO',
    'Já existe uma OS com este número.',
  );
}

function jaAlocada(): ErroRegra {
  return new ErroRegra(
    'OS_PESSOA_JA_ALOCADA',
    'A pessoa já está alocada neste item.',
  );
}

async function itemDaOs(
  m: Consulta,
  osId: string,
  itemOsId: string,
): Promise<void> {
  const rows: unknown[] = await m.query(
    'SELECT 1 FROM itens_os WHERE id = $1 AND os_id = $2',
    [itemOsId, osId],
  );
  if (rows.length === 0)
    throw new NotFoundException('Item da OS não encontrado.');
}

async function pessoasDaArvore(
  q: Consulta,
  osId: string,
): Promise<{ id: string; nome: string; unidadeId: string; papel: string }[]> {
  return q.query(
    `WITH RECURSIVE arvore AS (
       SELECT unidade_id AS id FROM ordens_servico WHERE id = $1
       UNION
       SELECT u.id FROM unidades u JOIN arvore a ON u.unidade_mae_id = a.id
     )
     SELECT p.id, p.nome, p.unidade_id AS "unidadeId", p.papel
       FROM pessoas p JOIN arvore a ON a.id = p.unidade_id
      ORDER BY p.nome, p.id`,
    [osId],
  );
}

// Elegíveis para alocação: só pessoas alocadas (gestores não recebem horas).
async function elegiveis(
  q: Consulta,
  osId: string,
): Promise<{ id: string; nome: string; unidadeId: string }[]> {
  return (await pessoasDaArvore(q, osId))
    .filter((p) => p.papel === 'alocada')
    .map(({ id, nome, unidadeId }) => ({ id, nome, unidadeId }));
}
