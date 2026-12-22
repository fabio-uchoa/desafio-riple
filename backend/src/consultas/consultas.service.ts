import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

// Só leitura. Decimais saem como string (do jeito do Postgres) e as somas
// são feitas em SQL. Uma consulta por rota, com arrays aninhados via json_agg.
// Os decimais dentro do json_agg viram texto com ::text para não perder escala.
@Injectable()
export class ConsultasService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  contratos(): Promise<unknown[]> {
    return this.ds.query(`
      SELECT c.id,
             c.numero,
             json_build_object('id', f.id, 'razaoSocial', f.razao_social, 'ativo', f.ativo) AS fornecedor,
             to_char(c.vigencia_inicio, 'YYYY-MM-DD') AS "vigenciaInicio",
             to_char(c.vigencia_fim, 'YYYY-MM-DD') AS "vigenciaFim",
             COALESCE(
               json_agg(
                 json_build_object(
                   'id', i.id,
                   'perfil', i.perfil,
                   'horas', i.horas::text,
                   'valorUnitario', i.valor_unitario::text,
                   'horasDisponiveis', (
                     i.horas - COALESCE((
                       SELECT sum(io.horas)
                         FROM itens_os io
                         JOIN ordens_servico o ON o.id = io.os_id
                        WHERE io.item_contrato_id = i.id AND o.situacao <> 'cancelada'
                     ), 0)
                   )::text
                 ) ORDER BY i.perfil, i.id
               ) FILTER (WHERE i.id IS NOT NULL),
               '[]'::json
             ) AS itens
        FROM contratos c
        JOIN fornecedores f ON f.id = c.fornecedor_id
        LEFT JOIN itens_contrato i ON i.contrato_id = c.id
       GROUP BY c.id, f.id
       ORDER BY c.numero`);
  }

  projetos(): Promise<unknown[]> {
    return this.ds.query(`
      SELECT p.id,
             p.codigo,
             p.nome,
             COALESCE(
               json_agg(
                 json_build_object(
                   'id', e.id,
                   'numero', e.numero,
                   'cliente', cl.nome,
                   'valorTotal', e.valor_total::text,
                   'valorComprometido', e.valor_comprometido::text,
                   'saldoDisponivel', (e.valor_total - e.valor_comprometido)::text
                 ) ORDER BY e.numero
               ) FILTER (WHERE e.id IS NOT NULL),
               '[]'::json
             ) AS esps
        FROM projetos p
        LEFT JOIN projetos_esps pe ON pe.projeto_id = p.id
        LEFT JOIN esps e ON e.id = pe.esp_id
        LEFT JOIN clientes cl ON cl.id = e.cliente_id
       GROUP BY p.id
       ORDER BY p.codigo`);
  }

  unidades(): Promise<unknown[]> {
    return this.ds.query(`
      SELECT id, nome, tipo, unidade_mae_id AS "unidadeMaeId"
        FROM unidades
       ORDER BY nome, id`);
  }

  pessoas(): Promise<unknown[]> {
    return this.ds.query(`
      SELECT id, nome, email, unidade_id AS "unidadeId"
        FROM pessoas
       ORDER BY nome, id`);
  }
}
