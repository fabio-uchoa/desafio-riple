import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Contrato, DetalheOs, Projeto, Unidade } from '../ordens-servico.api';
import { FormularioOs } from './formulario-os';

@Component({ template: 'Detalhe' })
class DetalheStub {}

const contratos: Contrato[] = [
  {
    id: 'c1',
    numero: '0001/2026',
    fornecedor: { id: 'f1', razaoSocial: 'Alfa Sistemas Ltda', ativo: true },
    vigenciaInicio: '2026-01-01',
    vigenciaFim: '2026-12-31',
    itens: [
      { id: 'ic1', perfil: 'Analista de Sistemas', horas: '200.000000', valorUnitario: '100.00', horasDisponiveis: '150.000000' },
      { id: 'ic2', perfil: 'Desenvolvedor', horas: '100.000000', valorUnitario: '80.00', horasDisponiveis: '100.000000' },
      { id: 'ic3', perfil: 'Preço quebrado', horas: '10.000000', valorUnitario: '33.33', horasDisponiveis: '10.000000' },
    ],
  },
  {
    id: 'c2',
    numero: '0002/2026',
    fornecedor: { id: 'f2', razaoSocial: 'Beta Consultoria SA', ativo: false },
    vigenciaInicio: '2026-01-01',
    vigenciaFim: '2026-12-31',
    itens: [{ id: 'ic4', perfil: 'Arquiteto', horas: '50.000000', valorUnitario: '200.00', horasDisponiveis: '50.000000' }],
  },
];

const projetos: Projeto[] = [
  {
    id: 'p1',
    codigo: 'PRJ-01',
    nome: 'Portal',
    esps: [
      { id: 'e1', numero: 'ESP-001', cliente: 'Secretaria A', valorTotal: '50000.00', valorComprometido: '14000.00', saldoDisponivel: '36000.00' },
      { id: 'e2', numero: 'ESP-002', cliente: 'Secretaria A', valorTotal: '9000.00', valorComprometido: '0.00', saldoDisponivel: '9000.00' },
    ],
  },
  {
    id: 'p2',
    codigo: 'PRJ-02',
    nome: 'Aplicativo',
    esps: [{ id: 'e3', numero: 'ESP-003', cliente: 'Secretaria B', valorTotal: '1000.00', valorComprometido: '0.00', saldoDisponivel: '1000.00' }],
  },
];

const unidades: Unidade[] = [
  { id: 'u1', nome: 'Diretoria de TI', tipo: 'diretoria', unidadeMaeId: null },
  { id: 'u2', nome: 'Coordenação de Sistemas', tipo: 'coordenacao', unidadeMaeId: 'u1' },
];

const detalhe: DetalheOs = {
  id: 'os-1',
  numero: '7/2026',
  processoSei: '359.00000007/2026-07',
  projeto: { id: 'p1', codigo: 'PRJ-01', nome: 'Portal' },
  fornecedor: { razaoSocial: 'Alfa Sistemas Ltda' },
  situacao: 'ativa',
  horasTotais: '150.000000',
  horasConsumidas: '0.000000',
  saldoHoras: '150.000000',
  valorTotal: '14000.00',
  contrato: { id: 'c1', numero: '0001/2026', vigenciaInicio: '2026-01-01', vigenciaFim: '2026-12-31' },
  esp: { id: 'e1', numero: 'ESP-001', saldoDisponivel: '36000.00' },
  unidade: { id: 'u2', nome: 'Coordenação de Sistemas' },
  vigenciaInicio: '2026-02-01',
  vigenciaFim: '2026-11-30',
  itens: [
    { id: 'io1', itemContratoId: 'ic1', perfil: 'Analista de Sistemas', horas: '100.000000', valorUnitario: '100.00', valorTotal: '10000.00', alocados: [] },
    { id: 'io2', itemContratoId: 'ic2', perfil: 'Desenvolvedor', horas: '50.000000', valorUnitario: '80.00', valorTotal: '4000.00', alocados: [] },
  ],
};

