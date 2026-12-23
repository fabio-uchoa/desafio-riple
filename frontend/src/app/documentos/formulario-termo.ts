import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { codigoDeErro, mensagemDeErro } from '../erro-api';
import { Icone } from '../icone';
import { CamposDoTermo, Documentos, DocumentosApi } from './documentos.api';

const TEXTO_MIN = 20;
const TEXTO_MAX = 2000;
const LOCAL_MAX = 80;

/** Um percentual de 0 a 100, com vírgula ou ponto e até duas casas. */
const PERCENTUAL = /^(100([.,]0{1,2})?|\d{1,2}([.,]\d{1,2})?)$/;

/** O período ou o termo mudou depois que a tela abriu: o que está no formulário já não vale. */
const DESATUALIZADO = new Set([
  'FE_NAO_FECHADO',
  'FE_ALTERADO_AGORA',
  'TA_RECEBIDO',
  'TA_ALTERADO_AGORA',
]);

/** Cada conferência devolve a mensagem que o campo mostra, ou nada. */
const confere =
  (mensagemDo: (texto: string) => string | false) =>
  (c: AbstractControl<string>): ValidationErrors | null => {
    const mensagem = mensagemDo(c.value.trim());
    return mensagem ? { mensagem } : null;
  };

const preenchido = (mensagem: string) => confere((texto) => !texto && mensagem);

/** Conta por caractere, como o servidor. */
const descricaoValida = (vazio: string, campo: string) =>
  confere((texto) => {
    if (!texto) return vazio;
    const tamanho = [...texto].length;
    if (tamanho < TEXTO_MIN) return `${campo}: escreva pelo menos ${TEXTO_MIN} caracteres.`;
    return texto.length > TEXTO_MAX && `${campo}: escreva até 2.000 caracteres.`;
  });

const campo = (validador: (c: AbstractControl<string>) => ValidationErrors | null) =>
  new FormControl('', { nonNullable: true, validators: [validador] });

/**
 * O termo de aceite: emite o primeiro ou corrige o que já existe. Horas e valor não estão aqui,
 * porque vêm do fechamento. O servidor confere de novo; o erro dele aparece aqui dentro, com o que
 * foi escrito mantido, a não ser que o período ou o termo tenha mudado.
 */
@Component({
  selector: 'app-formulario-termo',
  imports: [ReactiveFormsModule, Icone],
  templateUrl: './formulario-termo.html',
  styleUrl: './formulario-termo.scss',
})
export class FormularioTermo implements OnInit {
  readonly dados = input.required<Documentos>();
  readonly salvo = output();
  readonly cancelado = output();
  /** Leva o erro para a página mostrar. */
  readonly desatualizado = output<unknown>();

  private readonly api = inject(DocumentosApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly form = new FormGroup({
    tipo: new FormControl<CamposDoTermo['tipo']>('total', { nonNullable: true }),
    dataEmissao: campo(preenchido('Informe a data de emissão.')),
    dataEntrega: campo(preenchido('Informe a data de entrega.')),
    objeto: campo(descricaoValida('Descreva o objeto dos serviços.', 'Objeto')),
    entregas: campo(descricaoValida('Descreva as entregas.', 'Entregas')),
    indiceAtraso: campo(
      confere(
        (texto) =>
          texto !== '' &&
          !PERCENTUAL.test(texto) &&
          'Use um número de 0 a 100, com até duas casas. Exemplo: 12,5.',
      ),
    ),
    local: campo(
      confere((texto) => {
        if (!texto) return 'Informe o local.';
        return texto.length > LOCAL_MAX && `O local vai até ${LOCAL_MAX} caracteres.`;
      }),
    ),
  });

  protected readonly salvando = signal(false);
  protected readonly erroServidor = signal<string | null>(null);
  private readonly tentou = signal(false);

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.erroServidor.set(null));
  }

  ngOnInit(): void {
    const { termo, sugestao } = this.dados();
    const inicial = termo ?? sugestao;
    this.form.patchValue({
      ...inicial,
      indiceAtraso: inicial.indiceAtraso?.replace('.', ',') ?? '',
    });
  }

  protected erroDe(nome: keyof typeof this.form.controls): string | null {
    const c = this.form.controls[nome];
    return c.touched || this.tentou()
      ? ((c.errors?.['mensagem'] as string | undefined) ?? null)
      : null;
  }

  protected descricao(nome: keyof typeof this.form.controls, ajuda?: string): string | null {
    const ids = [ajuda, this.erroDe(nome) ? `erro-termo-${nome}` : undefined].filter(Boolean);
    return ids.join(' ') || null;
  }

  /** Depois de salvar, o botão continua ocupado: quem fecha o formulário é a página, já atualizada. */
  protected salvar(): void {
    if (this.salvando()) return;
    this.tentou.set(true);
    if (this.form.invalid) {
      this.focar('[aria-invalid="true"]');
      return;
    }
    const v = this.form.getRawValue();
    this.erroServidor.set(null);
    this.salvando.set(true);
    this.api
      .emitir(this.dados(), {
        ...v,
        objeto: v.objeto.trim(),
        entregas: v.entregas.trim(),
        local: v.local.trim(),
        indiceAtraso: v.indiceAtraso.trim().replace(',', '.') || null,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.salvo.emit(),
        error: (e: unknown) => {
          if (DESATUALIZADO.has(codigoDeErro(e) ?? '')) {
            this.desatualizado.emit(e);
            return;
          }
          this.salvando.set(false);
          this.erroServidor.set(mensagemDeErro(e));
          this.focar('.termo__erro');
        },
      });
  }

  /** O que recebe o foco pode ter acabado de aparecer. */
  private focar(seletor: string): void {
    this.cdr.detectChanges();
    this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus();
  }
}
