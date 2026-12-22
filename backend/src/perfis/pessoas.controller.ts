import { Controller, Get } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Controller('pessoas')
export class PessoasController {
  constructor(private readonly ds: DataSource) {}

  /**
   * Alimenta o seletor "Agindo como"; não exige cabeçalho. Mantém `email` e `unidadeId`
   * da consulta antiga, que ocupava esta rota.
   */
  @Get()
  async listar() {
    const linhas: {
      id: string;
      nome: string;
      email: string;
      papel: string;
      unidade_id: string;
      unidade_nome: string;
    }[] = await this.ds.query(
      `SELECT p.id, p.nome, p.email, p.papel, u.id AS unidade_id, u.nome AS unidade_nome
         FROM pessoas p
         JOIN unidades u ON u.id = p.unidade_id
        ORDER BY p.nome, p.id`,
    );
    return linhas.map((l) => ({
      id: l.id,
      nome: l.nome,
      email: l.email,
      papel: l.papel,
      unidadeId: l.unidade_id,
      unidade: { id: l.unidade_id, nome: l.unidade_nome },
    }));
  }
}
