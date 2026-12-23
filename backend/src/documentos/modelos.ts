// O que vai escrito em cada documento. Aqui não há consulta nem regra: entram os dados, sai a
// descrição do PDF.
import type {
  Content,
  CustomTableLayout,
  TableCell,
  TDocumentDefinitions,
} from 'pdfmake/interfaces.js';
import type { ItemNoPeriodo } from '../fechamento/fechamento.service.js';
import {
  formatarData,
  formatarHoras,
  formatarReais,
} from '../fechamento/formatos.js';
import { nomeDoPeriodo } from '../fechamento/regras.js';

/** De qual OS o documento fala. */
export interface Identificacao {
  os: { id: string; numero: string };
  projeto: string;
  cliente: string;
  contrato: string;
  fornecedor: string;
  unidade: string;
  processoSei: string;
}

/** Só a parte de `d` que o documento guarda: a OS ainda pode ser editada depois. */
export const identificacaoDe = (d: Identificacao): Identificacao => ({
  os: d.os,
  projeto: d.projeto,
  cliente: d.cliente,
  contrato: d.contrato,
  fornecedor: d.fornecedor,
  unidade: d.unidade,
  processoSei: d.processoSei,
});

/** A OS num período fechado: o que os dois documentos dizem dela. */
export interface DadosDoPeriodo extends Identificacao {
  /** `inicio` e `fim` em AAAA-MM-DD, inclusivas. */
  periodo: { id: string; nome: string; inicio: string; fim: string };
  /** `em` (AAAA-MM-DD) e `hora` (HH:MM) em São Paulo. */
  fechamento: {
    id: string;
    minutos: number;
    valor: string;
    por: string;
    em: string;
    hora: string;
  };
}

/** O que o gestor preenche no termo. Datas em AAAA-MM-DD. */
export interface CamposDoTermo {
  tipo: 'total' | 'parcial';
  dataEmissao: string;
  dataEntrega: string;
  objeto: string;
  entregas: string;
  /** Percentual em texto decimal ("12.50"); nulo sem atraso. */
  indiceAtraso: string | null;
  local: string;
}

export interface Termo extends CamposDoTermo {
  versao: number;
  emitidoPor: string;
  /** Datas em São Paulo, AAAA-MM-DD. */
  emitidoEm: string;
  /** Nulos até o gestor assinar. */
  assinadoPor: string | null;
  assinadoEm: string | null;
  /** HH:MM. */
  assinadoHora: string | null;
}

/** Acima deste percentual de atraso, o termo lembra as penalidades do contrato. */
const ATRASO_TOLERADO = 10;

const TINTA = '#14181f';
const TINTA_2 = '#4a525e';
const FIO = '#c5cad2';
const FUNDO = '#f4f5f7';
const MARGEM = 48;

const FIOS: CustomTableLayout = {
  hLineWidth: () => 0.5,
  vLineWidth: () => 0,
  hLineColor: () => FIO,
  paddingLeft: () => 6,
  paddingRight: () => 6,
  paddingTop: () => 5,
  paddingBottom: () => 4,
};

/** O que os dois documentos têm igual: a folha, a letra e o rodapé numerado. */
const folha = (
  titulo: string,
  codigo: string,
  geradoEm: string,
  content: Content[],
): TDocumentDefinitions => ({
  pageSize: 'A4',
  pageMargins: [MARGEM, MARGEM, MARGEM, MARGEM + 12],
  language: 'pt-BR',
  info: { title: titulo },
  defaultStyle: { fontSize: 10, lineHeight: 1.2, color: TINTA },
  styles: {
    titulo: { fontSize: 20, bold: true },
    subtitulo: { fontSize: 12, color: TINTA_2 },
    secao: { fontSize: 12, bold: true, margin: [0, 18, 0, 6] },
    rotulo: { fontSize: 8, color: TINTA_2 },
    coluna: { fontSize: 8, bold: true, color: TINTA_2 },
    rodape: { fontSize: 8, color: TINTA_2 },
  },
  content,
  footer: (pagina, total) => ({
    style: 'rodape',
    margin: [MARGEM, 16, MARGEM, 0],
    columns: [
      `${codigo}, gerado em ${geradoEm}`,
      {
        width: 'auto',
        alignment: 'right',
        text: `Página ${pagina} de ${total}`,
      },
    ],
  }),
});

