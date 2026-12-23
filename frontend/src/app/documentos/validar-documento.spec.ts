import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ValidarDocumento } from './validar-documento';

describe('ValidarDocumento', () => {
  let fixture: ComponentFixture<ValidarDocumento>;
  let el: HTMLElement;
  let respostas: unknown[];

  beforeEach(async () => {
    fixture = TestBed.createComponent(ValidarDocumento);
    fixture.componentRef.setInput('documentoId', 'rst-1');
    fixture.componentRef.setInput('documento', 'o RST');
    fixture.componentRef.setInput('aoAprovar', 'Em seguida, emita o termo.');
    respostas = [];
    fixture.componentInstance.respondido.subscribe((r) => respostas.push(r));
    el = fixture.nativeElement as HTMLElement;
    await atualizar();
  });

  async function atualizar(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  const texto = (de: Element | null) => de?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const botao = (rotulo: string) =>
    Array.from(el.querySelectorAll('button')).find((b) => texto(b).startsWith(rotulo));
  async function clicar(rotulo: string, detail = 1): Promise<void> {
    const alvo = botao(rotulo);
    if (!alvo) throw new Error(`não achei o botão ${rotulo}`);
    alvo.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
    await atualizar();
  }
  const motivo = () => el.querySelector<HTMLTextAreaElement>('textarea')!;
  async function escrever(valor: string): Promise<void> {
    motivo().value = valor;
    motivo().dispatchEvent(new Event('input'));
    await atualizar();
  }

  it('aprovar pede confirmação, porque não dá para desfazer', async () => {
    await clicar('Aprovar o RST');
    expect(respostas).toEqual([]);
    const pergunta = el.querySelector('.confirmacao');
    expect(texto(pergunta)).toContain('Aprovar o RST?');
    expect(texto(pergunta)).toContain(
      'Depois de aprovado, não dá para desfazer. Em seguida, emita o termo.',
    );
    expect(document.activeElement).toBe(pergunta);
    await clicar('Sim, aprovar');
    expect(respostas).toEqual([{ id: 'rst-1', aprovado: true, motivo: '' }]);
  });

  it('o segundo clique de um duplo clique em Aprovar não confirma', async () => {
    await clicar('Aprovar');
    await clicar('Sim, aprovar', 2);
    expect(respostas).toEqual([]);
  });

  it('rejeitar exige o motivo, de até 500 caracteres', async () => {
    await clicar('Rejeitar');
    expect(document.activeElement).toBe(motivo());
    await escrever('   ');
    await clicar('Confirmar rejeição');
    expect(texto(el.querySelector('.campo__erro'))).toBe('Informe o motivo da rejeição.');
    expect(document.activeElement).toBe(motivo());
    await escrever('a'.repeat(501));
    expect(texto(el.querySelector('.campo__erro'))).toBe('O motivo vai até 500 caracteres.');
    await clicar('Confirmar rejeição');
    expect(respostas).toEqual([]);
    await escrever('  Faltam 8 horas.  ');
    expect(el.querySelector('.campo__erro')).toBeNull();
    await clicar('Confirmar rejeição');
    expect(respostas).toEqual([{ id: 'rst-1', aprovado: false, motivo: 'Faltam 8 horas.' }]);
  });

  it('voltar devolve o foco ao botão de onde a pessoa veio', async () => {
    await clicar('Aprovar');
    await clicar('Voltar');
    expect(document.activeElement).toBe(botao('Aprovar'));
    await clicar('Rejeitar');
    await clicar('Voltar');
    expect(document.activeElement).toBe(botao('Rejeitar'));
    expect(respostas).toEqual([]);
  });

  it('enquanto a resposta vai, os botões esperam', async () => {
    await clicar('Aprovar');
    fixture.componentRef.setInput('enviando', true);
    await atualizar();
    expect(botao('Sim, aprovar')!.disabled).toBe(true);
    expect(botao('Voltar')!.disabled).toBe(true);
  });

  it('se veio outro documento, a confirmação aberta não vale para ele', async () => {
    await clicar('Aprovar');
    fixture.componentRef.setInput('documentoId', 'rst-2');
    await atualizar();
    expect(botao('Sim, aprovar')).toBeUndefined();
    await clicar('Aprovar');
    await clicar('Sim, aprovar');
    expect(respostas).toEqual([{ id: 'rst-2', aprovado: true, motivo: '' }]);
  });
});
