import { INestApplication } from '@nestjs/common';
import { comCookie } from './apontamentos.js';

/** Aprova o que falta e fecha a OS 2/2026 em dezembro (96:00 h); devolve o id do fechamento. */
export async function fecharOs2(
  app: INestApplication,
  { gestor, periodo, os }: { gestor: string; periodo: string; os: string },
): Promise<string> {
  const http = comCookie(app, gestor);
  const { body } = await http
    .get('/api/aprovacao')
    .query({ situacao: 'pendente', os: '2/2026' })
    .expect(200);
  const lancamentos = body.lancamentos.map(
    ({ id, versao }: { id: string; versao: number }) => ({ id, versao }),
  );
  if (lancamentos.length > 0) {
    await http.post('/api/aprovacao/aprovar').send({ lancamentos }).expect(200);
  }
  const fechamento = await http
    .post(`/api/fechamento/${periodo}/ordens/${os}`)
    .send({ minutos: 5760, valor: '9600.00' })
    .expect(201);
  return fechamento.body.id;
}
