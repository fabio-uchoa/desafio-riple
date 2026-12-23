import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { catchError, filter, of, startWith, switchMap } from 'rxjs';
import { Sessao } from './acesso/sessao';
import { formatarData } from './formatacao';
import { OrdensServicoApi } from './ordens-servico/ordens-servico.api';
import { RELOGIO } from './ordens-servico/situacao-os';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  selector: 'app-root',
  templateUrl: './app.html',
  host: { class: 'aplicacao' },
})
export class App {
  private readonly relogio = inject(RELOGIO);
  private readonly api = inject(OrdensServicoApi);
  private readonly router = inject(Router);
  protected readonly sessao = inject(Sessao);
  protected readonly consultaOs = computed(() => this.sessao.pode('os:consultar_todas'));
  protected readonly lancaHoras = computed(() => this.sessao.pode('apontamento:lancar'));
  protected readonly aprovaHoras = computed(() => this.sessao.pode('apontamento:aprovar'));
  protected readonly fechaPeriodo = computed(() => this.sessao.pode('periodo:fechar'));
  protected readonly administraPeriodos = computed(() => this.sessao.pode('periodo:administrar'));
  protected readonly acompanhaPeriodos = computed(() =>
    this.sessao.pode('periodo:consultar_fornecedor'),
  );
  /** Data de hoje (`YYYY-MM-DD`), mostrada no pé do casco como referência do prazo. Vira à meia-noite. */
  protected readonly hoje = computed(() => this.relogio.hoje());
  protected readonly hojeExibido = computed(() => formatarData(this.hoje()));
  /**
   * Quantas OS existem, ao lado de "Ordens de serviço" no menu. Recontada a cada navegação, que é
   * quando uma OS nova pode ter surgido (criar leva ao detalhe). Sem resposta da API, sem sessão ou sem
   * permissão, o número some.
   */
  protected readonly totalOs = signal<number | null>(null);

  protected readonly saindo = signal(false);
  /** Vale só para a conta que tentou sair: se a conta muda, o aviso some. */
  protected readonly erroAoSair = linkedSignal({
    source: this.sessao.usuario,
    computation: () => false,
  });

  constructor() {
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        startWith(null),
        switchMap(() =>
          this.consultaOs() ? this.api.listar().pipe(catchError(() => of(null))) : of(null),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((lista) => this.totalOs.set(lista ? lista.length : null));
  }

  protected sair(): void {
    if (this.saindo()) return;
    this.saindo.set(true);
    this.erroAoSair.set(false);
    this.sessao.sair().subscribe({
      next: () => {
        this.saindo.set(false);
        void this.router.navigateByUrl('/entrar');
      },
      error: () => {
        this.saindo.set(false);
        this.erroAoSair.set(true);
      },
    });
  }
}
