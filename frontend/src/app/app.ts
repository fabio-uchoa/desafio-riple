import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { formatarData } from './formatacao';
import { HOJE } from './ordens-servico/situacao-os';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  selector: 'app-root',
  templateUrl: './app.html',
  host: { class: 'aplicacao' },
})
export class App {
  /** Data de hoje (`YYYY-MM-DD`), mostrada no pé do casco como referência do prazo. */
  protected readonly hoje = inject(HOJE);
  protected readonly hojeExibido = formatarData(this.hoje);
}
