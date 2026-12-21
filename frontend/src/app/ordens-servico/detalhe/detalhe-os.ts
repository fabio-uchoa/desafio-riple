import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { mensagemDeErro } from '../../erro-api';
import { formatarData, formatarHoras, formatarReais } from '../../formatacao';
import { DetalheOs, OrdensServicoApi, PessoaElegivel, SituacaoOs } from '../ordens-servico.api';
import { larguraDoSaldo, ROTULOS_SITUACAO } from '../situacao-os';

type Confirmavel = 'cancelar' | 'concluir';

const IDS_BOTOES: Record<Confirmavel, string> = {
  cancelar: 'acao-cancelar',
  concluir: 'acao-concluir',
};

@Component({
  selector: 'app-detalhe-os',
  imports: [RouterLink],
  styleUrl: './detalhe-os.scss',
  templateUrl: './detalhe-os.html',
})
export class DetalheDaOs {
  private readonly api = inject(OrdensServicoApi);
  private readonly rota = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly formatarData = formatarData;
  protected readonly formatarHoras = formatarHoras;
  protected readonly formatarReais = formatarReais;

  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  protected readonly os = signal<DetalheOs | null>(null);
  private readonly elegiveis = signal<PessoaElegivel[]>([]);

  protected readonly ocupado = signal(false);
  protected readonly erroSituacao = signal<string | null>(null);
  protected readonly confirmando = signal<Confirmavel | null>(null);
  protected readonly escolhas = signal<Record<string, string>>({});
  protected readonly errosAlocacao = signal<Record<string, string>>({});

  private carga: Subscription | null = null;
  private idAtual = '';

  protected readonly editavel = computed(() => {
    const situacao = this.os()?.situacao;
    return situacao === 'ativa' || situacao === 'suspensa';
  });

  protected readonly quadro = computed(() => {
    const os = this.os();
    if (!os) return null;
    const saldo = formatarHoras(os.saldoHoras);
    const total = formatarHoras(os.horasTotais);
    return {
      saldo,
      total,
      consumidas: formatarHoras(os.horasConsumidas),
      descricaoRegua: `Saldo de ${saldo} de ${total}`,
      larguraSaldo: larguraDoSaldo(os.saldoHoras, os.horasTotais),
    };
  });

  protected readonly rotuloSituacao = computed(() => {
    const situacao = this.os()?.situacao;
    return situacao ? ROTULOS_SITUACAO[situacao] : '';
  });

  protected readonly pergunta = computed(() => {
    const numero = this.os()?.numero ?? '';
    switch (this.confirmando()) {
      case 'cancelar':
        return `Cancelar a OS ${numero}? O valor volta para a ESP.`;
      case 'concluir':
        return `Concluir a OS ${numero}? Depois de concluída, ela não pode mais ser editada nem receber pessoas.`;
      default:
        return '';
    }
  });

  constructor() {
    this.rota.paramMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((params) => {
      this.carregarInicial(params.get('id') ?? '');
    });
  }

  private carregarInicial(id: string): void {
    this.carga?.unsubscribe();
    this.idAtual = id;
    this.os.set(null);
    this.elegiveis.set([]);
    this.confirmando.set(null);
    this.erroSituacao.set(null);
    this.escolhas.set({});
    this.errosAlocacao.set({});
    this.carregando.set(true);
    this.erro.set(null);
    this.carga = this.api.detalhar(id).subscribe({
      next: (os) => {
        this.os.set(os);
        this.carregando.set(false);
        if (os.situacao === 'ativa' || os.situacao === 'suspensa') {
          this.carga = this.api.pessoasElegiveis(id).subscribe({
            next: (pessoas) => this.elegiveis.set(pessoas),
            error: (e: unknown) => this.erroSituacao.set(mensagemDeErro(e)),
          });
        }
      },
      error: (e: unknown) => {
        this.erro.set(mensagemDeErro(e));
        this.carregando.set(false);
      },
    });
  }

  protected tentarDeNovo(): void {
    this.carregarInicial(this.idAtual);
  }

  /** Relê o detalhe do servidor, sem trocar a tela por esqueleto. */
  private recarregar(aoTerminar?: () => void): void {
    this.api.detalhar(this.idAtual).subscribe({
      next: (os) => {
        this.os.set(os);
        this.ocupado.set(false);
        aoTerminar?.();
      },
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.erroSituacao.set(mensagemDeErro(e));
      },
    });
  }

  protected elegiveisDoItem(itemId: string): PessoaElegivel[] {
    const item = this.os()?.itens.find((i) => i.id === itemId);
    const ja = new Set(item?.alocados.map((a) => a.pessoaId));
    return this.elegiveis().filter((p) => !ja.has(p.id));
  }

  protected mudarSituacao(situacao: SituacaoOs): void {
    this.erroSituacao.set(null);
    this.ocupado.set(true);
    const confirmado = this.confirmando();
    this.api.mudarSituacao(this.idAtual, situacao).subscribe({
      next: () => {
        this.confirmando.set(null);
        this.recarregar(() => {
          const alvo = confirmado ? this.host.nativeElement.querySelector(`#${IDS_BOTOES[confirmado]}`) : null;
          this.focarDepois(alvo ? `#${IDS_BOTOES[confirmado!]}` : 'h1');
        });
      },
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.erroSituacao.set(mensagemDeErro(e));
      },
    });
  }

  protected pedirConfirmacao(qual: Confirmavel): void {
    this.erroSituacao.set(null);
    this.confirmando.set(qual);
    this.focarDepois('.confirmacao');
  }

  protected voltarDaConfirmacao(): void {
    const qual = this.confirmando();
    this.confirmando.set(null);
    if (qual) this.focarDepois(`#${IDS_BOTOES[qual]}`);
  }

  protected escolher(itemId: string, pessoaId: string): void {
    this.escolhas.update((e) => ({ ...e, [itemId]: pessoaId }));
  }

  protected alocar(itemId: string): void {
    const pessoaId = this.escolhas()[itemId];
    if (!pessoaId) return;
    this.errosAlocacao.update((e) => ({ ...e, [itemId]: '' }));
    this.ocupado.set(true);
    this.api.alocar(this.idAtual, itemId, pessoaId).subscribe({
      next: () => {
        this.escolhas.update((e) => ({ ...e, [itemId]: '' }));
        this.recarregar();
      },
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.errosAlocacao.update((erros) => ({ ...erros, [itemId]: mensagemDeErro(e) }));
      },
    });
  }

  protected remover(itemId: string, pessoaId: string): void {
    this.errosAlocacao.update((e) => ({ ...e, [itemId]: '' }));
    this.ocupado.set(true);
    this.api.desalocar(this.idAtual, itemId, pessoaId).subscribe({
      next: () => this.recarregar(),
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.errosAlocacao.update((erros) => ({ ...erros, [itemId]: mensagemDeErro(e) }));
      },
    });
  }

  private focarDepois(seletor: string): void {
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus(),
      { injector: this.injector },
    );
  }
}