const cabecalho = (
  titulo: string,
  { os, periodo }: DadosDoPeriodo,
  destaque = '',
): Content => ({
  columns: [
    {
      stack: [
        { text: titulo, style: 'titulo' },
        { text: `OS ${os.numero}, ${periodo.nome}`, style: 'subtitulo' },
      ],
    },
    {
      width: 'auto',
      text: destaque,
      alignment: 'right',
      fontSize: 12,
      bold: true,
      margin: [0, 6, 0, 0],
    },
  ],
});

/** Rótulo e valor, dois pares por linha. */
function ficha(pares: [string, string][]): Content {
  const celulas: TableCell[] = pares.map(([rotulo, valor]) => ({
    stack: [{ text: rotulo, style: 'rotulo' }, valor],
  }));
  if (celulas.length % 2 === 1) celulas.push('');
  const linhas = Array.from({ length: celulas.length / 2 }, (_, i) =>
    celulas.slice(i * 2, i * 2 + 2),
  );
  return {
    margin: [0, 16, 0, 0],
    layout: FIOS,
    table: { widths: ['*', '*'], dontBreakRows: true, body: linhas },
  };
}

const numero = (text: string, bold = false): TableCell => ({
  text,
  bold,
  alignment: 'right',
  noWrap: true,
});

const coluna = (text: string, alignment: 'left' | 'right'): TableCell => ({
  text,
  alignment,
  style: 'coluna',
});

/** "HORAS-2/2026-12/2026": o documento, a OS e o mês do período. */
function codigoDe(prefixo: string, { os, periodo }: DadosDoPeriodo): string {
  const [ano, mes] = periodo.fim.split('-');
  return `${prefixo}-${os.numero}-${mes}/${ano}`;
}

const intervalo = ({ periodo }: DadosDoPeriodo): string =>
  `${formatarData(periodo.inicio)} a ${formatarData(periodo.fim)}`;

/** RN-46: as horas aprovadas do período por perfil e por pessoa, com a conta do valor. */
export function relatorioDeHoras(
  d: DadosDoPeriodo,
  itens: readonly ItemNoPeriodo[],
  geradoEm: string,
): TDocumentDefinitions {
  const { minutos, valor, por, em, hora } = d.fechamento;
  const tabela: Content = {
    margin: [0, 20, 0, 0],
    layout: {
      ...FIOS,
      fillColor: (linha, no) =>
        linha === 0 || linha === no.table.body.length - 1 ? FUNDO : null,
    },
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: ['*', 56, 84, 90],
      body: [
        [
          coluna('Perfil e pessoa', 'left'),
          coluna('Horas', 'right'),
          coluna('Valor da hora', 'right'),
          coluna('Valor', 'right'),
        ],
        ...itens.flatMap((i): TableCell[][] => [
          [
            { text: i.perfil, bold: true },
            numero(formatarHoras(i.minutos), true),
            numero(formatarReais(i.valorUnitario), true),
            numero(formatarReais(i.valor), true),
          ],
          ...i.pessoas.map((p): TableCell[] => [
            { text: p.nome, margin: [12, 0, 0, 0] },
            numero(formatarHoras(p.minutos)),
            '',
            '',
          ]),
        ]),
        [
          { text: 'Total do período', bold: true },
          numero(formatarHoras(minutos), true),
          '',
          numero(formatarReais(valor), true),
        ],
      ],
    },
  };
  return folha(
    `Relatório de horas da OS ${d.os.numero}, ${d.periodo.nome}`,
    codigoDe('HORAS', d),
    geradoEm,
    [
      cabecalho('Relatório de horas', d),
      ficha([
        ['Fornecedor', d.fornecedor],
        ['Contrato', d.contrato],
        ['Projeto', d.projeto],
        ['Cliente', d.cliente],
        ['Unidade', d.unidade],
        ['Processo SEI', d.processoSei],
        ['Período', intervalo(d)],
        ['Fechado por', `${por}, em ${formatarData(em)} às ${hora}`],
      ]),
      ...(itens.length === 0
        ? [
            {
              text: 'Nenhuma hora aprovada neste período.',
              margin: [0, 20, 0, 0],
            } satisfies Content,
          ]
        : [tabela]),
      {
        style: 'rotulo',
        margin: [0, 10, 0, 0],
        text: 'Só entram horas aprovadas. O valor de cada perfil é o total de horas dele vezes o valor da hora, arredondado ao centavo.',
      },
    ],
  );
}

