import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { pedirArquivo, salvar } from '../arquivo';
import { mensagemDeErro } from '../erro-api';

/** O botão que baixa um documento. O erro vai para a tela mostrar. */
@Component({
  selector: 'app-baixar-pdf',
  // aria-disabled, e não disabled: o foco continua no botão enquanto o arquivo não chega.
  template: `
    <button
      type="button"
      class="botao"
      [attr.aria-disabled]="baixando() ? 'true' : null"
      [attr.aria-busy]="baixando() ? 'true' : null"
      (click)="baixar()"
    >
      {{ baixando() ? 'Gerando...' : 'Baixar PDF'
      }}<span class="visualmente-oculto"> do {{ documento() }}</span>
    </button>
  `,
})
export class BaixarPdf {
  readonly url = input.required<string>();
  /** "relatório de horas". */
  readonly documento = input.required<string>();
  /** A mensagem do erro; nulo quando um novo pedido começa. */
  readonly erro = output<string | null>();

  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly baixando = signal(false);

  protected baixar(): void {
    if (this.baixando()) return;
    this.baixando.set(true);
    this.erro.emit(null);
    pedirArquivo(this.http, this.url())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (arquivo) => {
          this.baixando.set(false);
          salvar(arquivo);
        },
        error: (e: unknown) => {
          this.baixando.set(false);
          this.erro.emit(mensagemDeErro(e));
        },
      });
  }
}
