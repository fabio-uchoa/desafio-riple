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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { mensagemDeErro } from '../../erro-api';
import { formatarData, formatarHoras, formatarReais } from '../../formatacao';
import { DetalheOs, OrdensServicoApi, PessoaElegivel, SituacaoOs } from '../ordens-servico.api';
import { exibicaoDoSaldo, ROTULOS_SITUACAO } from '../situacao-os';

type Confirmavel = 'cancelar' | 'concluir';

const IDS_BOTOES: Record<Confirmavel, string> = {
  cancelar: 'acao-cancelar',
  concluir: 'acao-concluir',
};

/** Id do botão Remover de uma pessoa num item; usado para devolver o foco. */
export function idBotaoRemover(itemId: string, pessoaId: string): string {
  return `remover-${itemId}-${pessoaId}`;
}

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
  protected readonly idBotaoRemover = idBotaoRemover;

  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  protected readonly os = signal<DetalheOs | null>(null);
  private readonly elegiveis = signal<PessoaElegivel[]>([]);
  protected readonly elegiveisCarregando = signal(false);
  protected readonly erroElegiveis = signal<string | null>(null);

  protected readonly ocupado = signal(false);
  protected readonly erroSituacao = signal<string | null>(null);
  protected readonly confirmando = signal<Confirmavel | null>(null);
  protected readonly escolhas = signal<Record<string, string>>({});
  protected readonly errosAlocacao = signal<Record<string, string>>({});

  private carga: Subscription | null = null;
  /** Requisições em andamento da OS atual; todas são canceladas ao trocar de OS. */
  private acoes = new Subscription();
  private idAtual = '';

  protected readonly editavel = computed(() => {
    const situacao = this.os()?.situacao;
    return situacao === 'ativa' || situacao === 'suspensa';
  });

  protected readonly quadro = computed(() => {
    const os = this.os();
    if (!os) return null;
    return {
      ...exibicaoDoSaldo(os.situacao, os.saldoHoras, os.horasTotais),
      total: formatarHoras(os.horasTotais),
      consumidas: formatarHoras(os.horasConsumidas),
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
        return `Concluir a OS ${numero}? Depois de concluída, ela não pode mais ser editada nem receber pessoas. O valor continua reservado na ESP.`;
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
    this.acoes.unsubscribe();
    this.acoes = new Subscription();
    this.ocupado.set(false);
    this.idAtual = id;
    this.os.set(null);
    this.elegiveis.set([]);
    this.elegiveisCarregando.set(false);
    this.erroElegiveis.set(null);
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
          this.elegiveisCarregando.set(true);
          this.carga = this.api.pessoasElegiveis(id).subscribe({
            next: (pessoas) => {
              this.elegiveis.set(pessoas);
              this.elegiveisCarregando.set(false);
            },
            error: (e: unknown) => {
              this.erroElegiveis.set(mensagemDeErro(e));
              this.elegiveisCarregando.set(false);
            },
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
    const id = this.idAtual;
    this.acoes.add(
      this.api.detalhar(id).subscribe({
        next: (os) => {
          if (id !== this.idAtual) return;
          this.os.set(os);
          this.ocupado.set(false);
          this.erroSituacao.set(null);
          this.errosAlocacao.set({});
          aoTerminar?.();
        },
        error: (e: unknown) => {
          if (id !== this.idAtual) return;
          this.ocupado.set(false);
          this.erroSituacao.set(mensagemDeErro(e));
        },
      }),
    );
  }

  protected elegiveisDoItem(itemId: string): PessoaElegivel[] {
    const item = this.os()?.itens.find((i) => i.id === itemId);
    const ja = new Set(item?.alocados.map((a) => a.pessoaId));
    return this.elegiveis().filter((p) => !ja.has(p.id));
  }

  protected mudarSituacao(situacao: SituacaoOs): void {
    if (this.ocupado()) return;
    const id = this.idAtual;
    this.erroSituacao.set(null);
    this.ocupado.set(true);
    const confirmado = this.confirmando();
    this.acoes.add(
      this.api.mudarSituacao(id, situacao).subscribe({
        next: () => {
          if (id !== this.idAtual) return;
          this.confirmando.set(null);
          this.recarregar(() => {
            // Decide depois de renderizar: o botão de origem pode ter sumido (OS final).
            this.focarDepois(confirmado ? [`#${IDS_BOTOES[confirmado]}`, 'h1'] : ['h1']);
          });
        },
        error: (e: unknown) => {
          if (id !== this.idAtual) return;
          this.ocupado.set(false);
          this.erroSituacao.set(mensagemDeErro(e));
        },
      }),
    );
  }

  protected pedirConfirmacao(qual: Confirmavel): void {
    this.erroSituacao.set(null);
    this.confirmando.set(qual);
    this.focarDepois(['.confirmacao']);
  }

  protected voltarDaConfirmacao(): void {
    const qual = this.confirmando();
    this.confirmando.set(null);
    if (qual) this.focarDepois([`#${IDS_BOTOES[qual]}`]);
  }

  protected escolher(itemId: string, pessoaId: string): void {
    this.escolhas.update((e) => ({ ...e, [itemId]: pessoaId }));
  }

  protected alocar(itemId: string): void {
    const pessoaId = this.escolhas()[itemId];
    if (!pessoaId || this.ocupado()) return;
    const id = this.idAtual;
    this.errosAlocacao.update((e) => ({ ...e, [itemId]: '' }));
    this.ocupado.set(true);
    this.acoes.add(
      this.api.alocar(id, itemId, pessoaId).subscribe({
        next: () => {
          if (id !== this.idAtual) return;
          this.escolhas.update((e) => ({ ...e, [itemId]: '' }));
          this.recarregar(() => this.focarDepois([`#pessoa-${itemId}`, 'h1']));
        },
        error: (e: unknown) => {
          if (id !== this.idAtual) return;
          this.ocupado.set(false);
          this.errosAlocacao.update((erros) => ({ ...erros, [itemId]: mensagemDeErro(e) }));
        },
      }),
    );
  }

  protected remover(itemId: string, pessoaId: string): void {
    if (this.ocupado()) return;
    const id = this.idAtual;
    // O alvo do foco é decidido antes: a próxima pessoa da célula, se houver.
    const alocados = this.os()?.itens.find((i) => i.id === itemId)?.alocados ?? [];
    const posicao = alocados.findIndex((a) => a.pessoaId === pessoaId);
    const proxima = posicao >= 0 ? alocados[posicao + 1] : undefined;
    this.errosAlocacao.update((e) => ({ ...e, [itemId]: '' }));
    this.ocupado.set(true);
    this.acoes.add(
      this.api.desalocar(id, itemId, pessoaId).subscribe({
        next: () => {
          if (id !== this.idAtual) return;
          this.recarregar(() =>
            this.focarDepois([
              ...(proxima ? [`#${idBotaoRemover(itemId, proxima.pessoaId)}`] : []),
              `#pessoa-${itemId}`,
              'h1',
            ]),
          );
        },
        error: (e: unknown) => {
          if (id !== this.idAtual) return;
          this.ocupado.set(false);
          this.errosAlocacao.update((erros) => ({ ...erros, [itemId]: mensagemDeErro(e) }));
        },
      }),
    );
  }

  /** Foca o primeiro seletor que existir depois da próxima renderização. */
  private focarDepois(seletores: string[]): void {
    afterNextRender(
      () => {
        for (const seletor of seletores) {
          const alvo = this.host.nativeElement.querySelector<HTMLElement>(seletor);
          if (alvo) {
            alvo.focus();
            return;
          }
        }
      },
      { injector: this.injector },
    );
  }
}
