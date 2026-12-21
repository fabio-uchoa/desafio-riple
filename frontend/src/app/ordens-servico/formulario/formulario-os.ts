import { ChangeDetectorRef, Component, ElementRef, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, Observable, of } from 'rxjs';
import { mensagemDeErro } from '../../erro-api';
import { formatarHoras, formatarReais } from '../../formatacao';
import {
  Contrato,
  DetalheOs,
  EntradaOs,
  OrdensServicoApi,
  Projeto,
  Unidade,
} from '../ordens-servico.api';

const PADRAO_NUMERO = /^(0|[1-9][0-9]*)\/[0-9]{4}$/;
const PADRAO_SEI = /^359\.\d{8}\/\d{4}-\d{2}$/;

const MSG_OBRIGATORIO = 'Preencha este campo.';
const MSG_NUMERO = 'Use o formato número/ano, por exemplo 12/2026.';
const MSG_SEI = 'Use o formato 359.NNNNNNNN/AAAA-NN.';
const MSG_HORAS = 'Informe horas maiores que zero.';

const MENSAGENS_PADRAO: Record<string, string> = { numero: MSG_NUMERO, processoSei: MSG_SEI };

// Aritmética só para exibição, em inteiros (BigInt). Quem decide valor e saldo é o servidor.
const MICRO = 1_000_000n; // horas têm 6 casas
const CENTAVOS = 100n;

/** "150.5" -> 150500000n (escala de 6 casas), truncando o que passar. */
function microHoras(decimal: string): bigint {
  const m = /^(\d+)(?:\.(\d*))?$/.exec(decimal.trim());
  if (!m) return 0n;
  return BigInt(m[1] + ((m[2] ?? '') + '000000').slice(0, 6));
}

/** "33.33" -> 3333n. */
function centavos(decimal: string): bigint {
  const m = /^(\d+)(?:\.(\d*))?$/.exec(decimal.trim());
  if (!m) return 0n;
  return BigInt(m[1] + ((m[2] ?? '') + '00').slice(0, 2));
}

function microParaTexto(micro: bigint): string {
  return `${micro / MICRO}.${(micro % MICRO).toString().padStart(6, '0')}`;
}

function centavosParaTexto(valor: bigint): string {
  return `${valor / CENTAVOS}.${(valor % CENTAVOS).toString().padStart(2, '0')}`;
}

/** round(horas × valorUnitario, 2), meio para cima, em centavos. */
function valorDoItem(horas: bigint, valorUnitario: bigint): bigint {
  return (horas * valorUnitario + MICRO / 2n) / MICRO;
}

function horasMaiorQueZero(c: AbstractControl): ValidationErrors | null {
  const v: unknown = c.value;
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? null : { horas: true };
}

interface LinhaItem {
  grupo: FormGroup;
  disponivel: string;
  valor: string;
}

@Component({
  selector: 'app-formulario-os',
  imports: [ReactiveFormsModule, RouterLink],
  styleUrl: './formulario-os.scss',
  templateUrl: './formulario-os.html',
})
export class FormularioOs {
  private readonly api = inject(OrdensServicoApi);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Id da OS em edição; nulo na criação. */
  protected readonly osId = this.rota.snapshot.paramMap.get('id');

  protected readonly carregando = signal(true);
  protected readonly erroCarga = signal<string | null>(null);
  protected readonly salvando = signal(false);
  protected readonly erroServidor = signal<string | null>(null);
  protected readonly tentou = signal(false);

  protected readonly contratos = signal<Contrato[]>([]);
  protected readonly projetos = signal<Projeto[]>([]);
  protected readonly unidades = signal<Unidade[]>([]);
  private readonly original = signal<DetalheOs | null>(null);