describe('FormularioOs', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'ordens-servico/nova', component: FormularioOs },
          { path: 'ordens-servico/:id/editar', component: FormularioOs },
          { path: 'ordens-servico/:id', component: DetalheStub },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  async function atualizar(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function abrir(url: string, detalheOs?: DetalheOs): Promise<void> {
    await harness.navigateByUrl(url);
    el = harness.routeNativeElement as HTMLElement;
    http.expectOne('/api/contratos').flush(contratos);
    http.expectOne('/api/projetos').flush(projetos);
    http.expectOne('/api/unidades').flush(unidades);
    if (detalheOs) http.expectOne('/api/ordens-servico/os-1').flush(detalheOs);
    await atualizar();
  }

  function campo<T extends HTMLElement = HTMLInputElement>(seletor: string): T {
    const e = el.querySelector<T>(seletor);
    if (!e) throw new Error(`Não achei ${seletor}`);
    return e;
  }

  async function digitar(seletor: string, valor: string): Promise<void> {
    const e = campo<HTMLInputElement>(seletor);
    e.value = valor;
    e.dispatchEvent(new Event('input'));
    await atualizar();
  }

  async function escolher(seletor: string, valor: string): Promise<void> {
    const e = campo<HTMLSelectElement>(seletor);
    e.value = valor;
    e.dispatchEvent(new Event('change'));
    await atualizar();
  }

  function opcoes(seletor: string): string[] {
    return Array.from(campo<HTMLSelectElement>(seletor).options)
      .filter((o) => o.value !== '')
      .map((o) => o.textContent?.trim() ?? '');
  }

  async function adicionarItem(): Promise<void> {
    const botao = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Adicionar item');
    botao?.click();
    await atualizar();
  }

  async function preencherValido(): Promise<void> {
    await digitar('#campo-numero', '8/2026');
    await digitar('#campo-processoSei', '359.00000008/2026-08');
    await escolher('#campo-contratoId', 'c1');
    await escolher('#campo-projetoId', 'p1');
    await escolher('#campo-espId', 'e1');
    await escolher('#campo-unidadeId', 'u2');
    await digitar('#campo-vigenciaInicio', '2026-02-01');
    await digitar('#campo-vigenciaFim', '2026-11-30');
    await escolher('#item-0-itemContratoId', 'ic1');
    await digitar('#item-0-horas', '10');
  }

  function salvar(): void {
    campo<HTMLButtonElement>('button[type="submit"]').click();
  }

  afterEach(() => http.verify());

  it('mostra título e link de volta na criação', async () => {
    await abrir('/ordens-servico/nova');
    expect(el.querySelector('h1')?.textContent).toContain('Nova ordem de serviço');
    expect(el.querySelector('a[href="/ordens-servico"]')?.textContent).toContain('Ordens de serviço');
  });

  it('trocar o projeto troca as ESPs oferecidas', async () => {
    await abrir('/ordens-servico/nova');
    await escolher('#campo-projetoId', 'p1');
    expect(opcoes('#campo-espId')).toHaveLength(2);
    expect(opcoes('#campo-espId')[0]).toContain('ESP-001');
    await escolher('#campo-espId', 'e2');
    await escolher('#campo-projetoId', 'p2');
    expect(opcoes('#campo-espId')).toHaveLength(1);
    expect(opcoes('#campo-espId')[0]).toContain('ESP-003');
    expect(campo<HTMLSelectElement>('#campo-espId').value).toBe('');
  });

  it('trocar o contrato limpa os itens e oferece os itens dele', async () => {
    await abrir('/ordens-servico/nova');
    await escolher('#campo-contratoId', 'c1');
    expect(opcoes('#item-0-itemContratoId')).toEqual([
      'Analista de Sistemas',
      'Desenvolvedor',
      'Preço quebrado',
    ]);
    await escolher('#item-0-itemContratoId', 'ic1');
    await digitar('#item-0-horas', '10');
    await escolher('#campo-contratoId', 'c2');
    expect(el.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(campo<HTMLSelectElement>('#item-0-itemContratoId').value).toBe('');
    expect(campo('#item-0-horas').value).toBe('');
    expect(opcoes('#item-0-itemContratoId')).toEqual(['Arquiteto']);
  });

  it('mostra as horas disponíveis no contrato ao lado do item', async () => {
    await abrir('/ordens-servico/nova');
    await escolher('#campo-contratoId', 'c1');
    await escolher('#item-0-itemContratoId', 'ic1');
    expect(el.querySelector('tbody tr')?.textContent).toContain('150,00 h');
  });

  it('mostra o valor total: 100 h a R$ 100,00 mais 50 h a R$ 80,00 dá R$ 14.000,00', async () => {
    await abrir('/ordens-servico/nova');
    await escolher('#campo-contratoId', 'c1');
    await escolher('#item-0-itemContratoId', 'ic1');
    await digitar('#item-0-horas', '100');
    await adicionarItem();
    await escolher('#item-1-itemContratoId', 'ic2');
    await digitar('#item-1-horas', '50');
    expect(campo('#valor-total-os').textContent).toContain('R$ 14.000,00');
    const linhas = el.querySelectorAll('tbody tr');
    expect(linhas[0].textContent).toContain('R$ 10.000,00');
    expect(linhas[1].textContent).toContain('R$ 4.000,00');
  });

  it('arredonda o valor do item em centavos inteiros, meio para cima, e soma os itens arredondados', async () => {
    await abrir('/ordens-servico/nova');
    await escolher('#campo-contratoId', 'c1');
    await escolher('#item-0-itemContratoId', 'ic3');
    await digitar('#item-0-horas', '0.5'); // 16,665 -> 16,67
    await adicionarItem();
    await escolher('#item-1-itemContratoId', 'ic3');
    await digitar('#item-1-horas', '7.25'); // 241,6425 -> 241,64
    const linhas = el.querySelectorAll('tbody tr');
    expect(linhas[0].textContent).toContain('R$ 16,67');
    expect(linhas[1].textContent).toContain('R$ 241,64');
    expect(campo('#valor-total-os').textContent).toContain('R$ 258,31');
  });

  it('remove um item da lista', async () => {
    await abrir('/ordens-servico/nova');
    await escolher('#campo-contratoId', 'c1');
    await adicionarItem();
    expect(el.querySelectorAll('tbody tr')).toHaveLength(2);
    const remover = Array.from(el.querySelectorAll('tbody button')).find((b) => b.textContent?.trim().startsWith('Remover'));
    (remover as HTMLButtonElement).click();
    await atualizar();
    expect(el.querySelectorAll('tbody tr')).toHaveLength(1);
  });

  it('mostra o saldo disponível da ESP escolhida', async () => {
    await abrir('/ordens-servico/nova');
    await escolher('#campo-projetoId', 'p1');
    await escolher('#campo-espId', 'e2');
    expect(campo('#saldo-esp').textContent).toContain('R$ 9.000,00');
  });

  it('número 1-2026 mostra a mensagem de formato sem chamar a API e foca o campo', async () => {
    await abrir('/ordens-servico/nova');
    await digitar('#campo-numero', '1-2026');
    salvar();
    await atualizar();
    expect(el.textContent).toContain('Use o formato número/ano, por exemplo 12/2026.');
    const numero = campo('#campo-numero');
    expect(numero.getAttribute('aria-invalid')).toBe('true');
    const descricao = numero.getAttribute('aria-describedby') ?? '';
    expect(descricao.split(' ')).toContain('erro-numero');
    expect(el.querySelector('#erro-numero')?.textContent).toContain('Use o formato número/ano');
    expect(document.activeElement).toBe(numero);
    http.expectNone((r) => r.method !== 'GET');
  });

  it('mostra as mensagens de campo obrigatório, SEI e horas', async () => {
    await abrir('/ordens-servico/nova');
    await digitar('#campo-processoSei', '123');
    await escolher('#campo-contratoId', 'c1');
    await escolher('#item-0-itemContratoId', 'ic1');
    await digitar('#item-0-horas', '0');
    salvar();
    await atualizar();
    expect(campo('#erro-processoSei').textContent).toContain('Use o formato 359.NNNNNNNN/AAAA-NN.');
    expect(campo('#erro-projetoId').textContent).toContain('Preencha este campo.');
    expect(campo('#erro-item-0-horas').textContent).toContain('Informe horas maiores que zero.');
    expect(campo('#item-0-horas').getAttribute('aria-invalid')).toBe('true');
    http.expectNone((r) => r.method !== 'GET');
  });

  it('cria a OS enviando as horas como número e vai para o detalhe', async () => {
    await abrir('/ordens-servico/nova');
    await preencherValido();
    await digitar('#item-0-horas', '7.25');
    salvar();
    await atualizar();
    const req = http.expectOne('/api/ordens-servico');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      numero: '8/2026',
      processoSei: '359.00000008/2026-08',
      contratoId: 'c1',
      projetoId: 'p1',
      espId: 'e1',
      unidadeId: 'u2',
      vigenciaInicio: '2026-02-01',
      vigenciaFim: '2026-11-30',
      itens: [{ itemContratoId: 'ic1', horas: 7.25 }],
    });
    const botao = campo<HTMLButtonElement>('button[type="submit"]');
    expect(botao.textContent).toContain('Salvando...');
    expect(botao.getAttribute('aria-busy')).toBe('true');
    expect(botao.disabled).toBe(true);
    req.flush({ id: 'os-9' });
    await atualizar();
    expect(TestBed.inject(Router).url).toBe('/ordens-servico/os-9');
  });

  it('resposta 422 mostra a mensagem do servidor acima do botão salvar e não sai da tela', async () => {
    await abrir('/ordens-servico/nova');
    await preencherValido();
    salvar();
    await atualizar();
    http
      .expectOne('/api/ordens-servico')
      .flush(
        { codigo: 'OS_ESP_SEM_SALDO', mensagem: 'A ESP não tem saldo para esta OS.' },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
    await atualizar();
    const alerta = campo('.alerta--erro');
    expect(alerta.getAttribute('role')).toBe('alert');
    expect(alerta.textContent).toContain('A ESP não tem saldo para esta OS.');
    const botao = campo<HTMLButtonElement>('button[type="submit"]');
    expect(alerta.compareDocumentPosition(botao) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(botao.textContent).toContain('Salvar OS');
    expect(botao.disabled).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/ordens-servico/nova');
  });

  describe('edição', () => {
    it('vem preenchido com o detalhe da OS', async () => {
      await abrir('/ordens-servico/os-1/editar', detalhe);
      expect(el.querySelector('h1')?.textContent).toContain('Editar OS 7/2026');
      expect(campo('#campo-numero').value).toBe('7/2026');
      expect(campo('#campo-processoSei').value).toBe('359.00000007/2026-07');
      expect(campo<HTMLSelectElement>('#campo-contratoId').value).toBe('c1');
      expect(campo<HTMLSelectElement>('#campo-projetoId').value).toBe('p1');
      expect(campo<HTMLSelectElement>('#campo-espId').value).toBe('e1');
      expect(campo<HTMLSelectElement>('#campo-unidadeId').value).toBe('u2');
      expect(campo('#campo-vigenciaInicio').value).toBe('2026-02-01');
      expect(campo('#campo-vigenciaFim').value).toBe('2026-11-30');
      expect(campo<HTMLSelectElement>('#item-0-itemContratoId').value).toBe('ic1');
      expect(campo('#item-0-horas').value).toBe('100');
      expect(campo<HTMLSelectElement>('#item-1-itemContratoId').value).toBe('ic2');
      expect(campo('#item-1-horas').value).toBe('50');
      expect(campo('#valor-total-os').textContent).toContain('R$ 14.000,00');
    });

    it('soma ao disponível do contrato as horas que a OS já tinha no item', async () => {
      await abrir('/ordens-servico/os-1/editar', detalhe);
      // ic1: 150 do servidor + 100 que a OS já tem; ic2: 100 + 50
      expect(el.querySelectorAll('tbody tr')[0].textContent).toContain('250,00 h');
      expect(el.querySelectorAll('tbody tr')[1].textContent).toContain('150,00 h');
    });

    it('avisa que o valor atual já está reservado na ESP da OS, mas não em outra', async () => {
      await abrir('/ordens-servico/os-1/editar', detalhe);
      expect(campo('#saldo-esp').textContent).toContain('R$ 36.000,00');
      expect(el.textContent).toContain('O valor atual desta OS (R$ 14.000,00) já está reservado nesta ESP.');
      await escolher('#campo-espId', 'e2');
      expect(el.textContent).not.toContain('já está reservado nesta ESP');
    });

    it('salva com PUT e volta ao detalhe', async () => {
      await abrir('/ordens-servico/os-1/editar', detalhe);
      await digitar('#item-1-horas', '60');
      salvar();
      await atualizar();
      const req = http.expectOne('/api/ordens-servico/os-1');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body.itens).toEqual([
        { itemContratoId: 'ic1', horas: 100 },
        { itemContratoId: 'ic2', horas: 60 },
      ]);
      req.flush({ id: 'os-1' });
      await atualizar();
      expect(TestBed.inject(Router).url).toBe('/ordens-servico/os-1');
    });
  });

  it('mostra erro de carregamento com Tentar de novo', async () => {
    await harness.navigateByUrl('/ordens-servico/nova');
    el = harness.routeNativeElement as HTMLElement;
    http.expectOne('/api/contratos').flush({ codigo: 'ERRO_INTERNO', mensagem: 'Falhou.' }, { status: 500, statusText: 'x' });
    await atualizar();
    expect(el.querySelector('.alerta--erro')?.textContent).toContain('Falhou.');
    const botao = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Tentar de novo');
    botao?.click();
    // O forkJoin cancelou as outras duas chamadas da primeira tentativa; só as novas ficam abertas.
    const nova = (url: string) => http.match(url).filter((r) => !r.cancelled)[0];
    nova('/api/contratos').flush(contratos);
    nova('/api/projetos').flush(projetos);
    nova('/api/unidades').flush(unidades);
    await atualizar();
    expect(el.querySelector('form')).not.toBeNull();
  });
});
