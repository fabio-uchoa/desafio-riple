import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { mensagemDeErro } from '../../erro-api';
import { formatarHoras } from '../../formatacao';
import { OrdensServicoApi, ResumoOs } from '../ordens-servico.api';
import { larguraDoSaldo, ROTULOS_SITUACAO } from '../situacao-os';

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
      return {
        os,
        situacao: ROTULOS_SITUACAO[os.situacao],
        saldo,
        descricaoRegua: `Saldo de ${saldo} de ${total}`,
        larguraSaldo: larguraDoSaldo(os.saldoHoras, os.horasTotais),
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
