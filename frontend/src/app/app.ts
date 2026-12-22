import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { formatarData } from './formatacao';
import { RELOGIO } from './ordens-servico/situacao-os';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  selector: 'app-root',
  templateUrl: './app.html',
  host: { class: 'aplicacao' },
})
export class App {
  private readonly relogio = inject(RELOGIO);
  /** Data de hoje (`YYYY-MM-DD`), mostrada no pé do casco como referência do prazo. Vira à meia-noite. */
  protected readonly hoje = computed(() => this.relogio.hoje());
  protected readonly hojeExibido = computed(() => formatarData(this.hoje()));
}
