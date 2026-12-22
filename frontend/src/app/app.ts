import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { catchError, combineLatest, filter, of, startWith, switchMap } from 'rxjs';
import { formatarData } from './formatacao';
import { OrdensServicoApi } from './ordens-servico/ordens-servico.api';
import { PerfilAtual } from './perfis/perfil-atual';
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
  protected readonly perfil = inject(PerfilAtual);
  /** Data de hoje (`YYYY-MM-DD`), mostrada no pé do casco como referência do prazo. Vira à meia-noite. */
  protected readonly hoje = computed(() => this.relogio.hoje());
  protected readonly hojeExibido = computed(() => formatarData(this.hoje()));
  /**
   * Quantas OS existem, ao lado de "Ordens de serviço" no menu. Recontada a cada navegação, que é
   * quando uma OS nova pode ter surgido (criar leva ao detalhe). Sem resposta da API, o número some.
   */
  protected readonly totalOs = signal<number | null>(null);

  /** Papel de quem age; sem pessoa carregada, o menu mostra só o que a DN-15 mantém aberto. */
  protected readonly papel = computed(() => this.perfil.atual()?.papel ?? null);

  constructor() {
    void this.perfil.garantirCarregado();
    // A contagem só interessa ao gestor: refaz a cada navegação e quando a pessoa muda.
    combineLatest([
      this.router.events.pipe(
        filter((e) => e instanceof NavigationEnd),
        startWith(null),
      ),
      toObservable(this.papel),
    ])
      .pipe(
        switchMap(([, papel]) =>
          papel === 'gestor' ? this.api.listar().pipe(catchError(() => of(null))) : of(null),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((lista) => this.totalOs.set(lista ? lista.length : null));
  }

  /** Trocar a pessoa leva ao início do papel novo. */
  protected trocarPessoa(id: string): void {
    this.perfil.escolher(id);
    const papel = this.perfil.atual()?.papel;
    if (papel) void this.router.navigateByUrl(this.perfil.inicioDoPapel(papel));
  }

  /** Curto, para o nome e o papel caberem no seletor fechado, na largura do casco. */
  protected rotuloPapel(papel: string): string {
    return papel === 'gestor' ? 'gestor' : 'alocada';
  }
}
