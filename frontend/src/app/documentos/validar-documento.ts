import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { Validacao } from './documentos.api';

/** Depois de tirar as pontas, como o servidor confere. */
const MOTIVO_MAX = 500;

function motivoValido({ value }: AbstractControl<string>): ValidationErrors | null {
  const texto = value.trim();
  if (!texto) return { mensagem: 'Informe o motivo da rejeição.' };
  return texto.length > MOTIVO_MAX
    ? { mensagem: `O motivo vai até ${MOTIVO_MAX} caracteres.` }
    : null;
}

/**
 * Aprovar ou rejeitar um documento, igual para o fornecedor (relatório de horas) e para o gestor
 * (RST). Aprovar pede confirmação, porque não se desfaz; rejeitar pede o motivo. Quem envia a
 * resposta e mostra o erro é a página.
 */
@Component({
  selector: 'app-validar-documento',
  imports: [ReactiveFormsModule],
  templateUrl: './validar-documento.html',
  styleUrl: './validar-documento.scss',
})
export class ValidarDocumento {
  /** O documento que a tela mostrou. Se vier outro, a escolha aberta não vale para ele. */
  readonly documentoId = input.required<string>();
  /** "o relatório de horas". */
  readonly documento = input.required<string>();
  /** O que vem depois de aprovar. */
  readonly aoAprovar = input.required<string>();
  /** A resposta está a caminho. */
  readonly enviando = input(false);
  readonly respondido = output<Validacao>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cdr = inject(ChangeDetectorRef);

  protected readonly escolha = linkedSignal<string, 'aprovar' | 'rejeitar' | null>({
    source: this.documentoId,
    computation: () => null,
  });
  protected readonly motivo = new FormControl('', {
    nonNullable: true,
    validators: [motivoValido],
  });
  private readonly tentou = signal(false);

  protected erroDoMotivo(): string | null {
    return this.tentou()
      ? ((this.motivo.errors?.['mensagem'] as string | undefined) ?? null)
      : null;
  }

  protected escolher(escolha: 'aprovar' | 'rejeitar'): void {
    this.tentou.set(false);
    this.escolha.set(escolha);
    this.focar(escolha === 'aprovar' ? '.confirmacao' : 'textarea');
  }

  protected voltar(): void {
    const veioDe = this.escolha();
    this.escolha.set(null);
    this.focar(`.validar__${veioDe}`);
  }

  protected aprovar({ detail }: MouseEvent): void {
    // O segundo clique de um duplo clique em "Aprovar" cairia aqui.
    if (this.enviando() || detail > 1) return;
    this.respondido.emit({ id: this.documentoId(), aprovado: true, motivo: '' });
  }

  protected rejeitar(): void {
    if (this.enviando()) return;
    this.tentou.set(true);
    if (this.motivo.invalid) {
      this.focar('textarea');
      return;
    }
    const motivo = this.motivo.value.trim();
    this.respondido.emit({ id: this.documentoId(), aprovado: false, motivo });
  }

  /** O que recebe o foco pode ter acabado de aparecer. */
  private focar(seletor: string): void {
    this.cdr.detectChanges();
    this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus();
  }
}
