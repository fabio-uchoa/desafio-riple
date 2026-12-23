import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Subject, catchError, merge, of, switchMap } from 'rxjs';
import { codigoDeErro, mensagemDeErro } from '../../erro-api';
import { formatarMinutos } from '../../formatacao';
import { Icone } from '../../icone';
import {
  JUSTIFICATIVA_MIN,
  caracteresDaJustificativa,
  justificativaValida,
  mensagemDaJustificativa,
} from '../../justificativa';
import { RELOGIO } from '../../ordens-servico/situacao-os';
import { AprovacaoApi, ItemDisponivel, LancamentoDaFila } from '../apontamentos.api';
import {
  CampoLancamento,
  atividadeValida,
  mensagemDoCampo,
  saidaValida,
} from '../campos-lancamento';
import { Bloco, calcularJornada, contaDaJornada, terminaNoDiaSeguinte } from '../jornada';

type NomeCampo = CampoLancamento | 'justificativa';

/**
 * Formulário com que o gestor corrige um lançamento, aberto abaixo da linha na tela "Aprovação".
 * Saldo, horário da pessoa e alcance do gestor quem confere é o servidor; o erro dele aparece aqui
 * dentro, com o que foi preenchido mantido. Só o lançamento que mudou enquanto o formulário estava
 * aberto fecha o formulário: os valores nele já não valem.
 */
@Component({
  selector: 'app-edicao-lancamento',
  imports: [ReactiveFormsModule, Icone],
  templateUrl: './edicao-lancamento.html',
  styleUrl: './edicao-lancamento.scss',
})
export class EdicaoLancamento implements OnInit {
  readonly lancamento = input.required<LancamentoDaFila>();
  /** A gravação está no ar; a tela segura as outras ações enquanto isso. */
  readonly salvando = model(false);
  /** Outra ação ou uma recarga da tela está no ar: Salvar espera. */
  readonly ocupado = input(false);
  readonly salvo = output();
  readonly cancelado = output();
  /** O lançamento mudou depois que o formulário abriu; leva o erro para a tela mostrar. */
  readonly desatualizado = output<unknown>();

