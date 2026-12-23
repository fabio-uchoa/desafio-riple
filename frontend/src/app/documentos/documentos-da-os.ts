import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, Subject, combineLatest, startWith, switchMap } from 'rxjs';
import { mensagemDeErro } from '../erro-api';
import { comErro } from '../fechamento/consulta';
import { formatarData, formatarMinutos, formatarReais } from '../formatacao';
import { Icone } from '../icone';
import { BaixarPdf } from './baixar-pdf';
import {
  Documentos,
  DocumentosApi,
  Termo,
  Validacao,
  arquivosDaOs,
  telaVelha,
} from './documentos.api';
import { fraseDaResposta, fraseDoEnvio } from './etapas';
import { FormularioTermo } from './formulario-termo';
import { ValidarDocumento } from './validar-documento';

/** O que aparece no título de um documento e logo abaixo dele. */
interface Secao {
  /** Nulo enquanto o documento não entra no caminho. */
  selo: { texto: string; tipo: 'vez' | 'espera' | 'aprovado' | 'rejeitado' } | null;
  frases: string[];
}

function exibirRelatorio({ relatorio }: Documentos): Secao {
  if (!relatorio) {
    return {
      selo: { texto: 'Falta disponibilizar', tipo: 'vez' },
      frases: [
        'As horas aprovadas do período por perfil e por pessoa, e o valor de cada perfil. ' +
          'Baixe e confira antes: o fornecedor só vê o relatório depois que você disponibilizar.',
      ],
    };
  }
  const { em, resposta } = relatorio;
  if (!resposta) {
    return {
      selo: { texto: 'Aguardando o fornecedor', tipo: 'espera' },
      frases: [
        `Disponibilizado em ${formatarData(em)}. O fornecedor aprova, ou rejeita com motivo.`,
      ],
    };
  }
  if (resposta.aprovado) {
    return {
      selo: { texto: 'Aprovado', tipo: 'aprovado' },
      frases: [fraseDaResposta(resposta)],
    };
  }
  return {
    selo: { texto: 'Rejeitado', tipo: 'rejeitado' },
    frases: [
      fraseDaResposta(resposta),
      'Se as horas estiverem erradas, peça ao administrador para reabrir a OS no Faturamento, ' +
        'corrija e feche de novo. ' +
        'Se estiverem certas, disponibilize outra vez.',
    ],
  };
}

function exibirRst({ relatorio, rst }: Documentos): Secao {
  if (!relatorio?.resposta?.aprovado) {
    return {
      selo: null,
      frases: ['O fornecedor envia o RST depois de aprovar o relatório de horas.'],
    };
  }
  if (!rst) {
    return {
      selo: { texto: 'Aguardando o fornecedor', tipo: 'espera' },
      frases: ['O fornecedor já pode enviar o arquivo.'],
    };
  }
  const envio = fraseDoEnvio(rst);
  if (!rst.resposta) {
    return { selo: { texto: 'Falta validar', tipo: 'vez' }, frases: [envio] };
  }
  const resposta = fraseDaResposta(rst.resposta);
  return rst.resposta.aprovado
    ? { selo: { texto: 'Aprovado', tipo: 'aprovado' }, frases: [envio, resposta] }
    : {
        selo: { texto: 'Rejeitado', tipo: 'rejeitado' },
        frases: [envio, resposta, 'O fornecedor precisa enviar outro.'],
      };
}

function exibirTermo({ rst, termo }: Documentos): Secao {
  if (!rst?.resposta?.aprovado) {
    return { selo: null, frases: ['Você emite o termo depois de aprovar o RST.'] };
  }
  if (!termo) return { selo: { texto: 'Falta emitir', tipo: 'vez' }, frases: [] };
  if (!termo.assinadoEm) {
    return {
      selo: { texto: 'Falta assinar', tipo: 'vez' },
      frases: ['Confira e assine. Até lá dá para corrigir, e o fornecedor ainda não vê o termo.'],
    };
  }
  return {
    selo: { texto: 'Assinado', tipo: 'aprovado' },
    frases: [
      `${termo.assinadoPor} assinou em ${formatarData(termo.assinadoEm)} às ${termo.assinadoHora}. ` +
        'O fornecedor já pode baixar o termo.',
    ],
  };
}

const camposDoTermo = (t: Termo) => ({
  tipo: t.tipo === 'total' ? 'Total' : 'Parcial',
  emissao: formatarData(t.dataEmissao),
  entrega: formatarData(t.dataEntrega),
  atraso: t.indiceAtraso === null ? 'Sem atraso' : `${t.indiceAtraso.replace('.', ',')}%`,
  objeto: t.objeto,
  entregas: t.entregas,
  emitido: `Versão ${t.versao}, emitida por ${t.emitidoPor} em ${formatarData(t.emitidoEm)}.`,
});

