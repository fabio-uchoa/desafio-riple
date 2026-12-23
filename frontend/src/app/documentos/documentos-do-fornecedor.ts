import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { from } from 'rxjs';
import { formatarData } from '../formatacao';
import { BaixarPdf } from './baixar-pdf';
import { EnvioDoRst, SituacaoDosDocumentos, Validacao, arquivosDaOs } from './documentos.api';
import { fraseDaResposta, fraseDoEnvio } from './etapas';
import { ValidarDocumento } from './validar-documento';

/** 10 MB, como o servidor confere. */
const TAMANHO_MAX = 10 * 1024 * 1024;

/** O servidor olha o conteúdo; aqui é só para avisar antes de enviar. */
function problemaDo(arquivo: File): string | null {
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
  readonly arquivoEscolhido = output<EnvioDoRst>();
  /** De um download que falhou; nulo quando ele deixa de valer. */
  readonly erro = output<unknown>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly arquivos = computed(() => arquivosDaOs(this.rota()));
  protected readonly etapa = computed(() => this.documentos().etapa);
  protected readonly frases = computed(() => {
    const d = this.documentos();
    return { relatorio: doRelatorio(d), rst: doRst(d), termo: doTermo(d) };
  });

  private readonly rstId = computed(() => this.documentos().rst?.id ?? null);
  /** Outro RST na tela, ou a resposta a ele, encerra a troca. */
  protected readonly trocando = linkedSignal<string | null, boolean>({
    source: this.rstId,
    computation: () => false,
  });
  protected readonly erroDoArquivo = signal<string | null>(null);

  protected escolher({ files }: HTMLInputElement): void {
    const arquivo = files?.[0];
    // O aviso que estava na página era do arquivo anterior.
    this.erro.emit(null);
    this.erroDoArquivo.set(arquivo ? problemaDo(arquivo) : null);
  }

  /** Vai o arquivo que está no campo, para o RST que está na tela. */
  protected enviar(campo: HTMLInputElement): void {
    if (this.enviando()) return;
    const arquivo = campo.files?.[0];
    const problema = arquivo ? problemaDo(arquivo) : 'Escolha o arquivo do RST.';
    this.erroDoArquivo.set(problema);
    if (!arquivo || problema) {
      this.focar('#rst-arquivo');
      return;
    }
    const { name, type } = arquivo;
    const rstId = this.rstId();
    // Lido antes de sair: se ele mudou no disco, o navegador diria só que a rede falhou.
    from(arquivo.arrayBuffer())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (conteudo) =>
          this.arquivoEscolhido.emit({ arquivo: new File([conteudo], name, { type }), rstId }),
        error: () => {
          campo.value = '';
          this.erroDoArquivo.set(
            'O arquivo mudou no computador depois de escolhido. Escolha de novo.',
          );
          this.focar('#rst-arquivo');
        },
      });
  }

  protected trocar(): void {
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
