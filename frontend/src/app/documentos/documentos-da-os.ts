import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, combineLatest, startWith, switchMap } from 'rxjs';
import { mensagemDeErro } from '../erro-api';
import { comErro } from '../fechamento/consulta';
import { formatarData, formatarMinutos, formatarReais } from '../formatacao';
import { Icone } from '../icone';
import { BaixarPdf } from './baixar-pdf';
import { Documentos, DocumentosApi, Termo, arquivosDaOs } from './documentos.api';
import { FormularioTermo } from './formulario-termo';

const exibirTermo = (t: Termo) => ({
  tipo: t.tipo === 'total' ? 'Total' : 'Parcial',
  emissao: formatarData(t.dataEmissao),
  entrega: formatarData(t.dataEntrega),
  atraso: t.indiceAtraso === null ? 'Sem atraso' : `${t.indiceAtraso.replace('.', ',')}%`,
  local: t.local,
  objeto: t.objeto,
  entregas: t.entregas,
  emitido: `Versão ${t.versao}, emitida por ${t.emitidoPor} em ${formatarData(t.emitidoEm)}.`,
  recebido: t.recebidoEm
    ? `${t.recebidoPor} confirmou o recebimento em ${formatarData(t.recebidoEm)} às ${t.recebidoHora}.`
    : null,
});

/**
 * Os documentos de uma OS num período fechado, para o gestor: baixa o relatório de horas, emite o
 * termo de aceite e o corrige até o fornecedor confirmar que recebeu.
 */
@Component({
  selector: 'app-documentos-da-os',
  imports: [RouterLink, Icone, BaixarPdf, FormularioTermo],
  templateUrl: './documentos-da-os.html',
  styleUrl: './documentos-da-os.scss',
})
export class DocumentosDaOs {
  private readonly api = inject(DocumentosApi);
  private readonly rota = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  private readonly parametros = toSignal(this.rota.paramMap, { requireSync: true });
  protected readonly periodoId = computed(() => this.parametros().get('periodoId'));
  /** A página fica na tela enquanto é pedida de novo, depois de salvar. */
  protected readonly dados = signal<Documentos | null>(null);
  protected readonly erroCarga = signal<string | null>(null);
  protected readonly erroAcao = signal<string | null>(null);
  /** Resultado curto da última ação, lido pela região de status. */
  protected readonly status = signal('');
  protected readonly corrigindo = signal(false);
  private readonly recargas = new Subject<void>();

  protected readonly pagina = computed(() => {
    const d = this.dados();
    if (!d) return null;
    const { minutos, valor, por, em, hora } = d.fechamento;
    return {
      ...d,
      intervalo: `${formatarData(d.periodo.inicio)} a ${formatarData(d.periodo.fim)}`,
      horas: `${formatarMinutos(minutos)} h`,
      valor: formatarReais(valor),
      fechadaPor: por,
      fechadaEm: `${formatarData(em)} às ${hora}`,
      arquivos: arquivosDaOs(this.api.rota(d.periodo.id, d.os.id)),
      emitido: d.termo && exibirTermo(d.termo),
    };
  });

  constructor() {
    combineLatest([this.rota.paramMap, this.recargas.pipe(startWith(undefined))])
      .pipe(
        switchMap(([p]) => comErro(this.api.daOs(p.get('periodoId') ?? '', p.get('osId') ?? ''))),
        takeUntilDestroyed(),
      )
      .subscribe(({ dados, erro }) => {
        this.dados.set(dados);
        this.erroCarga.set(erro);
        this.corrigindo.set(false);
        // A página diz por si o que o alerta diria.
        if (erro) this.erroAcao.set(null);
      });
  }

  protected tentarDeNovo(): void {
    this.erroCarga.set(null);
    this.recargas.next();
  }

  protected corrigir(): void {
    this.status.set('');
    this.erroAcao.set(null);
    this.corrigindo.set(true);
    this.focarDepois('#termo-tipo');
  }

  protected cancelar(): void {
    this.corrigindo.set(false);
    this.focarDepois('#corrigir-termo');
  }

  protected aoSalvar(): void {
    this.erroAcao.set(null);
    this.status.set(this.corrigindo() ? 'Termo de aceite corrigido.' : 'Termo de aceite emitido.');
    this.recargas.next();
    this.focarDepois('#titulo-termo');
  }

  protected aoDesatualizar(erro: unknown): void {
    this.status.set('');
    this.erroAcao.set(mensagemDeErro(erro));
    this.recargas.next();
    this.focarDepois('.documentos__erro');
  }

  protected mostrarErro(mensagem: string | null): void {
    this.status.set('');
    this.erroAcao.set(mensagem);
    if (mensagem) this.focarDepois('.documentos__erro');
  }

  private focarDepois(seletor: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus(), {
      injector: this.injector,
    });
  }
}