  private readonly api = inject(AprovacaoApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly relogio = inject(RELOGIO);

  private readonly texto = (validador: (c: AbstractControl) => ValidationErrors | null) =>
    new FormControl('', { nonNullable: true, validators: [validador] });

  protected readonly form = new FormGroup({
    data: this.texto(Validators.required),
    itemOsId: this.texto(Validators.required),
    entrada: this.texto(Validators.required),
    saida: this.texto(saidaValida),
    saidaNoDiaSeguinte: new FormControl(false, { nonNullable: true }),
    atividade: this.texto(atividadeValida),
    justificativa: this.texto(justificativaValida),
  });
  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.value });

  protected readonly hoje = computed(() => this.relogio.hoje());
  private readonly itens = signal<readonly ItemDisponivel[]>([]);
  /** Os outros horários da pessoa no dia escolhido. Sem resposta, a conta sai sem eles: é prévia. */
  private readonly outrosDoDia = signal<readonly Bloco[]>([]);
  private readonly pedidosDia = new Subject<string>();
  protected readonly erroItens = signal(false);
  protected readonly erroServidor = signal<string | null>(null);
  private readonly tentou = signal(false);
  /** A versão dos valores no formulário: a fila pode recarregar embaixo dele com outra. */
  private versao = 0;

  /** O item atual entra sempre, mesmo antes de os outros chegarem. */
  protected readonly opcoes = computed(() => {
    const l = this.lancamento();
    const opcoes = this.itens().map((i) => ({
      id: i.itemOsId,
      rotulo: `${i.os.numero} · ${i.perfil}`,
    }));
    return opcoes.some((o) => o.id === l.itemOsId)
      ? opcoes
      : [{ id: l.itemOsId, rotulo: `${l.os.numero} · ${l.perfil}` }, ...opcoes];
  });

  protected readonly conta = computed(() => {
    const { entrada, saida, saidaNoDiaSeguinte } = this.valores();
    const jornada = calcularJornada(
      entrada ?? '',
      saida ?? '',
      this.outrosDoDia(),
      saidaNoDiaSeguinte,
    );
    return jornada ? contaDaJornada(jornada) : '';
  });

  /** O saldo do item escolhido; no item atual, os minutos do próprio lançamento voltam. */
  protected readonly cabem = computed(() => {
    const item = this.itens().find((i) => i.itemOsId === this.valores().itemOsId);
    if (!item) return null;
    const l = this.lancamento();
    const devolvidos = l.itemOsId === item.itemOsId ? l.minutos : 0;
    return formatarMinutos(Math.max(item.saldoMinutos + devolvidos, 0));
  });

  protected readonly digitados = computed(() =>
    caracteresDaJustificativa(this.valores().justificativa ?? ''),
  );
  protected readonly minimo = JUSTIFICATIVA_MIN;

  constructor() {
    // O erro da saída depende da entrada e do dia: mudou um deles, ela é conferida de novo.
    merge(
      this.form.controls.entrada.valueChanges,
      this.form.controls.saidaNoDiaSeguinte.valueChanges,
    )
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.saida.updateValueAndValidity());
    this.pedidosDia
      .pipe(
        switchMap((data) =>
          data ? this.api.dia(this.lancamento().id, data).pipe(catchError(() => of([]))) : of([]),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((blocos) => this.outrosDoDia.set(blocos));
    this.form.controls.data.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((data) => this.pedidosDia.next(data));
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.erroServidor.set(null));
    afterNextRender(() => this.focar('#edicao-data'));
  }

  ngOnInit(): void {
    const l = this.lancamento();
    this.versao = l.versao;
    this.form.patchValue({
      data: l.data,
      itemOsId: l.itemOsId,
      entrada: l.entrada ?? '',
      saida: l.saida ?? '',
      saidaNoDiaSeguinte: terminaNoDiaSeguinte(l),
      atividade: l.atividade,
    });
    this.carregarItens();
  }

  protected carregarItens(): void {
    this.erroItens.set(false);
    this.api
      .itens(this.lancamento().id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (itens) => this.itens.set(itens),
        error: () => this.erroItens.set(true),
      });
  }

  protected invalido(nome: NomeCampo): boolean {
    const c = this.form.controls[nome];
    return c.invalid && (c.touched || this.tentou());
  }

  protected erroDe(nome: NomeCampo): string | null {
    if (!this.invalido(nome)) return null;
    const c = this.form.controls[nome];
    return nome === 'justificativa' ? mensagemDaJustificativa(c) : mensagemDoCampo(nome, c);
  }

  protected descricao(nome: NomeCampo, ajuda: string | null = null): string | null {
    const ids = [ajuda, this.invalido(nome) ? `erro-edicao-${nome}` : null].filter(Boolean);
    return ids.length ? ids.join(' ') : null;
  }

  protected salvar(): void {
    if (this.salvando() || this.ocupado()) return;
    this.tentou.set(true);
    if (this.form.invalid) {
      this.cdr.detectChanges();
      this.focar('[aria-invalid="true"]');
      return;
    }
    const v = this.form.getRawValue();
    this.erroServidor.set(null);
    this.salvando.set(true);
    this.api
      .editar(this.lancamento().id, {
        ...v,
        atividade: v.atividade.trim(),
        justificativa: v.justificativa.trim(),
        versao: this.versao,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.salvando.set(false);
          this.salvo.emit();
        },
        error: (e: unknown) => {
          this.salvando.set(false);
          if (codigoDeErro(e) === 'AP_ALTERADO_AGORA') {
            this.desatualizado.emit(e);
            return;
          }
          this.erroServidor.set(mensagemDeErro(e));
          // O botão estava desabilitado durante o envio: sem isto, o foco cairia no body.
          this.cdr.detectChanges();
          this.focar('.edicao__erro');
        },
      });
  }

  private focar(seletor: string): void {
    this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus();
  }
}
