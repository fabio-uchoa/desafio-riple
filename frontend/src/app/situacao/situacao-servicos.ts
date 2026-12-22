import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { HealthService, SituacaoBanco } from '../health.service';

interface Servico {
  nome: string;
  situacao: SituacaoBanco;
}

const ROTULOS: Record<SituacaoBanco, string> = {
  ok: 'Respondendo',
  indisponivel: 'Fora do ar',
  desconhecido: 'Desconhecido',
};

const HORA = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

@Component({
  selector: 'app-situacao-servicos',
  styleUrl: './situacao-servicos.scss',
  templateUrl: './situacao-servicos.html',
})
export class SituacaoServicos {
  /** A resposta e a hora em que ela chegou (a tela consulta uma vez, ao abrir). */
  private readonly consulta = toSignal(
    inject(HealthService)
      .verificar()
      .pipe(map((status) => ({ status, em: new Date() }))),
  );

  protected readonly servicos = computed<Servico[] | null>(() => {
    const c = this.consulta();
    if (!c) return null;
    return [
      { nome: 'API', situacao: c.status.api },
      { nome: 'Banco de dados', situacao: c.status.banco },
    ];
  });

  /** Sem resposta da API, a tela diz por que não sabe do banco. */
  protected readonly bancoDesconhecido = computed(
    () => this.consulta()?.status.banco === 'desconhecido',
  );

  protected readonly consultadoEm = computed(() => {
    const em = this.consulta()?.em;
    return em ? { iso: em.toISOString(), hora: HORA.format(em) } : null;
  });

  protected rotulo(situacao: SituacaoBanco): string {
    return ROTULOS[situacao];
  }
}
