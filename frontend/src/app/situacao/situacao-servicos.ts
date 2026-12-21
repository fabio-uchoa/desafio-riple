import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { HealthService, Situacao } from '../health.service';

@Component({
  selector: 'app-situacao-servicos',
  styleUrl: './situacao-servicos.scss',
  templateUrl: './situacao-servicos.html',
})
export class SituacaoServicos {
  protected readonly status = toSignal(inject(HealthService).verificar());

  protected rotulo(situacao: Situacao): string {
    return situacao === 'ok' ? 'Funcionando' : 'Indisponível';
  }
}
