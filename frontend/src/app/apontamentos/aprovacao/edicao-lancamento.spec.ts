import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { fixarHoje } from '../../ordens-servico/situacao-os';
import { ItemDisponivel, LancamentoDaFila } from '../apontamentos.api';
import { EdicaoLancamento } from './edicao-lancamento';

const LANCAMENTO: LancamentoDaFila = {
  id: 'a1',
  data: '2026-12-22',
  entrada: '08:00',
  saida: '16:30',
  minutos: 450,
  almoco: 60,
  atividade: 'Ajuste no relatório de horas',
  versao: 1,
  pessoa: { id: 'p3', nome: 'Carla Dias' },
  itemOsId: 'i1',
  os: { id: 'os2', numero: '2/2026', situacao: 'ativa' },
  perfil: 'Analista de Sistemas',
  periodoFechado: false,
};

const item = (id: string, numero: string, perfil: string, saldo: number): ItemDisponivel => ({
  itemOsId: id,
  os: { id: `os-${id}`, numero },
  perfil,
  vigenciaInicio: '2026-01-01',
  vigenciaFim: '2026-12-31',
  horas: '160.000000',
  horasConsumidas: '48.000000',
  saldoHoras: '112.000000',
  saldoMinutos: saldo,
});
const ITENS = [
  item('i1', '2/2026', 'Analista de Sistemas', 6720),
  item('i2', '3/2026', 'Desenvolvedor', 1200),
];
const MOTIVO = 'Saída corrigida conforme a portaria';

