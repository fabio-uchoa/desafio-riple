/** DN-11: soma máxima, em minutos, que uma pessoa lança num dia. */
export const LIMITE_MINUTOS_DIA = 1200;

/** RN-34: com mais de 6 h no dia, 1 h é de almoço. */
const LIMITE_SEM_ALMOCO = 360;
const MINUTOS_ALMOCO = 60;
const MINUTOS_DO_DIA = 1440;

function minutosDoDia(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Um lançamento do dia: horários HH:MM e o almoço já descontado dele. A saída menor que a entrada é
 * no dia seguinte (DN-25), e o lançamento inteiro é do dia em que começou.
 */
export interface Bloco {
  entrada: string;
  saida: string;
  almoco: number;
}

/** Minutos entre a entrada e a saída, com o almoço dentro. */
export const duracao = (b: Pick<Bloco, 'entrada' | 'saida'>): number =>
  minutosDoDia(b.saida) -
  minutosDoDia(b.entrada) +
  (terminaNoDiaSeguinte(b) ? MINUTOS_DO_DIA : 0);

/** No formato HH:MM, a ordem do texto é a do relógio. */
export const terminaNoDiaSeguinte = (
  b: Pick<Bloco, 'entrada' | 'saida'>,
): boolean => b.saida < b.entrada;

/**
 * Minutos de almoço a descontar do dia inteiro, uma vez só (DN-24). Até 6 h somadas, nenhum. Acima
 * disso, 1 h, menos o maior intervalo que a pessoa já deixou entre dois lançamentos: com 1 h de
 * intervalo não há o que descontar. O lançamento que sozinho passa de 6 h não teve intervalo.
 */
export function almocoDoDia(
  blocos: readonly Pick<Bloco, 'entrada' | 'saida'>[],
): number {
  if (blocos.some((b) => duracao(b) > LIMITE_SEM_ALMOCO)) return MINUTOS_ALMOCO;
  if (blocos.reduce((soma, b) => soma + duracao(b), 0) <= LIMITE_SEM_ALMOCO) {
    return 0;
  }
  const emOrdem = [...blocos].sort((a, b) =>
    a.entrada.localeCompare(b.entrada),
  );
  const intervalos = emOrdem
    .slice(1)
    .map(
      (b, i) =>
        minutosDoDia(b.entrada) -
        minutosDoDia(emOrdem[i].entrada) -
        duracao(emOrdem[i]),
    );
  return Math.max(0, MINUTOS_ALMOCO - Math.max(0, ...intervalos));
}

/**
 * Minutos entre entrada e saída, o almoço descontado e o que sobra. `outros` são os lançamentos da
 * pessoa no mesmo dia: o que já foi descontado neles não se desconta de novo.
 */
export function calcularJornada(
  novo: Pick<Bloco, 'entrada' | 'saida'>,
  outros: readonly Bloco[] = [],
): { bruto: number; almoco: number; minutos: number } {
  const bruto = duracao(novo);
  const jaDescontado = outros.reduce((soma, b) => soma + b.almoco, 0);
  const almoco = Math.max(0, almocoDoDia([novo, ...outros]) - jaDescontado);
  return { bruto, almoco, minutos: bruto - almoco };
}

/** Minutos como H:MM, para mensagens: 45 dá '0:45', 450 dá '7:30'. */
export function formatarMinutos(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return `${horas}:${String(resto).padStart(2, '0')}`;
}

/** "08:00 às 17:00" ou "22:00 às 02:00 do dia seguinte", para mensagens. */
export const formatarHorario = (b: Pick<Bloco, 'entrada' | 'saida'>): string =>
  `${b.entrada} às ${b.saida}${terminaNoDiaSeguinte(b) ? ' do dia seguinte' : ''}`;

/** Data AAAA-MM-DD como dd/mm/aaaa, para mensagens. */
export function formatarDataBr(data: string): string {
  const [ano, mes, dia] = data.split('-');
  return `${dia}/${mes}/${ano}`;
}
