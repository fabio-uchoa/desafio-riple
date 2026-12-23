import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { formatarData } from '../formatacao';
import { BaixarPdf } from './baixar-pdf';
import { SituacaoDosDocumentos, Validacao, arquivosDaOs } from './documentos.api';
import { fraseDaResposta, fraseDoEnvio } from './etapas';
import { ValidarDocumento } from './validar-documento';

/** 10 MB, como o servidor confere. */
const TAMANHO_MAX = 10 * 1024 * 1024;

/** O servidor olha o conteúdo; aqui é só para avisar antes de enviar. */
function problemaDo(arquivo: File | null): string | null {
  if (!arquivo) return 'Escolha o arquivo do RST.';
  if (arquivo.type !== 'application/pdf' && !/\.pdf$/i.test(arquivo.name)) {
    return 'O RST precisa ser um arquivo PDF.';
  }
  return arquivo.size > TAMANHO_MAX ? 'O arquivo passa de 10 MB.' : null;
}

const doRelatorio = ({ relatorio }: SituacaoDosDocumentos): string => {
  if (!relatorio) return 'O gestor ainda não disponibilizou.';
  if (!relatorio.resposta) {
    return `Disponibilizado em ${formatarData(relatorio.em)}. Baixe, confira as horas e responda.`;
  }
  const resposta = fraseDaResposta(relatorio.resposta);
  return relatorio.resposta.aprovado
    ? resposta
    : `${resposta} Aguarde o gestor disponibilizar outro.`;
};

const doRst = ({ relatorio, rst }: SituacaoDosDocumentos): string => {
  if (!relatorio?.resposta?.aprovado) return 'Você envia depois de aprovar o relatório de horas.';
  if (!rst) return 'O gestor espera o arquivo para seguir com o termo de aceite.';
  const envio = fraseDoEnvio(rst);
  if (!rst.resposta) return `${envio} O gestor está validando.`;
  const resposta = `${envio} ${fraseDaResposta(rst.resposta)}`;
  return rst.resposta.aprovado ? resposta : `${resposta} Envie outro.`;
};

const doTermo = ({ termo }: SituacaoDosDocumentos): string =>
  termo?.assinadoEm
    ? `${termo.assinadoPor} assinou em ${formatarData(termo.assinadoEm)}.`
    : 'Aparece aqui depois que o gestor assinar.';

/**
 * Os documentos de uma OS fechada, para o fornecedor: valida o relatório de horas, envia o RST e,
 * depois de assinado, baixa o termo de aceite. As respostas e o arquivo vão para a página enviar.
 */
@Component({
  selector: 'app-documentos-do-fornecedor',
  imports: [BaixarPdf, ValidarDocumento],
  templateUrl: './documentos-do-fornecedor.html',
  styleUrl: './documentos-do-fornecedor.scss',
})
export class DocumentosDoFornecedor {
  readonly documentos = input.required<SituacaoDosDocumentos>();
  /** A rota da OS na API do fornecedor. */
  readonly rota = input.required<string>();
  /** Quem só acompanha vê e baixa, sem responder nem enviar. */
  readonly podeResponder = input(false);
  readonly enviando = input(false);
  readonly respondido = output<Validacao>();
  readonly arquivoEscolhido = output<File>();
  /** A mensagem de um download que falhou; nula quando ela deixa de valer. */
  readonly erro = output<string | null>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cdr = inject(ChangeDetectorRef);

  protected readonly arquivos = computed(() => arquivosDaOs(this.rota()));
  protected readonly etapa = computed(() => this.documentos().etapa);
  protected readonly frases = computed(() => {
    const d = this.documentos();
    return { relatorio: doRelatorio(d), rst: doRst(d), termo: doTermo(d) };
  });

  private readonly rstNaTela = computed(() => this.documentos().rst?.id);
  /** Um RST novo na tela encerra a troca e esquece o arquivo escolhido. */
  protected readonly trocando = linkedSignal<string | undefined, boolean>({
    source: this.rstNaTela,
    computation: () => false,
  });
  private readonly escolhido = linkedSignal<string | undefined, File | null>({
    source: this.rstNaTela,
    computation: () => null,
  });
  protected readonly erroDoArquivo = signal<string | null>(null);

  protected escolher({ target }: Event): void {
    const arquivo = (target as HTMLInputElement).files?.[0] ?? null;
    // O aviso que estava na página era do arquivo anterior.
    this.erro.emit(null);
    this.escolhido.set(arquivo);
    this.erroDoArquivo.set(arquivo && problemaDo(arquivo));
  }

  protected enviar(): void {
    if (this.enviando()) return;
    const arquivo = this.escolhido();
    const problema = problemaDo(arquivo);
    this.erroDoArquivo.set(problema);
    if (!arquivo || problema) {
      this.focar('#rst-arquivo');
      return;
    }
    this.arquivoEscolhido.emit(arquivo);
  }

  protected trocar(): void {
    this.escolhido.set(null);
    this.erroDoArquivo.set(null);
    this.trocando.set(true);
    this.focar('#rst-arquivo');
  }

  protected desistirDaTroca(): void {
    this.trocando.set(false);
    this.focar('#trocar-rst');
  }

  /** O que recebe o foco pode ter acabado de aparecer. */
  private focar(seletor: string): void {
    this.cdr.detectChanges();
    this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus();
  }
}