  protected readonly itens = new FormArray<FormGroup>([]);
  protected readonly form = new FormGroup({
    numero: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(PADRAO_NUMERO)],
    }),
    processoSei: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(PADRAO_SEI)],
    }),
    contratoId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    projetoId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    espId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    unidadeId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    vigenciaInicio: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    vigenciaFim: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    itens: this.itens,
  });

  /** Muda a cada alteração do formulário, para os `computed` relerem os controles. */
  private readonly versao = signal(0);

  protected readonly titulo = computed(() => {
    if (!this.osId) return 'Nova ordem de serviço';
    const os = this.original();
    return os ? `Editar OS ${os.numero}` : 'Editar OS';
  });

  protected readonly voltarPara = computed(() =>
    this.osId ? ['/ordens-servico', this.osId] : ['/ordens-servico'],
  );

  protected readonly contratoEscolhido = computed(() => {
    this.versao();
    return this.contratos().find((c) => c.id === this.form.controls.contratoId.value) ?? null;
  });

  protected readonly itensDoContrato = computed(() => this.contratoEscolhido()?.itens ?? []);

  protected readonly projetoEscolhido = computed(() => {
    this.versao();
    return this.projetos().find((p) => p.id === this.form.controls.projetoId.value) ?? null;
  });

  protected readonly esps = computed(() => this.projetoEscolhido()?.esps ?? []);

  private readonly espEscolhida = computed(() => {
    this.versao();
    return this.esps().find((e) => e.id === this.form.controls.espId.value) ?? null;
  });

  protected readonly linhas = computed<LinhaItem[]>(() => {
    this.versao();
    const contrato = this.contratoEscolhido();
    const original = this.original();
    return this.itens.controls.map((grupo) => {
      const item = contrato?.itens.find((i) => i.id === grupo.controls['itemContratoId'].value);
      const horas: unknown = grupo.controls['horas'].value;
      let disponivel = '—';
      let valor = '—';
      if (item) {
        let micro = microHoras(item.horasDisponiveis);
        if (original && contrato?.id === original.contrato.id) {
          // As horas que esta OS já tinha neste item voltam a ser dela na edição.
          for (const o of original.itens) {
            if (o.itemContratoId === item.id) micro += microHoras(o.horas);
          }
        }
        disponivel = formatarHoras(microParaTexto(micro));
        if (typeof horas === 'number' && Number.isFinite(horas) && horas > 0) {
          valor = formatarReais(
            centavosParaTexto(valorDoItem(microHoras(horas.toFixed(6)), centavos(item.valorUnitario))),
          );
        }
      }
      return { grupo, disponivel, valor };
    });
  });

  protected readonly valorTotal = computed(() => {
    this.versao();
    const contrato = this.contratoEscolhido();
    let total = 0n;
    for (const grupo of this.itens.controls) {
      const item = contrato?.itens.find((i) => i.id === grupo.controls['itemContratoId'].value);
      const horas: unknown = grupo.controls['horas'].value;
      if (item && typeof horas === 'number' && Number.isFinite(horas) && horas > 0) {
        total += valorDoItem(microHoras(horas.toFixed(6)), centavos(item.valorUnitario));
      }
    }
    return formatarReais(centavosParaTexto(total));
  });

  protected readonly saldoEsp = computed(() => {
    const esp = this.espEscolhida();
    return esp ? formatarReais(esp.saldoDisponivel) : '—';
  });

  protected readonly avisoReservado = computed(() => {
    const original = this.original();
    const esp = this.espEscolhida();
    if (!original || !esp || esp.id !== original.esp.id) return null;
    return `O valor atual desta OS (${formatarReais(original.valorTotal)}) já está reservado nesta ESP.`;
  });

  constructor() {
    this.form.valueChanges.subscribe(() => this.versao.update((v) => v + 1));
    this.form.controls.contratoId.valueChanges.subscribe(() => {
      this.itens.clear();
      this.itens.push(this.novoItem());
    });
    this.form.controls.projetoId.valueChanges.subscribe(() => {
      this.form.controls.espId.setValue('');
    });
    this.carregar();
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.erroCarga.set(null);
    const detalhe$: Observable<DetalheOs | null> = this.osId ? this.api.detalhar(this.osId) : of(null);
    forkJoin({
      contratos: this.api.contratos(),
      projetos: this.api.projetos(),
      unidades: this.api.unidades(),
      detalhe: detalhe$,
    }).subscribe({
      next: ({ contratos, projetos, unidades, detalhe }) => {
        this.contratos.set(contratos);
        this.projetos.set(projetos);
        this.unidades.set(unidades);
        this.original.set(detalhe);
        if (detalhe) this.preencher(detalhe);
        else if (this.itens.length === 0) this.itens.push(this.novoItem());
        this.versao.update((v) => v + 1);
        this.carregando.set(false);
      },
      error: (e: unknown) => {
        this.erroCarga.set(mensagemDeErro(e));
        this.carregando.set(false);
      },
    });
  }

  private preencher(os: DetalheOs): void {
    // Sem emitir eventos: os ouvintes de contrato e projeto limpam itens e ESP.
    this.form.patchValue(
      {
        numero: os.numero,
        processoSei: os.processoSei,
        contratoId: os.contrato.id,
        projetoId: os.projeto.id,
        espId: os.esp.id,
        unidadeId: os.unidade.id,
        vigenciaInicio: os.vigenciaInicio.slice(0, 10),
        vigenciaFim: os.vigenciaFim.slice(0, 10),
      },
      { emitEvent: false },
    );
    this.itens.clear({ emitEvent: false });
    for (const item of os.itens) {
      this.itens.push(this.novoItem(item.itemContratoId, Number(item.horas)), { emitEvent: false });
    }
  }

  private novoItem(itemContratoId = '', horas: number | null = null): FormGroup {
    return new FormGroup({
      itemContratoId: new FormControl(itemContratoId, { nonNullable: true, validators: [Validators.required] }),
      horas: new FormControl<number | null>(horas, { validators: [horasMaiorQueZero] }),
    });
  }

  protected adicionarItem(): void {
    this.itens.push(this.novoItem());
  }

  protected removerItem(indice: number): void {
    this.itens.removeAt(indice);
  }

  // ---- erros de campo ----

  private visivel(c: AbstractControl): boolean {
    return c.invalid && (c.touched || this.tentou());
  }

  private mensagem(c: AbstractControl, nome: string): string | null {
    if (!this.visivel(c)) return null;
    if (c.hasError('required')) return MSG_OBRIGATORIO;
    if (c.hasError('pattern')) return MENSAGENS_PADRAO[nome] ?? MSG_OBRIGATORIO;
    if (c.hasError('horas')) return MSG_HORAS;
    return null;
  }

  protected invalido(nome: keyof typeof this.form.controls): boolean {
    return this.visivel(this.form.controls[nome]);
  }

  protected erroDe(nome: keyof typeof this.form.controls): string | null {
    return this.mensagem(this.form.controls[nome], nome);
  }

  protected descricao(nome: keyof typeof this.form.controls, comAjuda = false): string | null {
    const ids = [];
    if (comAjuda) ids.push(`ajuda-${nome}`);
    if (this.invalido(nome)) ids.push(`erro-${nome}`);
    return ids.length ? ids.join(' ') : null;
  }

  protected invalidoItem(grupo: FormGroup, nome: string): boolean {
    return this.visivel(grupo.controls[nome]);
  }

  protected erroDoItem(grupo: FormGroup, nome: string): string | null {
    return this.mensagem(grupo.controls[nome], nome);
  }

  // ---- salvar ----

  protected salvar(): void {
    if (this.salvando()) return;
    this.erroServidor.set(null);
    this.tentou.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.cdr.detectChanges();
      this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    const v = this.form.getRawValue();
    const entrada: EntradaOs = {
      numero: v.numero.trim(),
      processoSei: v.processoSei.trim(),
      contratoId: v.contratoId,
      projetoId: v.projetoId,
      espId: v.espId,
      unidadeId: v.unidadeId,
      vigenciaInicio: v.vigenciaInicio,
      vigenciaFim: v.vigenciaFim,
      itens: this.itens.controls.map((g) => ({
        itemContratoId: g.controls['itemContratoId'].value as string,
        horas: g.controls['horas'].value as number,
      })),
    };
    this.salvando.set(true);
    const chamada = this.osId ? this.api.editar(this.osId, entrada) : this.api.criar(entrada);
    chamada.subscribe({
      next: ({ id }) => {
        void this.router.navigate(['/ordens-servico', id]);
      },
      error: (e: unknown) => {
        this.erroServidor.set(mensagemDeErro(e));
        this.salvando.set(false);
      },
    });
  }
}