describe('EdicaoLancamento', () => {
  let fixture: ComponentFixture<EdicaoLancamento>;
  let http: HttpTestingController;
  let el: HTMLElement;
  let salvos: number;
  let cancelados: number;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), fixarHoje('2026-12-22')],
    });
    http = TestBed.inject(HttpTestingController);
    salvos = 0;
    cancelados = 0;
  });

  afterEach(() => verificar());

  const pedidoDosItens = (): TestRequest => http.expectOne('/api/aprovacao/a1/itens');
  const pedidoDeSalvar = (): TestRequest =>
    http.expectOne((r) => r.url === '/api/aprovacao/a1' && r.method === 'PUT');

  /** Os horários do dia só servem à prévia da conta: quem quer conferir responde antes. */
  const pedidosDoDia = () => http.match((r) => r.url.endsWith('/dia'));
  function verificar(): void {
    pedidosDoDia();
    http.verify();
  }

  async function atualizar(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function criar(lancamento = LANCAMENTO): Promise<void> {
    fixture = TestBed.createComponent(EdicaoLancamento);
    el = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('lancamento', lancamento);
    fixture.componentInstance.salvo.subscribe(() => salvos++);
    fixture.componentInstance.cancelado.subscribe(() => cancelados++);
    await atualizar();
  }

  async function montar(lancamento = LANCAMENTO): Promise<void> {
    await criar(lancamento);
    pedidoDosItens().flush(ITENS);
    await atualizar();
  }

  function campo<T extends HTMLElement = HTMLInputElement>(seletor: string): T {
    const achado = el.querySelector<T>(seletor);
    if (!achado) throw new Error(`não achei ${seletor}`);
    return achado;
  }

  function preencher(seletor: string, valor: string): void {
    const c = campo(seletor);
    c.value = valor;
    c.dispatchEvent(new Event(c.tagName === 'SELECT' ? 'change' : 'input'));
  }

  function botao(rotulo: string): HTMLButtonElement {
    const achado = Array.from(el.querySelectorAll('button')).find((b) => texto(b) === rotulo);
    if (!achado) throw new Error(`não achei o botão ${rotulo}`);
    return achado;
  }

  const texto = (no: Element | null) => no?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  async function salvar(): Promise<void> {
    botao('Salvar alteração').click();
    await atualizar();
  }

  it('abre com os valores do lançamento, a conta das horas e o foco no primeiro campo', async () => {
    await montar();
    expect(campo('#edicao-data').value).toBe('2026-12-22');
    expect(campo('#edicao-data').getAttribute('max')).toBe('2026-12-22');
    expect(campo('#edicao-item').value).toBe('i1');
    expect(campo('#edicao-entrada').value).toBe('08:00');
    expect(campo('#edicao-saida').value).toBe('16:30');
    expect(campo('#edicao-atividade').value).toBe('Ajuste no relatório de horas');
    expect(campo('#edicao-justificativa').value).toBe('');
    expect(texto(el)).toContain('8:30 menos 1:00 de almoço = 7:30');
    expect(document.activeElement).toBe(campo('#edicao-data'));
  });

  it('a conta considera os outros horários da pessoa no dia, e segue a data', async () => {
    await montar();
    const [doDia] = pedidosDoDia();
    expect(doDia.request.url).toBe('/api/aprovacao/a1/dia');
    expect(doDia.request.params.get('data')).toBe('2026-12-22');
    doDia.flush([{ entrada: '16:30', saida: '18:00', almoco: 60 }]);
    await atualizar();
    expect(texto(el)).toContain('8:30, sem desconto de almoço');
    preencher('#edicao-data', '2026-12-21');
    const [outroDia] = pedidosDoDia();
    expect(outroDia.request.params.get('data')).toBe('2026-12-21');
    outroDia.flush([]);
    await atualizar();
    expect(texto(el)).toContain('8:30 menos 1:00 de almoço = 7:30');
  });

  it('o próprio lançamento volta ao saldo do item dele; no outro item, não', async () => {
    await montar();
    expect(texto(el)).toContain('Cabem 119:30 h neste item');
    preencher('#edicao-item', 'i2');
    await atualizar();
    expect(texto(el)).toContain('Cabem 20:00 h neste item');
  });

  it('salvar envia o lançamento e a justificativa sem espaços nas pontas', async () => {
    await montar();
    preencher('#edicao-item', 'i2');
    preencher('#edicao-saida', '17:00');
    preencher('#edicao-justificativa', `  ${MOTIVO}  `);
    await salvar();
    const req = pedidoDeSalvar();
    expect(req.request.body).toEqual({
      itemOsId: 'i2',
      data: '2026-12-22',
      entrada: '08:00',
      saida: '17:00',
      saidaNoDiaSeguinte: false,
      atividade: 'Ajuste no relatório de horas',
      justificativa: MOTIVO,
      versao: 1,
    });
    expect(botao('Cancelar').disabled).toBe(true);
    expect(fixture.componentInstance.salvando()).toBe(true);
    req.flush({ id: 'a1' });
    await atualizar();
    expect(salvos).toBe(1);
    expect(fixture.componentInstance.salvando()).toBe(false);
  });

  it('justificativa vazia, curta ou longa não envia e recebe o foco', async () => {
    await montar();
    const erro = () => texto(campo('#erro-edicao-justificativa'));
    await salvar();
    expect(erro()).toBe('Informe a justificativa.');
    expect(document.activeElement).toBe(campo('#edicao-justificativa'));
    expect(campo('#edicao-justificativa').getAttribute('aria-invalid')).toBe('true');

    // Espaço nas pontas não conta.
    preencher('#edicao-justificativa', `${'x'.repeat(19)}     `);
    await salvar();
    expect(erro()).toBe('A justificativa precisa ter pelo menos 20 caracteres.');

    preencher('#edicao-justificativa', 'x'.repeat(501));
    await salvar();
    expect(erro()).toBe('A justificativa vai até 500 caracteres.');
    http.expectNone((r) => r.method === 'PUT');
  });

  it('mostra quantos caracteres a justificativa já tem', async () => {
    await montar();
    expect(texto(campo('#ajuda-edicao-justificativa'))).toContain('0 de 20');
    preencher('#edicao-justificativa', ' doze letras ');
    await atualizar();
    expect(texto(campo('#ajuda-edicao-justificativa'))).toContain('11 de 20');
  });

  it('o lançamento antigo, sem horário, pede entrada e saída', async () => {
    await montar({ ...LANCAMENTO, entrada: null, saida: null });
    preencher('#edicao-justificativa', MOTIVO);
    await salvar();
    expect(texto(campo('#erro-edicao-entrada'))).toBe('Informe a entrada.');
    expect(texto(campo('#erro-edicao-saida'))).toBe('Informe a saída.');
    http.expectNone((r) => r.method === 'PUT');
  });

  it('o lançamento que vira a noite abre com a marca, e salva com ela', async () => {
    await montar({ ...LANCAMENTO, entrada: '22:00', saida: '02:00', minutos: 240, almoco: 0 });
    expect(campo('input[type="checkbox"]').checked).toBe(true);
    expect(texto(el)).toContain('4:00, sem desconto de almoço');
    preencher('#edicao-saida', '03:00');
    preencher('#edicao-justificativa', MOTIVO);
    await salvar();
    const pedido = pedidoDeSalvar();
    expect(pedido.request.body).toMatchObject({ saida: '03:00', saidaNoDiaSeguinte: true });
    pedido.flush({ id: 'a1' });
  });

  it('a saída até a entrada mostra o erro, que some ao corrigir a entrada', async () => {
    await montar();
    preencher('#edicao-entrada', '17:00');
    preencher('#edicao-justificativa', MOTIVO);
    await salvar();
    expect(texto(campo('#erro-edicao-saida'))).toBe(
      'A saída precisa ser depois da entrada. Virou a noite? Marque abaixo.',
    );
    preencher('#edicao-entrada', '08:00');
    await atualizar();
    expect(el.querySelector('#erro-edicao-saida')).toBeNull();
  });

  it('o 422 aparece dentro do formulário, mantém o preenchido e some ao mudar um campo', async () => {
    await montar();
    preencher('#edicao-saida', '20:00');
    preencher('#edicao-justificativa', MOTIVO);
    await salvar();
    pedidoDeSalvar().flush(
      { codigo: 'AP_SEM_SALDO', mensagem: 'O item não tem saldo.' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await atualizar();
    expect(texto(campo('form [role="alert"]'))).toBe('O item não tem saldo.');
    // O botão ficou desabilitado durante o envio: o foco vai para o erro, não para o nada.
    expect(document.activeElement).toBe(campo('form [role="alert"]'));
    expect(campo('#edicao-saida').value).toBe('20:00');
    expect(botao('Salvar alteração').disabled).toBe(false);
    expect(salvos).toBe(0);
    preencher('#edicao-saida', '17:00');
    await atualizar();
    expect(el.querySelector('form [role="alert"]')).toBeNull();
  });

  it('a fila recarregou com o formulário aberto: vale a versão que o formulário mostrou', async () => {
    await montar();
    let avisos = 0;
    fixture.componentInstance.desatualizado.subscribe(() => avisos++);
    fixture.componentRef.setInput('lancamento', { ...LANCAMENTO, saida: '12:00', versao: 2 });
    await atualizar();
    preencher('#edicao-saida', '20:00');
    preencher('#edicao-justificativa', MOTIVO);
    await salvar();
    const req = pedidoDeSalvar();
    expect(req.request.body.versao).toBe(1);
    req.flush(
      { codigo: 'AP_ALTERADO_AGORA', mensagem: 'Este lançamento foi alterado.' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await atualizar();
    expect(avisos).toBe(1);
    expect(salvos).toBe(0);
  });

  it('antes de os itens chegarem, o item atual já está no seletor; se falham, dá para tentar de novo', async () => {
    await criar();
    const opcoes = () =>
      Array.from(campo<HTMLSelectElement>('#edicao-item').options).map((o) => texto(o));
    expect(opcoes()).toEqual(['2/2026 · Analista de Sistemas']);
    pedidoDosItens().flush(null, { status: 0, statusText: 'Unknown Error' });
    await atualizar();
    expect(texto(el)).toContain('Os outros itens não carregaram.');
    botao('Tentar de novo').click();
    await atualizar();
    pedidoDosItens().flush(ITENS);
    await atualizar();
    expect(opcoes()).toEqual(['2/2026 · Analista de Sistemas', '3/2026 · Desenvolvedor']);
    expect(campo('#edicao-item').value).toBe('i1');
    expect(texto(el)).not.toContain('Os outros itens não carregaram.');
  });

  it('com outra ação da tela no ar, Salvar espera', async () => {
    await montar();
    preencher('#edicao-justificativa', MOTIVO);
    fixture.componentRef.setInput('ocupado', true);
    await atualizar();
    expect(botao('Salvar alteração').disabled).toBe(true);
    campo<HTMLFormElement>('form').dispatchEvent(new Event('submit'));
    http.expectNone((r) => r.method === 'PUT');
    fixture.componentRef.setInput('ocupado', false);
    await atualizar();
    expect(botao('Salvar alteração').disabled).toBe(false);
  });

  it('emoji conta como um caractere na justificativa', async () => {
    await montar();
    preencher('#edicao-justificativa', `${'x'.repeat(18)}\u{1F600}`);
    await salvar();
    expect(texto(campo('#ajuda-edicao-justificativa'))).toContain('19 de 20');
    expect(texto(campo('#erro-edicao-justificativa'))).toContain('pelo menos 20');
    http.expectNone((r) => r.method === 'PUT');
  });

  it('Cancelar avisa a tela, sem requisição', async () => {
    await montar();
    botao('Cancelar').click();
    expect(cancelados).toBe(1);
  });
});
