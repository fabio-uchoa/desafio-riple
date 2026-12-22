import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  catchError,
  combineLatest,
  distinctUntilChanged,
  map,
  of,
  startWith,
  Subject,
  switchMap,
} from 'rxjs';
import { mensagemDeErro } from '../../erro-api';
import { formatarData, formatarHoras } from '../../formatacao';
import { Icone } from '../../icone';
import { OrdensServicoApi, OsAlocada as DadosDaOs } from '../../ordens-servico/ordens-servico.api';
import {
  exibicaoDoSaldo,
  percentualInteiro,
  prazoDecorrido,
  RELOGIO,
  ROTULOS_SITUACAO,
} from '../../ordens-servico/situacao-os';

type Estado =
  | { tipo: 'carregando' }
  | { tipo: 'erro'; mensagem: string; naoEncontrada: boolean }
  | { tipo: 'pronta'; os: DadosDaOs };

const CARREGANDO: Estado = { tipo: 'carregando' };

/** A OS para quem lança horas nela, aberta a partir do lançamento: só os itens da pessoa. */
@Component({
  selector: 'app-os-alocada',
  imports: [RouterLink, Icone],
  styleUrl: './os-alocada.scss',
  templateUrl: './os-alocada.html',
})
export class OsAlocada {
  private readonly api = inject(OrdensServicoApi);
  private readonly relogio = inject(RELOGIO);
  private readonly rota = inject(ActivatedRoute);
  private readonly recarregar = new Subject<void>();

  protected readonly estado = signal<Estado>(CARREGANDO);
  protected readonly erro = computed(() => {
    const e = this.estado();
    return e.tipo === 'erro' ? e : null;
  });

  protected readonly os = computed(() => {
    const e = this.estado();
    if (e.tipo !== 'pronta') return null;
    const { os } = e;
    const prazo = prazoDecorrido(os.vigenciaInicio, os.vigenciaFim, this.relogio.hoje());
    return {
      numero: os.numero,
      situacao: os.situacao,
      rotuloSituacao: ROTULOS_SITUACAO[os.situacao],
      projeto: `${os.projeto.codigo} ${os.projeto.nome}`,
      vigencia: `${formatarData(os.vigenciaInicio)} a ${formatarData(os.vigenciaFim)}`,
      prazo: `${prazo.percentual}% do prazo decorrido`,
      itens: os.itens.map((i) => ({
        id: i.id,
        perfil: i.perfil,
        horas: formatarHoras(i.horas),
        consumidas: formatarHoras(i.horasConsumidas),
        percentual: `${percentualInteiro(i.horasConsumidas, i.horas)}%`,
        saldo: exibicaoDoSaldo(os.situacao, i.saldoHoras, i.horas).saldo,
      })),
    };
  });

  constructor() {
    const id = this.rota.paramMap.pipe(
      map((p) => p.get('id') ?? ''),
      distinctUntilChanged(),
    );
    combineLatest([id, this.recarregar.pipe(startWith(undefined))])
      .pipe(
        switchMap(([osId]) =>
          this.api.detalharAlocada(osId).pipe(
            map((os): Estado => ({ tipo: 'pronta', os })),
            catchError((e: unknown) =>
              of<Estado>({
                tipo: 'erro',
                mensagem: mensagemDeErro(e),
                naoEncontrada: e instanceof HttpErrorResponse && [400, 404].includes(e.status),
              }),
            ),
            startWith(CARREGANDO),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((estado) => this.estado.set(estado));
  }

  protected tentarDeNovo(): void {
    this.recarregar.next();
  }
}
