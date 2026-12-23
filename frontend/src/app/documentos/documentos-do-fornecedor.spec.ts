import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SituacaoDosDocumentos } from './documentos.api';
import { HORAS_REJEITADAS, NA_ETAPA, RST_REJEITADO } from './documentos-de-teste';
import { DocumentosDoFornecedor } from './documentos-do-fornecedor';

describe('DocumentosDoFornecedor', () => {
  let fixture: ComponentFixture<DocumentosDoFornecedor>;
  let el: HTMLElement;
  let enviados: File[];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  async function atualizar(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  async function mostrar(
    documentos: SituacaoDosDocumentos,
    entradas: Record<string, unknown> = {},
  ): Promise<void> {
    fixture = TestBed.createComponent(DocumentosDoFornecedor);
    const todas = { documentos, rota: '/api/os-2', podeResponder: true, ...entradas };
    for (const [nome, valor] of Object.entries(todas)) fixture.componentRef.setInput(nome, valor);
    enviados = [];
    fixture.componentInstance.arquivoEscolhido.subscribe((a) => enviados.push(a));
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  const texto = (de: Element | null) => de?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const frases = () =>
    ['relatorio', 'rst', 'termo'].map((d) => texto(el.querySelector(`#doc-${d} p + p`)));
  const botoes = () => Array.from(el.querySelectorAll('button')).map((b) => texto(b));
  async function clicar(rotulo: string): Promise<void> {
    const alvo = Array.from(el.querySelectorAll('button')).find((b) => texto(b).startsWith(rotulo));
    if (!alvo) throw new Error(`não achei o botão ${rotulo}`);
    alvo.click();
    await atualizar();
  }
  const campo = () => el.querySelector<HTMLInputElement>('#rst-arquivo')!;
  const pdf = (nome = 'rst.pdf', bytes = 1000, tipo = 'application/pdf') => {
    const arquivo = new File(['%PDF-'], nome, { type: tipo });
    Object.defineProperty(arquivo, 'size', { value: bytes });
    return arquivo;
  };
  async function escolher(arquivo: File): Promise<void> {
    Object.defineProperty(campo(), 'files', { value: [arquivo], configurable: true });
    campo().dispatchEvent(new Event('change'));
    await atualizar();
  }
  const erro = () => texto(el.querySelector('.campo__erro'));

  it('antes de o gestor disponibilizar, não há o que baixar nem responder', async () => {
    await mostrar(NA_ETAPA.horas_a_disponibilizar);
    expect(frases()).toEqual([
      'O gestor ainda não disponibilizou.',
      'Você envia depois de aprovar o relatório de horas.',
      'Aparece aqui depois que o gestor assinar.',
    ]);
    expect(botoes()).toEqual([]);
  });

  it('com o relatório na mão, baixa, aprova ou rejeita', async () => {
    await mostrar(NA_ETAPA.horas_a_validar);
    expect(frases()[0]).toBe('Disponibilizado em 23/12/2026. Baixe, confira as horas e responda.');
    expect(botoes()).toEqual([
      'Baixar PDF do relatório de horas',
      'Aprovar o relatório de horas',
      'Rejeitar o relatório de horas',
    ]);
    const respostas: unknown[] = [];
    fixture.componentInstance.respondido.subscribe((r) => respostas.push(r));
    await clicar('Aprovar');
    await clicar('Sim, aprovar');
    expect(respostas).toEqual([{ id: 'relatorio-1', aprovado: true, motivo: '' }]);
  });

  it('o relatório que ele rejeitou some até vir outro, e o motivo fica', async () => {
    await mostrar(HORAS_REJEITADAS);
    expect(frases()[0]).toBe(
      'Conta do Fornecedor rejeitou em 23/12/2026 às 15:00: “Faltam 8 horas.” ' +
        'Aguarde o gestor disponibilizar outro.',
    );
    expect(botoes()).toEqual([]);
  });

  it('com as horas aprovadas, envia o RST', async () => {
    await mostrar(NA_ETAPA.rst_a_enviar);
    expect(frases()).toEqual([
      'Conta do Fornecedor aprovou em 23/12/2026 às 11:00.',
      'O gestor espera o arquivo para seguir com o termo de aceite.',
      'Aparece aqui depois que o gestor assinar.',
    ]);
    expect(botoes()).toEqual(['Baixar PDF do relatório de horas', 'Enviar RST']);
    const avisos: unknown[] = [];
    fixture.componentInstance.erro.subscribe((m) => avisos.push(m));
    const arquivo = pdf();
    await escolher(arquivo);
    // O aviso do arquivo anterior sai da página.
    expect(avisos).toEqual([null]);
    await clicar('Enviar RST');
    expect(enviados).toEqual([arquivo]);
  });

  it('só sai da tela um PDF de até 10 MB', async () => {
    await mostrar(NA_ETAPA.rst_a_enviar);
    await clicar('Enviar RST');
    expect(erro()).toBe('Escolha o arquivo do RST.');
    expect(document.activeElement).toBe(campo());
    await escolher(pdf('planilha.xlsx', 1000, 'application/vnd.ms-excel'));
    expect(erro()).toBe('O RST precisa ser um arquivo PDF.');
    await escolher(pdf('grande.pdf', 10 * 1024 * 1024 + 1));
    expect(erro()).toBe('O arquivo passa de 10 MB.');
    await clicar('Enviar RST');
    expect(enviados).toEqual([]);
    // Há navegador que não reconhece o tipo: vale o nome.
    await escolher(pdf('NO-LIMITE.PDF', 10 * 1024 * 1024, ''));
    expect(erro()).toBe('');
    await clicar('Enviar RST');
    expect(enviados).toHaveLength(1);
  });

  it('enquanto o gestor não valida, dá para trocar o arquivo ou desistir da troca', async () => {
    await mostrar(NA_ETAPA.rst_a_validar);
    expect(frases()[1]).toBe(
      'rst-dezembro.pdf (120 KB), enviado por Conta do Fornecedor em 23/12/2026 às 11:30. ' +
        'O gestor está validando.',
    );
    await clicar('Trocar arquivo');
    expect(document.activeElement).toBe(campo());
    await clicar('Voltar');
    expect(document.activeElement?.id).toBe('trocar-rst');

    await clicar('Trocar arquivo');
    // A escolha de antes de desistir não volta sozinha.
    await clicar('Enviar RST');
    expect(erro()).toBe('Escolha o arquivo do RST.');
    await escolher(pdf('novo.pdf'));
    await clicar('Enviar RST');
    expect(enviados.map((a) => a.name)).toEqual(['novo.pdf']);

    const trocado = { ...NA_ETAPA.rst_a_validar.rst!, id: 'rst-2', arquivo: 'novo.pdf' };
    fixture.componentRef.setInput('documentos', { ...NA_ETAPA.rst_a_validar, rst: trocado });
    await atualizar();
    expect(campo()).toBeNull();
    expect(frases()[1]).toContain('novo.pdf');
  });

  it('rejeitado, mostra o motivo e já pede outro', async () => {
    await mostrar(RST_REJEITADO);
    expect(frases()[1]).toContain(
      'Ana Souza rejeitou em 23/12/2026 às 15:00: “Sem a assinatura do responsável.” Envie outro.',
    );
    expect(botoes()).toEqual([
      'Baixar PDF do relatório de horas',
      'Baixar PDF do relatório de serviços técnicos',
      'Enviar RST',
    ]);
  });

  it('o termo só aparece para baixar depois de assinado', async () => {
    await mostrar({ ...NA_ETAPA.termo_a_assinar, termo: null });
    expect(botoes()).toEqual([
      'Baixar PDF do relatório de horas',
      'Baixar PDF do relatório de serviços técnicos',
    ]);
    await mostrar(NA_ETAPA.concluido);
    expect(frases()[2]).toBe('Ana Souza assinou em 24/12/2026.');
    expect(botoes()).toContain('Baixar PDF do termo de aceite');
  });

  it('sem a permissão de responder, só acompanha e baixa', async () => {
    for (const etapa of ['horas_a_validar', 'rst_a_enviar', 'rst_a_validar'] as const) {
      await mostrar(NA_ETAPA[etapa], { podeResponder: false });
      expect(botoes().every((b) => b.startsWith('Baixar PDF'))).toBe(true);
      expect(campo()).toBeNull();
    }
  });
});