/**
 * Os documentos de uma OS num período fechado, para o gestor, na ordem do caminho: disponibiliza o
 * relatório de horas, valida o RST que o fornecedor envia, emite o termo de aceite e assina. Cada
 * botão só aparece quando é a vez dele; quem confere a etapa é o servidor.
 */
@Component({
  selector: 'app-documentos-da-os',
  imports: [RouterLink, Icone, BaixarPdf, FormularioTermo, ValidarDocumento],
  templateUrl: './documentos-da-os.html',
  styleUrl: './documentos-da-os.scss',
})
export class DocumentosDaOs {
  private readonly api = inject(DocumentosApi);
  private readonly rota = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  private readonly parametros = toSignal(this.rota.paramMap, { requireSync: true });
  protected readonly periodoId = computed(() => this.parametros().get('periodoId'));
  /** A página fica na tela enquanto é pedida de novo, depois de uma ação. */
  protected readonly dados = signal<Documentos | null>(null);
  protected readonly erroCarga = signal<string | null>(null);
  protected readonly erroAcao = signal<string | null>(null);
  /** Resultado curto da última ação, lido pela região de status. */
  protected readonly status = signal('');
  /** Uma ação no ar, até a página chegar de novo. */
  protected readonly enviando = signal(false);
  protected readonly corrigindo = signal(false);
  /** A confirmação da assinatura está aberta. */
  protected readonly assinando = signal(false);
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
      secoes: { relatorio: exibirRelatorio(d), rst: exibirRst(d), termo: exibirTermo(d) },
      campos: d.termo && camposDoTermo(d.termo),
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
        this.enviando.set(false);
        this.corrigindo.set(false);
        this.assinando.set(false);
        // A página diz por si o que o alerta diria.
        if (erro) this.erroAcao.set(null);
      });
  }

  protected tentarDeNovo(): void {
    this.erroCarga.set(null);
    this.recargas.next();
  }

  // ---- os passos ----

  protected disponibilizar(clique: MouseEvent, d: Documentos): void {
    this.enviar(
      clique,
      this.api.disponibilizar(d),
      'Relatório de horas disponibilizado ao fornecedor.',
      '#titulo-relatorio',
    );
  }

  protected responderRst(url: string, validacao: Validacao): void {
    this.enviar(
      null,
      this.api.responder(url, validacao),
      validacao.aprovado
        ? 'RST aprovado. Agora emita o termo de aceite.'
        : 'RST rejeitado. O fornecedor já pode enviar outro.',
      validacao.aprovado ? '#titulo-termo' : '#titulo-rst',
    );
  }

  protected pedirAssinatura(): void {
    this.status.set('');
    this.erroAcao.set(null);
    this.assinando.set(true);
    this.focarDepois('.confirmacao');
  }

  protected desistirDeAssinar(): void {
    this.assinando.set(false);
    this.focarDepois('#assinar-termo');
  }

  protected assinar(clique: MouseEvent, d: Documentos, versao: number): void {
    this.enviar(
      clique,
      this.api.assinar(d, versao),
      'Termo de aceite assinado. O fornecedor já pode baixar.',
      '#titulo-termo',
    );
  }

  /**
   * O segundo clique de um duplo clique já cairia no botão que aparece no lugar do primeiro, então
   * não vale. Sem resposta do servidor, a página fica como está, para tentar de novo.
   */
  private enviar(
    clique: MouseEvent | null,
    pedido: Observable<void>,
    feito: string,
    foco: string,
  ): void {
    if (this.enviando() || (clique?.detail ?? 0) > 1) return;
    this.enviando.set(true);
    this.status.set('');
    this.erroAcao.set(null);
    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.status.set(feito);
        this.recargas.next();
        this.focarDepois(foco);
      },
      error: (e: unknown) => {
        // Com a tela velha, os botões só voltam com a página nova.
        if (!telaVelha(e)) this.enviando.set(false);
        this.mostrarErro(e);
      },
    });
  }

  // ---- o formulário do termo ----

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
    this.status.set(
      this.corrigindo() ? 'Termo de aceite corrigido.' : 'Termo de aceite emitido. Falta assinar.',
    );
    this.recargas.next();
    this.focarDepois('#titulo-termo');
  }

  protected aoDesatualizar(erro: unknown): void {
    this.status.set('');
    this.erroAcao.set(mensagemDeErro(erro));
    this.recargas.next();
    this.focarDepois('.documentos__erro');
  }

  /** De um passo ou de um download; nulo quando o anterior deixa de valer. */
  protected mostrarErro(erro: unknown): void {
    if (telaVelha(erro)) {
      this.aoDesatualizar(erro);
      return;
    }
    this.status.set('');
    this.erroAcao.set(erro ? mensagemDeErro(erro) : null);
    if (erro) this.focarDepois('.documentos__erro');
  }

  private focarDepois(seletor: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus(), {
      injector: this.injector,
    });
  }
}
