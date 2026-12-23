// O que as telas dizem dos documentos de uma OS fechada: a etapa, nas listas, e quem fez o quê.
import { formatarData, formatarTamanho } from '../formatacao';
import { RespostaDada, SituacaoDosDocumentos } from './documentos.api';

export interface Andamento {
  texto: string;
  /** Quem está lendo é quem precisa agir. */
  vez: boolean;
}

const suaVez = (texto: string): Andamento => ({ texto, vez: true });
const espera = (texto: string): Andamento => ({ texto, vez: false });

const assinado = ({ termo }: SituacaoDosDocumentos): Andamento =>
  espera(`termo assinado em ${formatarData(termo?.assinadoEm ?? '')}`);

export function paraOGestor(d: SituacaoDosDocumentos): Andamento {
  switch (d.etapa) {
    case 'horas_a_disponibilizar':
      return suaVez(
        d.relatorio ? 'relatório de horas rejeitado' : 'disponibilize o relatório de horas',
      );
    case 'horas_a_validar':
      return espera('fornecedor validando as horas');
    case 'rst_a_enviar':
      return espera(d.rst ? 'aguardando outro RST' : 'aguardando o RST');
    case 'rst_a_validar':
      return suaVez('valide o RST');
    case 'termo_a_emitir':
      return suaVez('emita o termo de aceite');
    case 'termo_a_assinar':
      return suaVez('assine o termo de aceite');
    case 'concluido':
      return assinado(d);
  }
}

export function paraOFornecedor(d: SituacaoDosDocumentos): Andamento {
  switch (d.etapa) {
    case 'horas_a_disponibilizar':
      return espera(
        d.relatorio
          ? 'relatório de horas rejeitado: aguarde outro'
          : 'aguardando o relatório de horas',
      );
    case 'horas_a_validar':
      return suaVez('valide o relatório de horas');
    case 'rst_a_enviar':
      return suaVez(d.rst ? 'RST rejeitado: envie outro' : 'envie o RST');
    case 'rst_a_validar':
      return espera('gestor validando o RST');
    case 'termo_a_emitir':
    case 'termo_a_assinar':
      return espera('aguardando o termo de aceite');
    case 'concluido':
      return assinado(d);
  }
}

/** "Ana Souza aprovou em 23/12/2026 às 14:10.", ou "rejeitou", com o motivo entre aspas. */
export function fraseDaResposta({ aprovado, por, em, hora, motivo }: RespostaDada): string {
  const quando = `em ${formatarData(em)} às ${hora}`;
  return aprovado ? `${por} aprovou ${quando}.` : `${por} rejeitou ${quando}: “${motivo}”`;
}

/** "rst.pdf (120 KB), enviado por Conta do Fornecedor em 23/12/2026 às 11:30." */
export const fraseDoEnvio = ({
  arquivo,
  bytes,
  por,
  em,
  hora,
}: NonNullable<SituacaoDosDocumentos['rst']>): string =>
  `${arquivo} (${formatarTamanho(bytes)}), enviado por ${por} em ${formatarData(em)} às ${hora}.`;
