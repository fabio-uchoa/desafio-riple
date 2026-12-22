import { DataSource } from 'typeorm';

// Grava um apontamento direto no banco, sem passar pelas regras. Devolve o id.
export async function inserirApontamento(
  ds: DataSource,
  a: {
    pessoaId: string;
    itemOsId: string;
    data: string;
    minutos: number;
    situacao?: 'pendente' | 'aprovado' | 'recusado';
    decididoPor?: string;
    motivo?: string;
    atividade?: string;
  },
): Promise<string> {
  const situacao = a.situacao ?? 'pendente';
  const decidido = situacao !== 'pendente';
  const [{ id }] = await ds.query(
    `INSERT INTO apontamentos
       (pessoa_id, item_os_id, data, minutos, atividade, situacao, motivo_recusa, decidido_por, decidido_em)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, ${decidido ? 'now()' : 'NULL'})
     RETURNING id`,
    [
      a.pessoaId,
      a.itemOsId,
      a.data,
      a.minutos,
      a.atividade ?? 'Atividade de teste',
      situacao,
      a.motivo ?? (situacao === 'recusado' ? 'Motivo de teste' : null),
      a.decididoPor ?? null,
    ],
  );
  return id;
}
