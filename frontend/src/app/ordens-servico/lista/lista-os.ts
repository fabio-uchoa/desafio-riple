import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { mensagemDeErro } from '../../erro-api';
import { formatarHoras } from '../../formatacao';
import { OrdensServicoApi, ResumoOs, SituacaoOs } from '../ordens-servico.api';

const ROTULOS: Record<SituacaoOs, string> = {
  ativa: 'Ativa',
  suspensa: 'Suspensa',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
};

interface LinhaOs {
  os: ResumoOs;
  situacao: string;
  saldo: string;
  descricaoRegua: string;
  larguraSaldo: string;
}

@Component({
  selector: 'app-lista-os',
  imports: [RouterLink],
  styleUrl: './lista-os.scss',
  templateUrl: './lista-os.html',
})
export class ListaOs {
  private readonly api = inject(OrdensServicoApi);

  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  private readonly ordens = signal<ResumoOs[]>([]);

  protected readonly linhas = computed<LinhaOs[]>(() =>
    this.ordens().map((os) => {
      const saldo = formatarHoras(os.saldoHoras);
      const total = formatarHoras(os.horasTotais);
      // Só para desenhar a régua: o dado exibido vem sempre do texto decimal.
      const totalNumero = Number(os.horasTotais);
      const razao = totalNumero > 0 ? Math.min(Math.max(Number(os.saldoHoras) / totalNumero, 0), 1) : 0;
      return {
        os,
        situacao: ROTULOS[os.situacao],
        saldo,
        descricaoRegua: `Saldo de ${saldo} de ${total}`,
        larguraSaldo: `${Number((razao * 100).toFixed(4))}%`,
      };
    }),
  );

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    this.api.listar().subscribe({
      next: (ordens) => {
        this.ordens.set(ordens);
        this.carregando.set(false);
      },
      error: (e: unknown) => {
        this.erro.set(mensagemDeErro(e));
        this.carregando.set(false);
      },
    });
  }
}
