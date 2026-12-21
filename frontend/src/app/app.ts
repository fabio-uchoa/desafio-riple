import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterOutlet } from '@angular/router';
import { HealthService, Situacao } from './health.service';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly status = toSignal(inject(HealthService).verificar());

  protected rotulo(situacao: Situacao): string {
    return situacao === 'ok' ? 'Funcionando' : 'Indisponível';
  }
}
