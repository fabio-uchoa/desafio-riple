import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, Subject, switchMap } from 'rxjs';
import { mensagemDeErro } from '../erro-api';
import { formatarData } from '../formatacao';
import { Icone } from '../icone';
import {
  JUSTIFICATIVA_MIN,
  caracteresDaJustificativa,
  justificativaValida,
  mensagemDaJustificativa,
} from '../justificativa';
import { comErro } from './consulta';
import { DatasDoPeriodo, PeriodoCadastrado, PeriodosApi } from './periodos.api';

type Acao = 'editar' | 'excluir' | 'fechar' | 'reabrir' | 'historico';

/** O período seguinte ao último: começa no dia depois dele e dura um mês. */
export function proximoPeriodo(ultimo: PeriodoCadastrado | undefined): DatasDoPeriodo {
  if (!ultimo) return { inicio: '', fim: '' };
  const [ano, mes, dia] = ultimo.fim.split('-').map(Number);
  const texto = (d: Date) => d.toISOString().slice(0, 10);
  const inicio = new Date(Date.UTC(ano, mes - 1, dia + 1));
  const fim = new Date(
    Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + 1, inicio.getUTCDate() - 1),
  );
  return { inicio: texto(inicio), fim: texto(fim) };
}

/** O fim no mesmo dia do início ou depois. */
function fimValido(c: AbstractControl<string>): ValidationErrors | null {
  if (!c.value) return { required: true };
  const inicio: unknown = c.parent?.get('inicio')?.value;
  return typeof inicio === 'string' && inicio && c.value < inicio ? { ordem: true } : null;
}

const plural = (n: number, uma: string, varias: string) =>
  n === 1 ? `1 ${uma}` : `${n} ${varias}`;

/**
 * Tela "Períodos", só do administrador: cria, edita e exclui os períodos de apontamento, fecha um
 * período inteiro e o reabre com justificativa. Com o período fechado, nenhuma OS dele fecha nem
 * reabre. Quem decide o que pode é o servidor; depois de cada ação a lista é pedida de novo.
 */
@Component({
  selector: 'app-periodos',
  imports: [ReactiveFormsModule, RouterLink, NgTemplateOutlet, Icone],
  templateUrl: './periodos.html',
  styleUrls: ['./fechamento.scss', './periodos.scss'],
})
export class Periodos {
  private readonly api = inject(PeriodosApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  private readonly periodos = signal<readonly PeriodoCadastrado[] | null>(null);
  protected readonly carregou = computed(() => this.periodos() !== null);
  protected readonly erroCarga = signal<string | null>(null);
  private readonly recarregando = signal(true);
  private readonly cargas = new Subject<void>();

  protected readonly criando = signal(false);
  /** O que está aberto embaixo de uma linha; um de cada vez. */
  protected readonly aberta = signal<{ id: string; acao: Acao } | null>(null);
  protected readonly enviando = signal(false);
  protected readonly ocupado = computed(() => this.enviando() || this.recarregando());
  protected readonly erroAcao = signal<string | null>(null);
  /** Resultado curto da última ação, lido pela região de status. */
  protected readonly status = signal('');

  protected readonly datas = new FormGroup({
    inicio: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    fim: new FormControl('', { nonNullable: true, validators: [fimValido] }),
  });
  protected readonly justificativa = new FormControl('', {
    nonNullable: true,
    validators: [justificativaValida],
  });
  private readonly textoDigitado = toSignal(this.justificativa.valueChanges, { initialValue: '' });
  protected readonly digitados = computed(() => caracteresDaJustificativa(this.textoDigitado()));
  protected readonly minimo = JUSTIFICATIVA_MIN;

  protected readonly linhas = computed(() =>
    (this.periodos() ?? []).map((p) => ({
      p,
      datas: `${formatarData(p.inicio)} a ${formatarData(p.fim)}`,
      situacao: p.fechamento ? 'Fechado' : p.terminou ? 'Aberto' : 'Em andamento',
      detalhe: p.fechamento
        ? `por ${p.fechamento.por} em ${formatarData(p.fechamento.em)}`
        : p.terminou
          ? null
          : `fecha depois de ${formatarData(p.fim)}`,
      semTermo:
        p.semTermo > 0 ? plural(p.semTermo, 'sem termo assinado', 'sem termo assinado') : null,
      falta: p.aFaturar.length === 0 ? null : p.aFaturar.join(', '),
      podeMudar: !p.usado,
      podeFechar: !p.fechamento && p.terminou && p.aFaturar.length === 0,
      historico: p.historico.map((h) => ({
        id: h.id,
        texto:
          `Fechado por ${h.fechadoPor} em ${formatarData(h.fechadoEm)}. ` +
          `Reaberto por ${h.reabertoPor} em ${formatarData(h.reabertoEm)}: “${h.justificativa}”`,
      })),
    })),
  );

  constructor() {
    this.cargas
      .pipe(
        switchMap(() => comErro(this.api.listar())),
        takeUntilDestroyed(),
      )
      .subscribe(({ dados, erro }) => {
        this.recarregando.set(false);
        this.erroCarga.set(erro);
        if (dados) this.periodos.set(dados);
      });
    // O erro do fim depende do início: mudou um, o outro é conferido de novo.
    this.datas.controls.inicio.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.datas.controls.fim.updateValueAndValidity());
    this.recarregar();
  }

