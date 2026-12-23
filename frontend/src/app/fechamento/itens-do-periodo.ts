import { Component, computed, input } from '@angular/core';
import { formatarMinutos, formatarReais } from '../formatacao';

export interface ItemDoPeriodo {
  itemOsId: string;
  perfil: string;
  minutos: number;
  /** Preço da hora e valor em texto decimal; nulos quando ainda não se mostra valor. */
  valorUnitario: string | null;
  valor: string | null;
  pessoas: { id: string; nome: string; minutos: number }[];
}

/** O detalhe de uma OS no período: cada item com a conta do valor e, abaixo, as horas de cada pessoa. */
@Component({
  selector: 'app-itens-do-periodo',
  template: `
    @if (linhas().length === 0) {
      <p>Nenhuma hora aprovada neste período.</p>
    } @else {
      <ul class="detalhe" [attr.aria-label]="'Horas da OS ' + numero() + ' por item e por pessoa'">
        @for (i of linhas(); track i.id) {
          <li class="detalhe__item">
            <p class="detalhe__perfil">{{ i.perfil }}</p>
            <p class="detalhe__conta">{{ i.conta }}</p>
            <ul class="detalhe__pessoas">
              @for (p of i.pessoas; track p.id) {
                <li class="detalhe__pessoa">
                  <span>{{ p.nome }}</span>&ngsp;<span>{{ p.horas }} h</span>
                </li>
              }
            </ul>
          </li>
        }
      </ul>
    }
  `,
  styleUrl: './itens-do-periodo.scss',
})
export class ItensDoPeriodo {
  readonly numero = input.required<string>();
  readonly itens = input.required<readonly ItemDoPeriodo[]>();

  protected readonly linhas = computed(() =>
    this.itens().map((i) => {
      const horas = `${formatarMinutos(i.minutos)} h`;
      return {
        id: i.itemOsId,
        perfil: i.perfil,
        conta:
          i.valorUnitario !== null && i.valor !== null
            ? `${horas} × ${formatarReais(i.valorUnitario)} = ${formatarReais(i.valor)}`
            : horas,
        pessoas: i.pessoas.map((p) => ({ ...p, horas: formatarMinutos(p.minutos) })),
      };
    }),
  );
}
