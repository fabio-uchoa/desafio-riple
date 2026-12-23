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
      {
        id: 'ic1',
        perfil: 'Analista de Sistemas',
        horas: '200.000000',
        valorUnitario: '100.00',
        horasDisponiveis: '150.000000',
      },
      {
        id: 'ic2',
        perfil: 'Desenvolvedor',
        horas: '100.000000',
        valorUnitario: '80.00',
        horasDisponiveis: '100.000000',
      },
      {
        id: 'ic3',
        perfil: 'Preço quebrado',
        horas: '10.000000',
        valorUnitario: '33.33',
        horasDisponiveis: '10.000000',
      },
    ],
  },
  {
    id: 'c2',
    numero: '0002/2026',
    fornecedor: { id: 'f2', razaoSocial: 'Beta Consultoria SA', ativo: false },
    vigenciaInicio: '2026-01-01',
    vigenciaFim: '2026-12-31',
    itens: [
      {
        id: 'ic4',
        perfil: 'Arquiteto',
        horas: '50.000000',
        valorUnitario: '200.00',
        horasDisponiveis: '50.000000',
      },
    ],
  },
];

const projetos: Projeto[] = [
  {
    id: 'p1',
    codigo: 'PRJ-01',
    nome: 'Portal',
    esps: [
      {
        id: 'e1',
        numero: 'ESP-001',
        cliente: 'Secretaria A',
        valorTotal: '50000.00',
        valorComprometido: '14000.00',
        saldoDisponivel: '36000.00',
      },
      {
        id: 'e2',
        numero: 'ESP-002',
        cliente: 'Secretaria A',
        valorTotal: '9000.00',
        valorComprometido: '0.00',
        saldoDisponivel: '9000.00',
      },
    ],
  },
  {
    id: 'p2',
    codigo: 'PRJ-02',
    nome: 'Aplicativo',
    esps: [
      {
        id: 'e3',
        numero: 'ESP-003',
        cliente: 'Secretaria B',
        valorTotal: '1000.00',
        valorComprometido: '0.00',
        saldoDisponivel: '1000.00',
      },
    ],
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
  contrato: {
    id: 'c1',
    numero: '0001/2026',
    vigenciaInicio: '2026-01-01',
    vigenciaFim: '2026-12-31',
  },
  esp: {
    id: 'e1',
    numero: 'ESP-001',
    cliente: 'Secretaria Exemplo',
    saldoDisponivel: '36000.00',
    valorTotal: '50000.00',
    valorDestaOs: '14000.00',
    valorOutrasOs: '0.00',
  },
  unidade: { id: 'u2', nome: 'Coordenação de Sistemas' },
  vigenciaInicio: '2026-02-01',
  vigenciaFim: '2026-11-30',
  itens: [
    {
      id: 'io1',
      itemContratoId: 'ic1',
      perfil: 'Analista de Sistemas',
      horas: '100.000000',
      valorUnitario: '100.00',
      valorTotal: '10000.00',
      horasConsumidas: '0.000000',
      noContrato: {
        horasTotais: '200.000000',
        horasDestaOs: '100.000000',
        horasOutrasOs: '50.000000',
        horasLivres: '50.000000',
      },
      alocados: [],
    },
    {
      id: 'io2',
      itemContratoId: 'ic2',
      perfil: 'Desenvolvedor',
      horas: '50.000000',
      valorUnitario: '80.00',
      valorTotal: '4000.00',
      horasConsumidas: '0.000000',
      noContrato: {
        horasTotais: '100.000000',
        horasDestaOs: '50.000000',
        horasOutrasOs: '0.000000',
        horasLivres: '50.000000',
      },
      alocados: [],
    },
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
    const botao = Array.from(el.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Adicionar item',
    );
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
    expect(el.querySelector('a[href="/ordens-servico"]')?.textContent).toContain(
      'Ordens de serviço',
    );
  });

  describe('link de volta (.voltar)', () => {
    function voltar(): HTMLAnchorElement {
      return campo<HTMLAnchorElement>('a.voltar');
    }

    it('na criação é "Ordens de serviço" e leva à lista', async () => {
      await abrir('/ordens-servico/nova');
      expect(el.querySelectorAll('a.voltar')).toHaveLength(1);
      expect(voltar().textContent?.trim()).toBe('Ordens de serviço');
      expect(voltar().getAttribute('href')).toBe('/ordens-servico');
      // Um nível acima só: sem a trilha de vários níveis.
      expect(el.querySelector('nav.trilha')).toBeNull();
    });

    it('a seta é desenho: o ícone "voltar" fica escondido do leitor de tela', async () => {
      await abrir('/ordens-servico/nova');
      const seta = voltar().querySelector('svg');
      expect(seta?.classList).toContain('icone');
      expect(seta?.getAttribute('aria-hidden')).toBe('true');
      // A seta vem antes do texto, como o "< Ordens de serviço" do esboço.
      expect(voltar().firstElementChild).toBe(seta);
    });

    it('vem antes do título', async () => {
      await abrir('/ordens-servico/nova');
      const h1 = campo<HTMLElement>('h1');
      expect(voltar().compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('na edição é "OS N" e leva ao detalhe da OS', async () => {
      await abrir('/ordens-servico/os-1/editar', detalhe);
      expect(el.querySelectorAll('a.voltar')).toHaveLength(1);
      expect(voltar().textContent?.trim()).toBe('OS 7/2026');
      expect(voltar().getAttribute('href')).toBe('/ordens-servico/os-1');
    });

    it('na edição, enquanto a OS não chega, já leva ao detalhe', async () => {
      await harness.navigateByUrl('/ordens-servico/os-1/editar');
      el = harness.routeNativeElement as HTMLElement;
      expect(voltar().textContent?.trim()).toBe('Voltar à OS');
      expect(voltar().getAttribute('href')).toBe('/ordens-servico/os-1');
      http.expectOne('/api/contratos').flush(contratos);
      http.expectOne('/api/projetos').flush(projetos);
      http.expectOne('/api/unidades').flush(unidades);
      http.expectOne('/api/ordens-servico/os-1').flush(detalhe);
      await atualizar();
      expect(voltar().textContent?.trim()).toBe('OS 7/2026');
    });

    it('clicar volta ao detalhe da OS', async () => {
      await abrir('/ordens-servico/os-1/editar', detalhe);
      voltar().click();
      await atualizar();
      expect(TestBed.inject(Router).url).toBe('/ordens-servico/os-1');
    });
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

  describe('barra fina do disponível', () => {
    function barra(linha = 0): HTMLElement | null {
      return el.querySelectorAll('tbody tr.linha-item')[linha].querySelector('.barra');
    }

    function largura(linha = 0): string {
      return barra(linha)!.querySelector<HTMLElement>('.barra__parte')!.style.width;
    }

    it('só aparece com item escolhido', async () => {
      await abrir('/ordens-servico/nova');
      await escolher('#campo-contratoId', 'c1');
      expect(barra()).toBeNull();
      await escolher('#item-0-itemContratoId', 'ic1');
      expect(barra()).not.toBeNull();
    });

    it('mostra a parte do disponível que a linha pede, com o mesmo em texto', async () => {
      await abrir('/ordens-servico/nova');
      await escolher('#campo-contratoId', 'c1');
      await escolher('#item-0-itemContratoId', 'ic1'); // 150 h disponíveis
      const parte = () => barra()!.querySelector<HTMLElement>('.barra__parte')!;
      expect(largura()).toBe('0%');
      // Sem pedido, a parte sai do fluxo: a barra inteira é o livre, sem o vão entre partes.
      expect(parte().hidden).toBe(true);
      expect(barra()!.getAttribute('role')).toBe('img');
      await digitar('#item-0-horas', '30');
      expect(largura()).toBe('20%');
      expect(parte().hidden).toBe(false);
      expect(barra()!.getAttribute('aria-label')).toBe('Esta OS pede 20% das horas disponíveis');
      await digitar('#item-0-horas', '0,5');
      expect(barra()!.getAttribute('aria-label')).toBe(
        'Esta OS pede menos de 1% das horas disponíveis',
      );
    });

    it('acima do disponível a barra enche e o texto diz quanto, sem regra no front', async () => {
      await abrir('/ordens-servico/nova');
      await escolher('#campo-contratoId', 'c1');
      await escolher('#item-0-itemContratoId', 'ic1');
      await digitar('#item-0-horas', '300');
      expect(largura()).toBe('100%');
      expect(barra()!.getAttribute('aria-label')).toBe('Esta OS pede 200% das horas disponíveis');
      expect(el.querySelector('#erro-item-0-horas')).toBeNull();
    });

    it('na edição conta as horas que a OS já tinha no item', async () => {
      await abrir('/ordens-servico/os-1/editar', detalhe);
      // ic1: 150 + 100 = 250 disponíveis, 100 pedidas
      expect(largura(0)).toBe('40%');
    });

    function chave(): HTMLElement | null {
      return el.querySelector('ul.chave');
    }

    it('tem chave: cobalto é "Esta OS" e o livre é "Disponível", com as mesmas cores da barra', async () => {
      await abrir('/ordens-servico/nova');
      await escolher('#campo-contratoId', 'c1');
      expect(chave()).not.toBeNull();
      const itens = [...chave()!.querySelectorAll('.chave__item')];
      expect(
        itens.map((li) => [
          li.textContent?.trim(),
          [...li.querySelector('.amostra')!.classList].find((c) => c.startsWith('amostra--')),
        ]),
      ).toEqual([
        // amostra--consumo é a cor de .barra__parte; amostra--livre é o resto da .barra--partes.
        ['Esta OS', 'amostra--consumo'],
        ['Disponível', 'amostra--livre'],
      ]);
      await escolher('#item-0-itemContratoId', 'ic1');
      expect(barra()!.classList).toContain('barra--partes');
      expect(barra()!.classList).toContain('barra--fina');
      // A chave fica fora da tabela: o <thead> some no celular e ela tem de continuar visível.
      expect(chave()!.closest('table')).toBeNull();
      expect(
        chave()!.compareDocumentPosition(campo('table')) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('sem contrato escolhido não há chave, como não há barra', async () => {
      await abrir('/ordens-servico/nova');
      expect(chave()).toBeNull();
      await escolher('#campo-contratoId', 'c1');
      expect(chave()).not.toBeNull();
    });

    it('na edição a chave já aparece com as barras', async () => {
      await abrir('/ordens-servico/os-1/editar', detalhe);
      expect(chave()).not.toBeNull();
      expect(barra(0)).not.toBeNull();
    });
  });

  describe('linha de total da OS', () => {
    function texto(id: string): string {
      return (campo(id).textContent ?? '').replace(/\s+/g, ' ').trim();
    }

    it('fica no rodapé da tabela de itens, com rótulo de linha', async () => {
      await abrir('/ordens-servico/nova');
      const linha = campo<HTMLTableRowElement>('tfoot tr.linha-total');
      expect(linha.querySelector('th[scope="row"]')?.textContent?.trim()).toBe('Total da OS');
      expect(linha.contains(campo('#horas-total-os'))).toBe(true);
      expect(linha.contains(campo('#valor-total-os'))).toBe(true);
    });

    it('soma as horas e o valor das linhas', async () => {
      await abrir('/ordens-servico/nova');
      expect(texto('#horas-total-os')).toBe('0,00 h');
      expect(texto('#valor-total-os')).toBe('R$ 0,00');
      await escolher('#campo-contratoId', 'c1');
      await escolher('#item-0-itemContratoId', 'ic1');
      await digitar('#item-0-horas', '100');
      await adicionarItem();
      await escolher('#item-1-itemContratoId', 'ic2');
      await digitar('#item-1-horas', '27,25');
      expect(texto('#horas-total-os')).toBe('127,25 h');
      expect(texto('#valor-total-os')).toBe('R$ 12.180,00');
    });

    it('horas inválidas ficam fora da soma; horas sem item entram nas horas, não no valor', async () => {
      await abrir('/ordens-servico/nova');
      await escolher('#campo-contratoId', 'c1');
      await escolher('#item-0-itemContratoId', 'ic1');
      await digitar('#item-0-horas', 'abc');
      await adicionarItem();
      await digitar('#item-1-horas', '5');
      expect(texto('#horas-total-os')).toBe('5,00 h');
      expect(texto('#valor-total-os')).toBe('R$ 0,00');
    });

    it('na edição começa com o total da OS', async () => {
      await abrir('/ordens-servico/os-1/editar', detalhe);
      expect(texto('#horas-total-os')).toBe('150,00 h');
      expect(texto('#valor-total-os')).toBe('R$ 14.000,00');
    });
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
    const remover = Array.from(el.querySelectorAll('tbody button')).find((b) =>
      b.textContent?.trim().startsWith('Remover'),
    );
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
    expect(campo('#erro-projetoId').textContent).toContain('Selecione o projeto.');
    expect(campo('#erro-item-0-horas').textContent).toContain('Informe horas maiores que zero.');
    expect(campo('#item-0-horas').getAttribute('aria-invalid')).toBe('true');
    http.expectNone((r) => r.method !== 'GET');
  });

  it('cada campo obrigatório vazio tem a sua mensagem', async () => {
    await abrir('/ordens-servico/nova');
    await escolher('#campo-contratoId', 'c1');
    salvar();
    await atualizar();
    const esperado: Record<string, string> = {
      'erro-numero': 'Informe o número da OS.',
      'erro-processoSei': 'Informe o processo SEI.',
      'erro-projetoId': 'Selecione o projeto.',
      'erro-espId': 'Selecione a ESP.',
      'erro-unidadeId': 'Selecione a unidade.',
      'erro-vigenciaInicio': 'Informe a data de início.',
      'erro-vigenciaFim': 'Informe a data de fim.',
      'erro-item-0-itemContratoId': 'Selecione o item do contrato.',
      'erro-item-0-horas': 'Informe horas maiores que zero.',
    };
    for (const [id, msg] of Object.entries(esperado))
      expect(campo('#' + id).textContent?.trim()).toBe(msg);
    expect(el.textContent).not.toContain('Preencha este campo.');
    await escolher('#campo-contratoId', '');
    salvar();
    await atualizar();
    expect(campo('#erro-contratoId').textContent?.trim()).toBe('Selecione o contrato.');
  });

  describe('horas em formato brasileiro', () => {
    it('o campo é texto com teclado decimal, alinhado à direita, sem required nativo', async () => {
      await abrir('/ordens-servico/nova');
      const horas = campo('#item-0-horas');
      expect(horas.type).toBe('text');
      expect(horas.getAttribute('inputmode')).toBe('decimal');
      expect(horas.hasAttribute('required')).toBe(false);
      expect(horas.getAttribute('aria-required')).toBe('true');
    });

    it.each([
      ['7,25', 7.25],
      ['7.25', 7.25],
      ['120', 120],
      [' 0,5 ', 0.5],
    ])('aceita "%s" como %s e envia número JSON', async (texto, numero) => {
      await abrir('/ordens-servico/nova');
      await preencherValido();
      await digitar('#item-0-horas', texto);
      salvar();
      await atualizar();
      const req = http.expectOne('/api/ordens-servico');
      expect(req.request.body.itens).toEqual([{ itemContratoId: 'ic1', horas: numero }]);
      req.flush({ id: 'os-9' });
      await atualizar();
    });

    it.each(['', '0', '0,00', '-5', 'abc', '1,2,3'])(
      '"%s" mostra "Informe horas maiores que zero."',
      async (texto) => {
        await abrir('/ordens-servico/nova');
        await preencherValido();
        await digitar('#item-0-horas', texto);
        salvar();
        await atualizar();
        expect(campo('#erro-item-0-horas').textContent?.trim()).toBe(
          'Informe horas maiores que zero.',
        );
        http.expectNone((r) => r.method !== 'GET');
      },
    );

    it('mais de 6 casas decimais mostra "Use no máximo 6 casas decimais."', async () => {
      await abrir('/ordens-servico/nova');
      await preencherValido();
      await digitar('#item-0-horas', '1,1234567');
      salvar();
      await atualizar();
      expect(campo('#erro-item-0-horas').textContent?.trim()).toBe(
        'Use no máximo 6 casas decimais.',
      );
      await digitar('#item-0-horas', '1,123456');
      expect(el.querySelector('#erro-item-0-horas')).toBeNull();
    });

    it('o valor do item usa a vírgula digitada', async () => {
      await abrir('/ordens-servico/nova');
      await escolher('#campo-contratoId', 'c1');
      await escolher('#item-0-itemContratoId', 'ic1');
      await digitar('#item-0-horas', '7,5');
      expect(el.querySelector('tbody tr')?.textContent).toContain('R$ 750,00');
    });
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

    it('o cabeçalho mostra a situação da OS em texto, não só em cor', async () => {
      await abrir('/ordens-servico/os-1/editar', { ...detalhe, situacao: 'suspensa' });
      const situacao = campo<HTMLElement>('.cabecalho-pagina .situacao');
      expect(situacao.classList).toContain('situacao--suspensa');
      expect(situacao.textContent?.trim()).toBe('Suspensa');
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
      expect(el.textContent).toContain(
        'O valor atual desta OS (R$ 14.000,00) já está reservado nesta ESP.',
      );
      await escolher('#campo-espId', 'e2');
      expect(el.textContent).not.toContain('já está reservado nesta ESP');
    });

    it('preenche as horas com vírgula', async () => {
      const os = {
        ...detalhe,
        itens: [{ ...detalhe.itens[0], horas: '7.250000' }, detalhe.itens[1]],
      };
      await abrir('/ordens-servico/os-1/editar', os);
      expect(campo('#item-0-horas').value).toBe('7,25');
      expect(campo('#item-1-horas').value).toBe('50');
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

  describe('regras da edição', () => {
    const comPessoas: DetalheOs = {
      ...detalhe,
      itens: [
        {
          ...detalhe.itens[0],
          alocados: [
            { pessoaId: 'a', nome: 'Ana' },
            { pessoaId: 'b', nome: 'Bruno' },
          ],
        },
        { ...detalhe.itens[1], alocados: [{ pessoaId: 'c', nome: 'Caio' }] },
      ],
    };

    function botaoDe(texto: string, raiz: ParentNode = el): HTMLButtonElement {
      const b = Array.from(raiz.querySelectorAll('button')).find((x) =>
        x.textContent?.trim().startsWith(texto),
      );
      if (!b) throw new Error(`Não achei o botão ${texto}`);
      return b as HTMLButtonElement;
    }

    it.each([
      ['concluida', 'concluída'],
      ['cancelada', 'cancelada'],
    ] as const)(
      'OS %s não mostra o formulário, só o aviso e o link Ver a OS',
      async (situacao, extenso) => {
        await abrir('/ordens-servico/os-1/editar', { ...detalhe, situacao });
        expect(el.querySelector('form')).toBeNull();
        const alerta = campo('.alerta');
        expect(alerta.textContent).toContain(
          `Esta OS está ${extenso} e não pode mais ser editada.`,
        );
        const link = Array.from(alerta.querySelectorAll('a')).find(
          (a) => a.textContent?.trim() === 'Ver a OS',
        );
        expect(link?.getAttribute('href')).toBe('/ordens-servico/os-1');
      },
    );

    it('OS suspensa continua editável', async () => {
      await abrir('/ordens-servico/os-1/editar', { ...detalhe, situacao: 'suspensa' });
      expect(el.querySelector('form')).not.toBeNull();
    });

    it('com pessoas alocadas, Contrato, Projeto e ESP ficam desabilitados com a ajuda, e vão no PUT', async () => {
      await abrir('/ordens-servico/os-1/editar', comPessoas);
      for (const id of ['#campo-contratoId', '#campo-projetoId', '#campo-espId']) {
        expect(campo<HTMLSelectElement>(id).disabled).toBe(true);
        expect(campo(id).getAttribute('aria-describedby')).toContain('ajuda-trava');
      }
      expect(campo<HTMLSelectElement>('#campo-unidadeId').disabled).toBe(false);
      expect(campo('#ajuda-trava').textContent?.trim()).toBe(
        'Há pessoas alocadas nesta OS. Para trocar contrato, projeto ou ESP, remova as alocações antes.',
      );
      salvar();
      await atualizar();
      const req = http.expectOne('/api/ordens-servico/os-1');
      expect(req.request.body).toMatchObject({ contratoId: 'c1', projetoId: 'p1', espId: 'e1' });
      req.flush({ id: 'os-1' });
      await atualizar();
    });

    it.each([
      ['ninguém mais alocado', detalhe],
      ['gente ainda alocada', comPessoas],
    ])(
      'com horas lançadas e %s, os três continuam travados, e a ajuda não manda remover alocações',
      async (_caso, os) => {
        await abrir('/ordens-servico/os-1/editar', { ...os, horasConsumidas: '8.000000' });
        for (const id of ['#campo-contratoId', '#campo-projetoId', '#campo-espId']) {
          expect(campo<HTMLSelectElement>(id).disabled).toBe(true);
          expect(campo(id).getAttribute('aria-describedby')).toContain('ajuda-trava');
        }
        expect(campo('#ajuda-trava').textContent?.trim()).toBe(
          'Esta OS já tem horas lançadas, por isso contrato, projeto e ESP não podem mudar.',
        );
      },
    );

    it('sem pessoas alocadas nem horas lançadas, os campos continuam habilitados e sem a ajuda', async () => {
      await abrir('/ordens-servico/os-1/editar', detalhe);
      expect(campo<HTMLSelectElement>('#campo-contratoId').disabled).toBe(false);
      expect(el.querySelector('#ajuda-trava')).toBeNull();
    });

    it('a linha mostra quantas pessoas estão alocadas', async () => {
      await abrir('/ordens-servico/os-1/editar', comPessoas);
      const linhas = el.querySelectorAll('tbody tr');
      expect(linhas[0].textContent).toContain('2 pessoas alocadas');
      expect(linhas[1].textContent).toContain('1 pessoa alocada');
      expect(linhas[1].textContent).not.toContain('1 pessoas');
    });

    it('empilha a tabela de itens no celular: data-rotulo igual ao th nas células de dado', async () => {
      await abrir('/ordens-servico/os-1/editar', comPessoas);
      const tabela = campo<HTMLTableElement>('table');
      expect(tabela.classList).toContain('tabela--empilhada');
      expect(tabela.getAttribute('role')).toBe('table');
      const cabecalhos = [...tabela.querySelectorAll('th[scope="col"]')].map((th) =>
        th.textContent?.trim(),
      );
      expect(cabecalhos).toEqual([
        'Item do contrato',
        'Horas',
        'Disponível no contrato',
        'Valor do item',
        'Ações',
      ]);
      const linhas = [...tabela.querySelectorAll('tbody tr.linha-item')];
      expect(linhas.length).toBe(2);
      for (const linha of linhas) {
        const celulas = [...linha.querySelectorAll('td')];
        expect(celulas).toHaveLength(5);
        // Horas, Disponível e Valor: o rótulo do cartão é o th da coluna.
        expect(celulas.slice(1, 4).map((td) => td.getAttribute('data-rotulo'))).toEqual(
          cabecalhos.slice(1, 4),
        );
        // Item: o rótulo é um <label> de verdade (teste abaixo), não o data-rotulo.
        expect(celulas[0].hasAttribute('data-rotulo')).toBe(false);
        // Ações: o botão já diz o que faz; a célula não ganha o rótulo "Ações" no cartão.
        expect(celulas[4].hasAttribute('data-rotulo')).toBe(false);
        expect(celulas[4].querySelector('button')?.textContent).toContain('Remover');
      }
    });

    it('no cartão do celular, "Item do contrato" é o rótulo visível do select de cada linha', async () => {
      await abrir('/ordens-servico/os-1/editar', comPessoas);
      const linhas = [...el.querySelectorAll('tbody tr.linha-item')];
      expect(linhas.length).toBe(2);
      for (const [i, linha] of linhas.entries()) {
        const rotulo = linha.querySelector<HTMLLabelElement>('td.coluna-item label');
        const select = campo<HTMLSelectElement>(`#item-${i}-itemContratoId`);
        expect(rotulo?.textContent?.trim()).toBe('Item do contrato');
        expect(rotulo?.htmlFor).toBe(select.id);
        expect(rotulo?.control).toBe(select);
        // O nome acessível segue dizendo a linha e contém o texto visível do rótulo.
        expect(select.getAttribute('aria-label')).toBe(`Item do contrato, linha ${i + 1}`);
      }
    });

    it('o texto de pessoas alocadas entra no aria-describedby do select de item da linha', async () => {
      await abrir('/ordens-servico/os-1/editar', comPessoas);
      for (const [i, texto] of ['2 pessoas alocadas', '1 pessoa alocada'].entries()) {
        const select = campo(`#item-${i}-itemContratoId`);
        const ids = (select.getAttribute('aria-describedby') ?? '').split(' ');
        const ajuda = ids
          .map((id) => el.querySelector(`#${id}`))
          .find((n) => n?.textContent?.trim() === texto);
        expect(ajuda).toBeTruthy();
      }
    });

    it('abrir uma segunda confirmação em outra linha desfaz a primeira como Voltar', async () => {
      await abrir('/ordens-servico/os-1/editar', comPessoas);
      await escolher('#item-0-itemContratoId', 'ic3');
      expect(el.querySelectorAll('.confirmacao')).toHaveLength(1);
      expect(campo('.confirmacao').textContent).toContain('Trocar o item Analista de Sistemas?');

      botaoDe('Remover', el.querySelectorAll('tbody tr.linha-item')[1]).click();
      await atualizar();
      expect(el.querySelectorAll('.confirmacao')).toHaveLength(1);
      expect(campo('.confirmacao').textContent).toContain('Remover o item Desenvolvedor?');
      expect(campo<HTMLSelectElement>('#item-0-itemContratoId').value).toBe('ic1');

      // e o caminho inverso: trocar numa linha com a remoção da outra aberta
      await escolher('#item-0-itemContratoId', 'ic3');
      expect(el.querySelectorAll('.confirmacao')).toHaveLength(1);
      expect(campo('.confirmacao').textContent).toContain('Trocar o item Analista de Sistemas?');
      expect(el.querySelectorAll('tbody tr.linha-item')).toHaveLength(2);
    });

    it('remover linha com pessoas pede confirmação em linha; Voltar mantém, Sim remove', async () => {
      await abrir('/ordens-servico/os-1/editar', comPessoas);
      botaoDe('Remover').click();
      await atualizar();
      const conf = campo('.confirmacao');
      expect(conf.textContent).toContain(
        'Remover o item Analista de Sistemas? As 2 pessoas alocadas nele saem da OS ao salvar.',
      );
      expect(el.querySelectorAll('tbody tr.linha-item')).toHaveLength(2);
      botaoDe('Voltar', conf).click();
      await atualizar();
      expect(el.querySelector('.confirmacao')).toBeNull();
      expect(el.querySelectorAll('tbody tr.linha-item')).toHaveLength(2);

      botaoDe('Remover').click();
      await atualizar();
      botaoDe('Sim, remover o item').click();
      await atualizar();
      expect(el.querySelector('.confirmacao')).toBeNull();
      expect(el.querySelectorAll('tbody tr.linha-item')).toHaveLength(1);
      expect(campo<HTMLSelectElement>('#item-0-itemContratoId').value).toBe('ic2');
    });

    it('trocar o item de linha com pessoas pede confirmação; Voltar desfaz, Sim troca', async () => {
      await abrir('/ordens-servico/os-1/editar', comPessoas);
      await escolher('#item-0-itemContratoId', 'ic3');
      const conf = campo('.confirmacao');
      expect(conf.textContent).toContain(
        'Trocar o item Analista de Sistemas? As 2 pessoas alocadas nele saem da OS ao salvar.',
      );
      botaoDe('Voltar', conf).click();
      await atualizar();
      expect(el.querySelector('.confirmacao')).toBeNull();
      expect(campo<HTMLSelectElement>('#item-0-itemContratoId').value).toBe('ic1');

      await escolher('#item-0-itemContratoId', 'ic3');
      botaoDe('Sim, trocar o item').click();
      await atualizar();
      expect(el.querySelector('.confirmacao')).toBeNull();
      expect(campo<HTMLSelectElement>('#item-0-itemContratoId').value).toBe('ic3');
      expect(el.querySelectorAll('tbody tr')[0].textContent).not.toContain('pessoas alocadas');
    });

    it('linha sem pessoas troca e remove sem perguntar', async () => {
      await abrir('/ordens-servico/os-1/editar', detalhe);
      await escolher('#item-0-itemContratoId', 'ic3');
      expect(el.querySelector('.confirmacao')).toBeNull();
      botaoDe('Remover').click();
      await atualizar();
      expect(el.querySelector('.confirmacao')).toBeNull();
      expect(el.querySelectorAll('tbody tr')).toHaveLength(1);
    });
  });

  describe('contrato de fornecedor inativo', () => {
    function opcao(valor: string): HTMLOptionElement {
      return campo<HTMLOptionElement>(`#campo-contratoId option[value="${valor}"]`);
    }

    it('na criação a opção diz "(fornecedor inativo)" e fica desabilitada', async () => {
      await abrir('/ordens-servico/nova');
      expect(opcao('c2').textContent?.trim().endsWith('(fornecedor inativo)')).toBe(true);
      expect(opcao('c2').disabled).toBe(true);
      expect(opcao('c1').textContent).not.toContain('inativo');
      expect(opcao('c1').disabled).toBe(false);
    });

    it('na edição, o contrato atual da OS com fornecedor inativo fica habilitado e selecionado', async () => {
      const inativoAtual = { ...detalhe, contrato: { ...detalhe.contrato, id: 'c2' }, itens: [] };
      await abrir('/ordens-servico/os-1/editar', inativoAtual);
      expect(opcao('c2').disabled).toBe(false);
      expect(opcao('c2').textContent).toContain('(fornecedor inativo)');
      expect(campo<HTMLSelectElement>('#campo-contratoId').value).toBe('c2');
    });

    it('na edição, outro contrato de fornecedor inativo continua desabilitado', async () => {
      await abrir('/ordens-servico/os-1/editar', detalhe);
      expect(opcao('c2').disabled).toBe(true);
    });
  });

  describe('itens, vigência e Voltar', () => {
    it('opções já escolhidas em outra linha ficam desabilitadas', async () => {
      await abrir('/ordens-servico/nova');
      await escolher('#campo-contratoId', 'c1');
      await escolher('#item-0-itemContratoId', 'ic1');
      await adicionarItem();
      const emOutra = (sel: string, valor: string) =>
        campo<HTMLOptionElement>(`${sel} option[value="${valor}"]`).disabled;
      expect(emOutra('#item-1-itemContratoId', 'ic1')).toBe(true);
      expect(emOutra('#item-1-itemContratoId', 'ic2')).toBe(false);
      expect(emOutra('#item-0-itemContratoId', 'ic1')).toBe(false);
    });

    it('mostra a vigência do contrato e limita as datas com min e max', async () => {
      await abrir('/ordens-servico/nova');
      expect(el.textContent).not.toContain('Vigência do contrato:');
      expect(campo('#campo-vigenciaInicio').hasAttribute('min')).toBe(false);
      await escolher('#campo-contratoId', 'c1');
      expect(el.textContent).toContain('Vigência do contrato: 01/01/2026 a 31/12/2026.');
      for (const id of ['#campo-vigenciaInicio', '#campo-vigenciaFim']) {
        expect(campo(id).getAttribute('min')).toBe('2026-01-01');
        expect(campo(id).getAttribute('max')).toBe('2026-12-31');
        expect(campo(id).getAttribute('aria-describedby')).toContain('ajuda-vigencia');
      }
    });

    it('Voltar sem salvar fica inerte enquanto salva', async () => {
      await abrir('/ordens-servico/nova');
      await preencherValido();
      const voltar = Array.from(el.querySelectorAll('a')).find(
        (a) => a.textContent?.trim() === 'Voltar sem salvar',
      )!;
      expect(voltar.getAttribute('aria-disabled')).toBeNull();
      expect(voltar.getAttribute('href')).toBe('/ordens-servico');
      salvar();
      await atualizar();
      expect(voltar.getAttribute('aria-disabled')).toBe('true');
      expect(voltar.hasAttribute('href')).toBe(false);
      voltar.click();
      await atualizar();
      expect(TestBed.inject(Router).url).toBe('/ordens-servico/nova');
      http.expectOne('/api/ordens-servico');
    });
  });

  it('mostra erro de carregamento com Tentar de novo', async () => {
    await harness.navigateByUrl('/ordens-servico/nova');
    el = harness.routeNativeElement as HTMLElement;
    http
      .expectOne('/api/contratos')
      .flush({ codigo: 'ERRO_INTERNO', mensagem: 'Falhou.' }, { status: 500, statusText: 'x' });
    await atualizar();
    expect(el.querySelector('.alerta--erro')?.textContent).toContain('Falhou.');
    const botao = Array.from(el.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Tentar de novo',
    );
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