/** "23 de dezembro de 2026". */
function porExtenso(iso: string): string {
  const dia = Number(iso.slice(8));
  return `${dia === 1 ? '1º' : dia} de ${nomeDoPeriodo(iso)}`;
}

/**
 * RN-47: o aceite dos serviços, com as horas e o valor do fechamento. A assinatura do Riple é no
 * SEI; aqui é o registro de quem assinou no sistema (DN-44).
 */
export function termoDeAceite(
  d: DadosDoPeriodo,
  t: Termo,
  geradoEm: string,
): TDocumentDefinitions {
  const { minutos, valor } = d.fechamento;
  const secao = (titulo: string, ...conteudo: Content[]): Content => ({
    stack: [{ text: titulo, style: 'secao' }, ...conteudo],
  });
  const atraso =
    t.indiceAtraso === null
      ? 'Sem atraso'
      : `${t.indiceAtraso.replace('.', ',')}%`;
  return folha(
    `Termo de aceite da OS ${d.os.numero}, ${d.periodo.nome}`,
    `${codigoDe('TA', d)}, versão ${t.versao}`,
    geradoEm,
    [
      cabecalho(
        'Termo de aceite',
        d,
        t.tipo === 'total' ? 'Aceite total' : 'Aceite parcial',
      ),
      ficha([
        ['Contratada', d.fornecedor],
        ['Contrato', d.contrato],
        ['Interessado', d.cliente],
        ['Processo SEI', d.processoSei],
        ['Unidade usuária', d.unidade],
        ['Projeto', d.projeto],
        ['Período', intervalo(d)],
        ['Emissão', formatarData(t.dataEmissao)],
      ]),
      secao('Objeto dos serviços', t.objeto),
      secao('Entregas', t.entregas),
      secao(
        'Aceite',
        `A unidade ${d.unidade} ${t.tipo === 'total' ? 'aceita' : 'aceita em parte'} os serviços descritos acima. As horas e o valor são os do fechamento do período, os mesmos do relatório de horas.`,
        {
          margin: [0, 8, 0, 0],
          layout: FIOS,
          table: {
            widths: ['*', '*', '*', '*'],
            dontBreakRows: true,
            body: [
              [
                coluna('Horas aceitas', 'left'),
                coluna('Valor', 'left'),
                coluna('Entrega', 'left'),
                coluna('Índice de atraso', 'left'),
              ],
              [
                { text: formatarHoras(minutos), bold: true },
                { text: formatarReais(valor), bold: true },
                formatarData(t.dataEntrega),
                atraso,
              ],
            ],
          },
        },
        ...(Number(t.indiceAtraso) > ATRASO_TOLERADO
          ? [
              {
                margin: [0, 8, 0, 0],
                text: `Com atraso acima de ${ATRASO_TOLERADO}%, valem as penalidades previstas no contrato.`,
              } satisfies Content,
            ]
          : []),
      ),
      {
        unbreakable: true,
        margin: [0, 32, 0, 0],
        stack: [
          `${t.local}, ${porExtenso(t.dataEmissao)}.`,
          {
            margin: [0, 44, 0, 6],
            canvas: [
              { type: 'line', x1: 0, y1: 0, x2: 240, y2: 0, lineWidth: 0.5 },
            ],
          },
          { text: t.assinadoPor ?? t.emitidoPor, bold: true },
          'Responsável pelo aceite',
          {
            style: 'rotulo',
            margin: [0, 4, 0, 0],
            text: t.assinadoEm
              ? `Assinado no sistema em ${formatarData(t.assinadoEm)} às ${t.assinadoHora}.`
              : 'Ainda sem assinatura.',
          },
        ],
      },
    ],
  );
}