  protected recarregar(): void {
    this.erroCarga.set(null);
    this.recarregando.set(true);
    this.cargas.next();
  }

  // ---- abrir e fechar os formulários ----

  protected estaAberta(id: string, acao: Acao): boolean {
    const a = this.aberta();
    return a?.id === id && a.acao === acao;
  }

  protected abrirCriacao(): void {
    if (this.ocupado()) return;
    this.recolher();
    this.datas.reset(proximoPeriodo(this.periodos()?.[0]));
    this.criando.set(true);
    this.focarDepois('#periodo-inicio');
  }

  protected abrir(p: PeriodoCadastrado, acao: Acao): void {
    if (this.ocupado()) return;
    if (this.estaAberta(p.id, acao)) {
      this.desistir();
      return;
    }
    this.recolher();
    if (acao === 'editar') this.datas.reset({ inicio: p.inicio, fim: p.fim });
    this.aberta.set({ id: p.id, acao });
    if (acao === 'editar') this.focarDepois('#periodo-inicio');
    else if (acao === 'reabrir') this.focarDepois('#justificativa');
    else if (acao !== 'historico') this.focarDepois('.confirmacao');
  }

  /** Fecha o que está aberto e devolve o foco ao botão que abriu. */
  protected desistir(): void {
    const a = this.aberta();
    const botao = a ? `#${a.acao}-${a.id}` : '#criar-periodo';
    this.recolher();
    this.focarDepois(botao);
  }

  private recolher(): void {
    this.criando.set(false);
    this.aberta.set(null);
    this.erroAcao.set(null);
    this.status.set('');
    this.justificativa.reset();
  }

  // ---- erros dos campos ----

  protected erroDaData(nome: 'inicio' | 'fim'): string | null {
    const c = this.datas.controls[nome];
    if (c.valid || !c.touched) return null;
    if (c.hasError('ordem')) return 'O fim não pode ser antes do início.';
    return nome === 'inicio' ? 'Informe o início.' : 'Informe o fim.';
  }

  protected erroDaJustificativa(): string | null {
    const c = this.justificativa;
    return c.invalid && c.touched ? mensagemDaJustificativa(c) : null;
  }

  // ---- ações ----

  /** Criar, sem período, ou mudar as datas do que está aberto. */
  protected salvarDatas(p: PeriodoCadastrado | null): void {
    if (this.ocupado()) return;
    this.datas.markAllAsTouched();
    if (this.datas.invalid) {
      this.focarDepois('[aria-invalid="true"]');
      return;
    }
    const datas = this.datas.getRawValue();
    const quais = `${formatarData(datas.inicio)} a ${formatarData(datas.fim)}`;
    if (p) this.enviar(this.api.editar(p.id, datas), `Período alterado: ${quais}.`);
    else this.enviar(this.api.criar(datas), `Período criado: ${quais}.`);
  }

  protected excluir(p: PeriodoCadastrado): void {
    this.enviar(this.api.excluir(p.id), `Período de ${p.nome} excluído.`);
  }

  protected fechar(p: PeriodoCadastrado): void {
    this.enviar(this.api.fechar(p.id), `Período de ${p.nome} fechado.`);
  }

  protected reabrir(p: PeriodoCadastrado): void {
    if (this.ocupado() || !p.fechamento) return;
    this.justificativa.markAsTouched();
    if (this.justificativa.invalid) {
      this.focarDepois('#justificativa');
      return;
    }
    const corpo = {
      fechamentoId: p.fechamento.id,
      justificativa: this.justificativa.value.trim(),
    };
    this.enviar(this.api.reabrir(p.id, corpo), `Período de ${p.nome} reaberto.`);
  }

  /** Com erro, o formulário fica aberto com o que foi preenchido, e a lista é pedida de novo. */
  private enviar(pedido: Observable<unknown>, sucesso: string): void {
    if (this.ocupado()) return;
    this.erroAcao.set(null);
    this.status.set('');
    this.enviando.set(true);
    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.enviando.set(false);
        this.recolher();
        this.status.set(sucesso);
        this.recarregar();
        this.focarDepois('#titulo-periodos');
      },
      error: (e: unknown) => {
        this.enviando.set(false);
        this.erroAcao.set(mensagemDeErro(e));
        this.recarregar();
        this.focarDepois('.fechamento__erro');
      },
    });
  }

  private focarDepois(seletor: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus(), {
      injector: this.injector,
    });
  }
}
