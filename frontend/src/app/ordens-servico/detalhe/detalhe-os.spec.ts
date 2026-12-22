import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DetalheOs, PessoaElegivel, SituacaoOs } from '../ordens-servico.api';
import { fixarHoje, RELOGIO, Relogio } from '../situacao-os';
import { DetalheDaOs as DetalheOsComponent, iniciais } from './detalhe-os';

@Component({ template: 'Lista' })
class ListaStub {}

function detalhe(extra: Partial<DetalheOs> = {}): DetalheOs {
  return {
    id: 'id-1',
    numero: '1/2026',
    processoSei: '359.00000001/2026-01',
    projeto: { id: 'p-1', codigo: 'PRJ-01', nome: 'Portal' },
    fornecedor: { razaoSocial: 'Alfa Sistemas Ltda' },
    situacao: 'ativa',
    horasTotais: '150.000000',
    horasConsumidas: '30.000000',
    saldoHoras: '120.000000',
    valorTotal: '14000.00',
    contrato: {
      id: 'c-1',
      numero: 'CT-01/2025',
      vigenciaInicio: '2025-01-01',
      vigenciaFim: '2027-12-31',
    },
    esp: {
      id: 'e-1',
      numero: 'ESP-10',
      saldoDisponivel: '86000.00',
      valorTotal: '200000.00',
      valorDestaOs: '14000.00',
      valorOutrasOs: '100000.00',
    },
    unidade: { id: 'u-1', nome: 'Diretoria de Tecnologia' },
    vigenciaInicio: '2026-02-01',
    vigenciaFim: '2026-12-31',
    itens: [
      {
        id: 'i-1',
        itemContratoId: 'ic-1',
        perfil: 'Analista de Sistemas',
        horas: '100.000000',
        valorUnitario: '100.00',
        valorTotal: '10000.00',
        horasConsumidas: '20.000000',
        noContrato: {
          horasTotais: '1000.000000',
          horasDestaOs: '100.000000',
          horasOutrasOs: '80.000000',
          horasLivres: '820.000000',
        },
        alocados: [{ pessoaId: 'pe-1', nome: 'Ana Souza' }],
      },
      {
        id: 'i-2',
        itemContratoId: 'ic-2',
        perfil: 'Desenvolvedor',
        horas: '50.000000',
        valorUnitario: '80.00',
        valorTotal: '4000.00',
        horasConsumidas: '10.000000',
        noContrato: {
          horasTotais: '2000.000000',
          horasDestaOs: '50.000000',
          horasOutrasOs: '160.000000',
          horasLivres: '1790.000000',
        },
        alocados: [],
      },
    ],
    ...extra,
  };
}

const ELEGIVEIS: PessoaElegivel[] = [
  { id: 'pe-1', nome: 'Ana Souza', unidadeId: 'u-1' },
  { id: 'pe-2', nome: 'Bruno Lima', unidadeId: 'u-1' },
];

describe('DetalheOs', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        // Vigência da OS de exemplo: 01/02/2026 a 31/12/2026; em 21/12 faltam 10 dias.
        fixarHoje('2026-12-21'),
        provideRouter([
          { path: 'ordens-servico', component: ListaStub },
          { path: 'ordens-servico/:id', component: DetalheOsComponent },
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

  async function abrir(
    os: DetalheOs = detalhe(),
    elegiveis: PessoaElegivel[] = ELEGIVEIS,
    id = 'id-1',
  ): Promise<void> {
    await harness.navigateByUrl(`/ordens-servico/${id}`);
    el = harness.routeNativeElement as HTMLElement;
    http.expectOne(`/api/ordens-servico/${id}`).flush(os);
    if (os.situacao === 'ativa' || os.situacao === 'suspensa') {
      http.expectOne(`/api/ordens-servico/${id}/pessoas-elegiveis`).flush(elegiveis);
    }
    await atualizar();
  }

  function botao(texto: string, raiz: ParentNode = el): HTMLButtonElement | null {
    return (
      Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find(
        (b) => b.textContent?.trim() === texto,
      ) ?? null
    );
  }

  /** Linhas da tabela de itens (a tabela "Parte desta OS" vem antes dela na página). */
  function linhasItens(): HTMLTableRowElement[] {
    return Array.from(el.querySelectorAll<HTMLTableRowElement>('.tabela-itens tbody tr'));
  }

  function texto(seletor: string, raiz: ParentNode = el): string {
    return raiz.querySelector(seletor)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  function textos(seletor: string): string[] {
    return Array.from(el.querySelectorAll(seletor)).map(
      (n) => n.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    );
  }

  it('mostra o esqueleto enquanto carrega', async () => {
    await harness.navigateByUrl('/ordens-servico/id-1');
    el = harness.routeNativeElement as HTMLElement;
    expect(el.querySelector('.esqueleto')?.getAttribute('aria-busy')).toBe('true');
    expect(el.querySelector('.esqueleto')?.textContent).toContain('Carregando...');
    http.expectOne('/api/ordens-servico/id-1');
  });

  it.each([
    ['de itens', '.tabela-itens', 2],
    ['"Parte desta OS"', '.tabela-parte', 3],
  ])(
    'empilha a tabela %s no celular: data-rotulo igual ao th em cada célula, menos a primeira',
    async (_nome, seletor, quantas) => {
      await abrir();
      const tabela = el.querySelector(seletor) as HTMLTableElement;
      expect(tabela.classList).toContain('tabela--empilhada');
      expect(tabela.getAttribute('role')).toBe('table');
      const cabecalhos = [...tabela.querySelectorAll('th[scope="col"]')].map((th) =>
        th.textContent?.trim(),
      );
      const linhas = [...tabela.querySelectorAll('tbody tr')];
      expect(linhas.length).toBe(quantas);
      for (const linha of linhas) {
        const celulas = [...linha.querySelectorAll('td')];
        expect(celulas[0].hasAttribute('data-rotulo')).toBe(false);
        expect(celulas.slice(1).map((td) => td.getAttribute('data-rotulo'))).toEqual(
          cabecalhos.slice(1),
        );
      }
    },
  );

  it('mostra trilha, título, situação, meta, saldo, vínculos e itens', async () => {
    await abrir();
    const trilha = el.querySelector('nav.trilha') as HTMLElement;
    expect(trilha.querySelector('a[href="/ordens-servico"]')?.textContent).toContain(
      'Ordens de serviço',
    );
    expect(texto('[aria-current="page"]', trilha)).toBe('OS 1/2026');
    const h1 = el.querySelector('h1.titulo-os') as HTMLElement;
    expect(h1.textContent).toContain('OS 1/2026');
    expect(texto('.titulo-os__prefixo', h1)).toBe('OS');
    expect(texto('.situacao', h1)).toBe('Ativa');
    expect(h1.querySelector('.situacao')?.classList.contains('situacao--ativa')).toBe(true);
    expect(texto('.meta-os')).toBe(
      'Processo SEI 359.00000001/2026-01 · Alfa Sistemas Ltda · Diretoria de Tecnologia · R$ 14.000,00',
    );
    expect(texto('.meta-os b')).toBe('359.00000001/2026-01');
    const saldo = el.querySelector('.par__saldo') as HTMLElement;
    expect(texto('.numero-grande__valor', saldo)).toBe('120,00');
    expect(texto('.numero-grande__unidade', saldo)).toBe('h');
    expect(el.querySelector('.pxc')?.getAttribute('aria-label')).toBe(
      'Prazo decorrido: 324 de 334 dias, 97%. Horas consumidas: 30,00 h de 150,00 h, 20%.',
    );
    const vinculos = el.querySelector('dl.vinculos')?.textContent ?? '';
    for (const t of [
      '359.00000001/2026-01',
      'PRJ-01',
      'Portal',
      'Alfa Sistemas Ltda',
      'CT-01/2025',
      '01/01/2025',
      '31/12/2027',
      'ESP-10',
      'R$ 86.000,00',
      'Diretoria de Tecnologia',
      '01/02/2026',
      '31/12/2026',
      'R$ 14.000,00',
    ]) {
      expect(vinculos).toContain(t);
    }
    const cabecalhos = textos('.tabela-itens th');
    expect(cabecalhos).toEqual([
      'Item',
      'Horas',
      'Valor/h',
      'Valor',
      'Consumidas',
      'Pessoas alocadas',
      'Alocar pessoa',
    ]);
    expect(el.querySelector('.itens.secao .folha .tabela-itens')).not.toBeNull();
    expect(texto('.itens .secao-cabecalho__meta')).toBe('2 itens');
    const primeira = linhasItens()[0];
    const celulas = Array.from(primeira.querySelectorAll('td')).slice(0, 5);
    expect(celulas.map((td) => td.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Analista de Sistemas',
      '100,00 h',
      'R$ 100,00',
      'R$ 10.000,00',
      '20,00 h',
    ]);
    expect(primeira.textContent).toContain('Ana Souza');
    expect(texto('.pessoa__iniciais', primeira)).toBe('AS');
    expect(primeira.querySelector('.pessoa__iniciais')?.getAttribute('aria-hidden')).toBe('true');
    expect(texto('.ninguem', linhasItens()[1])).toBe('Ninguém alocado neste item.');
    expect(el.querySelector('a[href="/ordens-servico"]')?.textContent).toContain(
      'Ordens de serviço',
    );
  });

  it('calcula as iniciais pelo primeiro e pelo último nome', () => {
    expect(iniciais('Ana Souza')).toBe('AS');
    expect(iniciais('Maria da Silva Pereira')).toBe('MP');
    expect(iniciais('  bruno  ')).toBe('B');
    expect(iniciais('')).toBe('');
  });

  it('OS ativa mostra Suspender, Concluir, Cancelar e Editar', async () => {
    await abrir();
    expect(botao('Suspender')).not.toBeNull();
    expect(botao('Concluir')).not.toBeNull();
    expect(botao('Cancelar')).not.toBeNull();
    expect(botao('Reativar')).toBeNull();
    expect(el.querySelector('a[href="/ordens-servico/id-1/editar"]')?.textContent).toContain(
      'Editar',
    );
    expect(el.textContent).toContain('Alocar pessoa');
  });

  it('OS suspensa mostra só Reativar e Cancelar, e ainda permite editar e alocar', async () => {
    await abrir(detalhe({ situacao: 'suspensa' }));
    expect(botao('Reativar')).not.toBeNull();
    expect(botao('Cancelar')).not.toBeNull();
    expect(botao('Suspender')).toBeNull();
    expect(botao('Concluir')).toBeNull();
    expect(el.querySelector('a[href="/ordens-servico/id-1/editar"]')).not.toBeNull();
    expect(el.textContent).toContain('Alocar pessoa');
  });

  /** Cores das regras do CSS do componente (fora de @media) cujo seletor cita `classe`. */
  function coresDasRegras(classe: string): string[] {
    return Array.from(document.styleSheets)
      .flatMap((folha) => Array.from(folha.cssRules))
      .filter((r): r is CSSStyleRule => r instanceof CSSStyleRule && r.selectorText.includes(classe))
      .map((r) => r.style.getPropertyValue('color'))
      .filter(Boolean);
  }

  it('"Ninguém alocado neste item." fica na cor de texto secundária, não na de atenção', async () => {
    await abrir();
    const ninguem = linhasItens()[1].querySelector('.ninguem') as HTMLElement;
    expect(ninguem.textContent?.trim()).toBe('Ninguém alocado neste item.');
    expect(ninguem.classList).toContain('ninguem--pendente');
    // O jsdom não resolve os tokens: confere a regra do componente que pinta o texto.
    const cores = coresDasRegras('ninguem');
    expect(cores.length).toBeGreaterThan(0);
    expect(cores).toEqual(cores.map(() => 'var(--cor-texto-2)'));
    expect(coresDasRegras('ninguem--pendente')).toEqual(['var(--cor-texto-2)']);
  });

  it.each<SituacaoOs>(['cancelada', 'concluida'])(
    'OS %s não mostra botões de situação, Editar, Alocar pessoa nem Remover, e não busca elegíveis',
    async (situacao) => {
      await abrir(detalhe({ situacao }));
      for (const t of ['Suspender', 'Reativar', 'Concluir', 'Cancelar', 'Remover', 'Alocar']) {
        expect(botao(t)).toBeNull();
      }
      expect(el.querySelector('a[href$="/editar"]')).toBeNull();
      expect(el.textContent).not.toContain('Alocar pessoa');
      expect(el.querySelector('h1 .situacao--' + situacao)).not.toBeNull();
      expect(el.textContent).toContain('Ana Souza');
      // Sem ação pendente: "Ninguém alocado" não ganha a cor de atenção.
      expect(linhasItens()[1].querySelector('.ninguem--pendente')).toBeNull();
      http.verify();
    },
  );

  it('Suspender chama o PATCH direto e recarrega o detalhe', async () => {
    await abrir();
    botao('Suspender')!.click();
    const patch = http.expectOne('/api/ordens-servico/id-1/situacao');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ situacao: 'suspensa' });
    patch.flush({ id: 'id-1', situacao: 'suspensa' });
    http.expectOne('/api/ordens-servico/id-1').flush(detalhe({ situacao: 'suspensa' }));
    await atualizar();
    expect(texto('h1 .situacao')).toBe('Suspensa');
    expect(botao('Reativar')).not.toBeNull();
  });

  it('Cancelar pede confirmação e só chama o PATCH se confirmada', async () => {
    await abrir();
    const origem = botao('Cancelar')!;
    origem.click();
    await atualizar();
    const conf = el.querySelector('.confirmacao') as HTMLElement;
    expect(conf.textContent).toContain(
      'Cancelar a OS 1/2026? As horas voltam para o contrato CT-01/2025 e o valor volta para a ESP-10. Depois de cancelada, ela não pode mais ser editada nem reativada.',
    );
    expect(conf.classList).toContain('confirmacao--perigo');
    expect(botao('Sim, cancelar a OS', conf)?.classList.contains('botao--perigo-cheio')).toBe(true);
    expect(conf.contains(document.activeElement)).toBe(true);
    http.expectNone('/api/ordens-servico/id-1/situacao');

    botao('Voltar', conf)!.click();
    await atualizar();
    expect(el.querySelector('.confirmacao')).toBeNull();
    expect(document.activeElement).toBe(origem);
    http.expectNone('/api/ordens-servico/id-1/situacao');

    origem.click();
    await atualizar();
    botao('Sim, cancelar a OS')!.click();
    const patch = http.expectOne('/api/ordens-servico/id-1/situacao');
    expect(patch.request.body).toEqual({ situacao: 'cancelada' });
    patch.flush({ id: 'id-1', situacao: 'cancelada' });
    http.expectOne('/api/ordens-servico/id-1').flush(detalhe({ situacao: 'cancelada' }));
    await atualizar();
    expect(texto('h1 .situacao')).toBe('Cancelada');
    expect(el.querySelector('.confirmacao')).toBeNull();
    expect(botao('Cancelar')).toBeNull();
  });

  it('Concluir pede confirmação com o número real da OS', async () => {
    await abrir(detalhe({ numero: '7/2026' }));
    botao('Concluir')!.click();
    await atualizar();
    const conf = el.querySelector('.confirmacao') as HTMLElement;
    expect(conf.textContent).toContain(
      'Concluir a OS 7/2026? Depois de concluída, ela não pode mais ser editada nem receber pessoas. O valor continua reservado na ESP.',
    );
    expect(botao('Voltar', conf)).not.toBeNull();
    expect(conf.classList).not.toContain('confirmacao--perigo');
    expect(botao('Concluir')?.classList).toContain('botao--principal');
    http.expectNone('/api/ordens-servico/id-1/situacao');
    botao('Sim, concluir a OS')!.click();
    const patch = http.expectOne('/api/ordens-servico/id-1/situacao');
    expect(patch.request.body).toEqual({ situacao: 'concluida' });
    patch.flush({ id: 'id-1', situacao: 'concluida' });
    http.expectOne('/api/ordens-servico/id-1').flush(detalhe({ situacao: 'concluida' }));
  });

  it('Reativar muda para ativa', async () => {
    await abrir(detalhe({ situacao: 'suspensa' }));
    botao('Reativar')!.click();
    const patch = http.expectOne('/api/ordens-servico/id-1/situacao');
    expect(patch.request.body).toEqual({ situacao: 'ativa' });
    patch.flush({ id: 'id-1', situacao: 'ativa' });
    http.expectOne('/api/ordens-servico/id-1').flush(detalhe());
  });

  it('422 na mudança de situação mostra a mensagem junto das ações', async () => {
    await abrir();
    botao('Suspender')!.click();
    http
      .expectOne('/api/ordens-servico/id-1/situacao')
      .flush(
        { codigo: 'OS_TRANSICAO_INVALIDA', mensagem: 'Transição não permitida.' },
        { status: 422, statusText: 'x' },
      );
    await atualizar();
    // Logo abaixo do cabeçalho com as ações.
    const alerta = el.querySelector('.cabecalho-pagina + .alerta--erro.erro-situacao');
    expect(alerta?.getAttribute('role')).toBe('alert');
    expect(alerta?.textContent).toContain('Transição não permitida.');
  });

  it('422 ao confirmar o cancelamento mantém a confirmação aberta e mostra a mensagem logo abaixo', async () => {
    await abrir();
    botao('Cancelar')!.click();
    await atualizar();
    botao('Sim, cancelar a OS')!.click();
    http
      .expectOne('/api/ordens-servico/id-1/situacao')
      .flush(
        { codigo: 'OS_TRANSICAO_INVALIDA', mensagem: 'A OS já foi cancelada.' },
        { status: 422, statusText: 'x' },
      );
    await atualizar();
    expect(el.querySelector('.confirmacao + .erro-situacao')?.textContent).toContain(
      'A OS já foi cancelada.',
    );
    expect(botao('Sim, cancelar a OS')!.disabled).toBe(false);
  });

  it('oferece só as pessoas elegíveis que ainda não estão no item', async () => {
    await abrir();
    const selects = el.querySelectorAll<HTMLSelectElement>('select');
    expect(selects.length).toBe(2);
    const opcoes = (s: HTMLSelectElement) =>
      Array.from(s.options).map((o) => o.textContent?.trim());
    expect(opcoes(selects[0])).toEqual(['Selecione uma pessoa', 'Bruno Lima']);
    expect(opcoes(selects[1])).toEqual(['Selecione uma pessoa', 'Ana Souza', 'Bruno Lima']);
    expect(el.querySelector('label[for="' + selects[0].id + '"]')?.textContent).toContain(
      'Alocar pessoa',
    );
  });

  it('alocar chama o POST, recarrega e a pessoa aparece no item', async () => {
    await abrir();
    const select = el.querySelectorAll<HTMLSelectElement>('select')[1];
    select.value = 'pe-2';
    select.dispatchEvent(new Event('change'));
    await atualizar();
    const linha = linhasItens()[1] as HTMLElement;
    botao('Alocar', linha)!.click();
    const post = http.expectOne('/api/ordens-servico/id-1/itens/i-2/alocacoes');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ pessoaId: 'pe-2' });
    post.flush({ id: 'a-1' });
    const base = detalhe();
    base.itens[1].alocados = [{ pessoaId: 'pe-2', nome: 'Bruno Lima' }];
    http.expectOne('/api/ordens-servico/id-1').flush(base);
    await atualizar();
    const depois = linhasItens()[1].textContent ?? '';
    expect(depois).toContain('Bruno Lima');
    expect(depois).not.toContain('Ninguém alocado neste item.');
  });

  it('422 na alocação mostra a mensagem do servidor junto do item', async () => {
    await abrir();
    const select = el.querySelectorAll<HTMLSelectElement>('select')[1];
    select.value = 'pe-2';
    select.dispatchEvent(new Event('change'));
    await atualizar();
    botao('Alocar', linhasItens()[1])!.click();
    http
      .expectOne('/api/ordens-servico/id-1/itens/i-2/alocacoes')
      .flush(
        { codigo: 'OS_PESSOA_FORA_DA_UNIDADE', mensagem: 'A pessoa não é da unidade da OS.' },
        { status: 422, statusText: 'x' },
      );
    await atualizar();
    const alerta = linhasItens()[1].querySelector('.alerta--erro');
    expect(alerta?.getAttribute('role')).toBe('alert');
    expect(alerta?.textContent).toContain('A pessoa não é da unidade da OS.');
    expect(linhasItens()[0].querySelector('.alerta--erro')).toBeNull();
  });

  it('remover chama o DELETE com nome acessível que cita pessoa e perfil, e recarrega', async () => {
    await abrir();
    const remover = Array.from(el.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Remover',
    )!;
    expect(remover.getAttribute('aria-label')).toBe(
      'Remover Ana Souza do perfil Analista de Sistemas',
    );
    remover.click();
    const del = http.expectOne('/api/ordens-servico/id-1/itens/i-1/alocacoes/pe-1');
    expect(del.request.method).toBe('DELETE');
    del.flush(null);
    const base = detalhe();
    base.itens[0].alocados = [];
    http.expectOne('/api/ordens-servico/id-1').flush(base);
    await atualizar();
    const linha = linhasItens()[0];
    expect(linha.textContent).toContain('Ninguém alocado neste item.');
    expect(linha.querySelector('ul.pessoas')).toBeNull();
  });

  it('404 mostra o erro e o link de volta', async () => {
    await harness.navigateByUrl('/ordens-servico/nada');
    el = harness.routeNativeElement as HTMLElement;
    http
      .expectOne('/api/ordens-servico/nada')
      .flush(
        { codigo: 'NAO_ENCONTRADO', mensagem: 'Ordem de serviço não encontrada.' },
        { status: 404, statusText: 'x' },
      );
    await atualizar();
    const alerta = el.querySelector('.alerta--erro');
    expect(alerta?.getAttribute('role')).toBe('alert');
    expect(alerta?.textContent).toContain('Ordem de serviço não encontrada.');
    expect(el.querySelector('a[href="/ordens-servico"]')?.textContent).toContain(
      'Ordens de serviço',
    );
    // Tentar de novo não adianta numa OS que não existe: só o caminho de volta.
    expect(botao('Tentar de novo')).toBeNull();
    expect(alerta?.querySelector('a[href="/ordens-servico"]')?.textContent).toContain(
      'Voltar às ordens de serviço',
    );
    expect(el.querySelector('table')).toBeNull();
    expect(el.querySelector('.pxc')).toBeNull();
  });

  it('erro de rede mostra a mensagem de rede e Tentar de novo busca a OS outra vez', async () => {
    await harness.navigateByUrl('/ordens-servico/id-1');
    el = harness.routeNativeElement as HTMLElement;
    http.expectOne('/api/ordens-servico/id-1').error(new ProgressEvent('error'));
    await atualizar();
    expect(el.querySelector('.alerta--erro')?.textContent).toContain(
      'Não foi possível falar com o servidor.',
    );
    botao('Tentar de novo')!.click();
    await atualizar();
    expect(el.querySelector('.esqueleto')).not.toBeNull();
    http.expectOne('/api/ordens-servico/id-1').flush(detalhe());
    http.expectOne('/api/ordens-servico/id-1/pessoas-elegiveis').flush(ELEGIVEIS);
    await atualizar();
    expect(el.querySelector('.alerta--erro')).toBeNull();
    expect(el.querySelector('h1')?.textContent).toContain('OS 1/2026');
  });

  it('navegar entre duas OS recarrega o detalhe', async () => {
    await abrir();
    expect(el.querySelector('h1')?.textContent).toContain('OS 1/2026');
    await TestBed.inject(Router).navigateByUrl('/ordens-servico/id-2');
    http.expectOne('/api/ordens-servico/id-2').flush(detalhe({ id: 'id-2', numero: '2/2026' }));
    http.expectOne('/api/ordens-servico/id-2/pessoas-elegiveis').flush(ELEGIVEIS);
    await atualizar();
    expect(el.querySelector('h1')?.textContent).toContain('OS 2/2026');
  });

  it('resposta atrasada da OS anterior não mexe na tela da nova OS', async () => {
    await abrir();
    botao('Suspender')!.click();
    const patch = http.expectOne('/api/ordens-servico/id-1/situacao');
    await TestBed.inject(Router).navigateByUrl('/ordens-servico/id-2');
    expect(patch.cancelled).toBe(true);
    http.expectOne('/api/ordens-servico/id-2').flush(detalhe({ id: 'id-2', numero: '2/2026' }));
    http.expectOne('/api/ordens-servico/id-2/pessoas-elegiveis').flush(ELEGIVEIS);
    await atualizar();
    expect(el.querySelector('h1')?.textContent).toContain('OS 2/2026');
    expect(botao('Suspender')!.disabled).toBe(false);
    expect(el.querySelector('.alerta--erro')).toBeNull();
    http.verify();
  });

  it('erro atrasado da OS anterior não aparece na nova OS', async () => {
    await abrir();
    const select = el.querySelectorAll<HTMLSelectElement>('select')[1];
    select.value = 'pe-2';
    select.dispatchEvent(new Event('change'));
    await atualizar();
    botao('Alocar', linhasItens()[1])!.click();
    const post = http.expectOne('/api/ordens-servico/id-1/itens/i-2/alocacoes');
    await TestBed.inject(Router).navigateByUrl('/ordens-servico/id-2');
    expect(post.cancelled).toBe(true);
    http.expectOne('/api/ordens-servico/id-2').flush(detalhe({ id: 'id-2', numero: '2/2026' }));
    http.expectOne('/api/ordens-servico/id-2/pessoas-elegiveis').flush(ELEGIVEIS);
    await atualizar();
    expect(el.querySelector('.alerta--erro')).toBeNull();
    expect(el.querySelectorAll<HTMLSelectElement>('select')[1].value).toBe('');
  });

  it('depois de confirmar Cancelar, o foco não fica no body', async () => {
    await abrir();
    botao('Cancelar')!.click();
    await atualizar();
    botao('Sim, cancelar a OS')!.click();
    http
      .expectOne('/api/ordens-servico/id-1/situacao')
      .flush({ id: 'id-1', situacao: 'cancelada' });
    http.expectOne('/api/ordens-servico/id-1').flush(detalhe({ situacao: 'cancelada' }));
    await atualizar();
    expect(document.activeElement).toBe(el.querySelector('h1'));
  });

  it('clique duplo no mesmo ciclo envia uma só requisição de situação', async () => {
    await abrir();
    const b = botao('Suspender')!;
    b.click();
    b.click();
    http.expectOne('/api/ordens-servico/id-1/situacao');
  });

  it('clique duplo em Sim, cancelar a OS envia uma só requisição', async () => {
    await abrir();
    botao('Cancelar')!.click();
    await atualizar();
    const b = botao('Sim, cancelar a OS')!;
    b.click();
    b.click();
    http.expectOne('/api/ordens-servico/id-1/situacao');
  });

  it('clique duplo em Alocar envia um só POST', async () => {
    await abrir();
    const select = el.querySelectorAll<HTMLSelectElement>('select')[1];
    select.value = 'pe-2';
    select.dispatchEvent(new Event('change'));
    await atualizar();
    const b = botao('Alocar', linhasItens()[1])!;
    b.click();
    b.click();
    http.expectOne('/api/ordens-servico/id-1/itens/i-2/alocacoes');
  });

  it('clique duplo em Remover envia um só DELETE', async () => {
    await abrir();
    const b = Array.from(el.querySelectorAll('button')).find(
      (x) => x.textContent?.trim() === 'Remover',
    )!;
    b.click();
    b.click();
    http.expectOne('/api/ordens-servico/id-1/itens/i-1/alocacoes/pe-1');
  });

  describe('saldo por situação', () => {
    it('OS cancelada mostra "—" sem unidade e deixa visível o total devolvido ao contrato', async () => {
      await abrir(
        detalhe({ situacao: 'cancelada', saldoHoras: '150.000000', horasConsumidas: '0.000000' }),
      );
      const saldo = el.querySelector('.par__saldo') as HTMLElement;
      expect(texto('.numero-grande__valor', saldo)).toBe('—');
      expect(saldo.querySelector('.numero-grande__unidade')).toBeNull();
      expect(texto('.numero-grande__rotulo', saldo)).toBe(
        'sem saldo, 150,00 h devolvidas ao contrato',
      );
      expect(saldo.classList).toContain('par__saldo--secundario');
      // O total da OS também fica escrito no consumo do gráfico.
      expect(texto('.pxc__valor--consumo small')).toBe('0,00 h de 150,00 h');
      expect(el.querySelector('.pxc')?.getAttribute('aria-label')).toContain(
        'OS cancelada: 150,00 h devolvidas ao contrato.',
      );
    });

    it('OS concluída mantém o número do saldo, em tom secundário', async () => {
      await abrir(detalhe({ situacao: 'concluida' }));
      const saldo = el.querySelector('.par__saldo') as HTMLElement;
      expect(texto('.numero-grande__valor', saldo)).toBe('120,00');
      expect(saldo.classList).toContain('par__saldo--secundario');
    });

    it('OS ativa mantém o saldo em destaque', async () => {
      await abrir();
      expect(el.querySelector('.par__saldo')?.classList).not.toContain('par__saldo--secundario');
    });
  });

  describe('prazo (hoje fixo em 21/12/2026)', () => {
    it('vigência 01/02/2026 a 31/12/2026: 10 dias para o fim e 324 de 334 dias decorridos', async () => {
      await abrir();
      expect(texto('#titulo-prazo')).toBe('Prazo x consumo de horas');
      expect(texto('.conta .secao-cabecalho__meta')).toBe('Vigência 01/02/2026 a 31/12/2026');
      const prazo = el.querySelector('.par__prazo') as HTMLElement;
      expect(texto('.numero-grande__valor', prazo)).toBe('10');
      expect(texto('.numero-grande__unidade', prazo)).toBe('dias');
      expect(texto('.numero-grande__rotulo', prazo)).toBe('para o fim da vigência');
      // Informação neutra: prazo não gera alerta.
      expect(el.querySelector('.conta .aviso')).toBeNull();
      expect(prazo.className).not.toMatch(/atencao|critico/);

      const pxc = el.querySelector('.pxc') as HTMLElement;
      expect(pxc.getAttribute('role')).toBe('img');
      expect(texto('.pxc__nome--prazo', pxc)).toBe('Prazo decorrido');
      // Hoje conta como decorrido: 334 - 324 = 10, os mesmos dias para o fim.
      expect(texto('.pxc__valor--prazo', pxc)).toBe('324 de 334 dias 97%');
      expect(texto('.pxc__valor--prazo small', pxc)).toBe('324 de 334 dias');
      expect(texto('.pxc__valor--prazo .pxc__pct', pxc)).toBe('97%');
      const barraPrazo = pxc.querySelector('.pxc__barra--prazo') as HTMLElement;
      expect(barraPrazo.classList).toContain('barra--tempo');
      expect((barraPrazo.querySelector('.barra__parte') as HTMLElement).style.width).toBe(
        '97.01%',
      );
      expect(textos('.pxc__eixo span')).toEqual(['01/02/2026', '31/12/2026']);
      const marca = pxc.querySelector('.pxc__hoje .pxc__marca') as HTMLElement;
      expect(marca.textContent?.trim()).toBe('hoje');
      expect(marca.style.left).toBe('97.01%');
    });

    it('um dia só: "1 dia"', async () => {
      await abrir(detalhe({ vigenciaFim: '2026-12-22' }));
      expect(texto('.par__prazo .numero-grande__valor')).toBe('1');
      expect(texto('.par__prazo .numero-grande__unidade')).toBe('dia');
    });

    it('vigência encerrada: dias desde o fim, prazo cheio e sem a marca "hoje"', async () => {
      await abrir(detalhe({ vigenciaInicio: '2026-01-01', vigenciaFim: '2026-06-30' }));
      const prazo = el.querySelector('.par__prazo') as HTMLElement;
      expect(texto('.numero-grande__valor', prazo)).toBe('174');
      expect(texto('.numero-grande__rotulo', prazo)).toBe('desde o fim da vigência');
      expect(texto('.pxc__valor--prazo small')).toBe('181 de 181 dias');
      expect(texto('.pxc__valor--prazo .pxc__pct')).toBe('100%');
      expect(
        (el.querySelector('.pxc__barra--prazo .barra__parte') as HTMLElement).style.width,
      ).toBe('100%');
      expect(el.querySelector('.pxc__hoje')).toBeNull();
    });

    it('vigência que ainda não começou: nada decorrido e sem a marca "hoje"', async () => {
      await abrir(detalhe({ vigenciaInicio: '2027-01-01', vigenciaFim: '2027-12-31' }));
      expect(texto('.par__prazo .numero-grande__valor')).toBe('375');
      expect(texto('.pxc__valor--prazo small')).toBe('0 de 365 dias');
      expect(texto('.pxc__valor--prazo .pxc__pct')).toBe('0%');
      expect(el.querySelector('.pxc__hoje')).toBeNull();
    });

    it('vigência que termina hoje: "0 dias", "termina hoje" e o prazo inteiro decorrido', async () => {
      await abrir(detalhe({ vigenciaFim: '2026-12-21' }));
      expect(texto('.par__prazo .numero-grande__valor')).toBe('0');
      expect(texto('.par__prazo .numero-grande__rotulo')).toBe('a vigência termina hoje');
      expect(texto('.pxc__valor--prazo small')).toBe('324 de 324 dias');
      expect(texto('.pxc__valor--prazo .pxc__pct')).toBe('100%');
      expect(el.querySelector('.pxc__hoje')).not.toBeNull();
    });

    it('vigência de um dia, hoje: "1 de 1 dia"', async () => {
      await abrir(detalhe({ vigenciaInicio: '2026-12-21', vigenciaFim: '2026-12-21' }));
      expect(texto('.pxc__valor--prazo small')).toBe('1 de 1 dia');
      expect(texto('.pxc__valor--prazo .pxc__pct')).toBe('100%');
    });
  });

  describe('consumo de horas', () => {
    function semConsumo(): DetalheOs {
      const os = detalhe({ horasConsumidas: '0.000000', saldoHoras: '150.000000' });
      for (const item of os.itens) item.horasConsumidas = '0.000000';
      return os;
    }

    it('consumo 0: "nada consumido", barra vazia, 0% e nenhum alerta', async () => {
      await abrir(semConsumo());
      expect(texto('.par__saldo .numero-grande__valor')).toBe('150,00');
      expect(texto('.par__saldo .numero-grande__rotulo')).toBe('de saldo, nada consumido');
      expect(texto('.pxc__valor--consumo small')).toBe('0,00 h de 150,00 h');
      expect(texto('.pxc__valor--consumo .pxc__pct')).toBe('0%');
      expect(
        (el.querySelector('.pxc__barra--consumo .barra__parte') as HTMLElement).style.width,
      ).toBe('0%');
      expect(el.querySelector('.aviso-consumo')).toBeNull();
      expect(textos('.por-item__rodape span:first-child')).toEqual([
        '0,00 h consumidas',
        '0,00 h consumidas',
      ]);
    });

    it('com consumo: "X h consumidas", "X h de Y h", barra em cobalto proporcional e percentual', async () => {
      await abrir();
      expect(texto('.par__saldo .numero-grande__rotulo')).toBe('de saldo, 30,00 h consumidas');
      expect(texto('.par__saldo')).not.toContain('nada consumido');
      const barra = el.querySelector('.pxc__barra--consumo') as HTMLElement;
      expect(barra.classList).not.toContain('barra--tempo');
      expect((barra.querySelector('.barra__parte') as HTMLElement).style.width).toBe('20%');
      expect(texto('.pxc__valor--consumo small')).toBe('30,00 h de 150,00 h');
      expect(texto('.pxc__valor--consumo .pxc__pct')).toBe('20%');
      expect(el.querySelector('.aviso-consumo')).toBeNull();
    });

    it('RN-22: 80% das horas dá atenção, com texto e cor no saldo', async () => {
      await abrir(detalhe({ horasConsumidas: '120.000000', saldoHoras: '30.000000' }));
      const aviso = el.querySelector('.aviso-consumo') as HTMLElement;
      expect(aviso.classList).toContain('aviso--atencao');
      expect(aviso.textContent?.trim()).toBe('Consumo em atenção: 80% das horas já foram usadas.');
      expect(aviso.querySelector('svg.icone')).not.toBeNull();
      expect(el.querySelector('.par__saldo')?.classList).toContain('numero-grande--atencao');
    });

    it('RN-22: 90% das horas dá crítico', async () => {
      await abrir(detalhe({ horasConsumidas: '135.000000', saldoHoras: '15.000000' }));
      const aviso = el.querySelector('.aviso-consumo') as HTMLElement;
      expect(aviso.classList).toContain('aviso--critico');
      expect(aviso.textContent?.trim()).toBe('Consumo crítico: 90% das horas já foram usadas.');
      expect(el.querySelector('.par__saldo')?.classList).toContain('numero-grande--critico');
      expect(texto('.pxc__valor--consumo .pxc__pct')).toBe('90%');
    });

    it('84,6 de 100 h é 84%, truncado como na lista, no gráfico e no texto do alerta', async () => {
      await abrir(
        detalhe({
          horasTotais: '100.000000',
          horasConsumidas: '84.600000',
          saldoHoras: '15.400000',
        }),
      );
      expect(texto('.pxc__valor--consumo .pxc__pct')).toBe('84%');
      const aviso = el.querySelector('.aviso-consumo') as HTMLElement;
      expect(aviso.classList).toContain('aviso--atencao');
      expect(aviso.textContent?.trim()).toBe('Consumo em atenção: 84% das horas já foram usadas.');
    });

    it('no limite exato de 85% (2,55 de 3 h) o alerta é crítico e o texto diz 85%', async () => {
      await abrir(
        detalhe({ horasTotais: '3.000000', horasConsumidas: '2.550000', saldoHoras: '0.450000' }),
      );
      const aviso = el.querySelector('.aviso-consumo') as HTMLElement;
      expect(aviso.classList).toContain('aviso--critico');
      expect(aviso.textContent?.trim()).toBe('Consumo crítico: 85% das horas já foram usadas.');
      expect(texto('.pxc__valor--consumo .pxc__pct')).toBe('85%');
    });

    it('OS suspensa não mostra alerta de consumo, mesmo com 90%', async () => {
      await abrir(
        detalhe({ situacao: 'suspensa', horasConsumidas: '135.000000', saldoHoras: '15.000000' }),
      );
      expect(el.querySelector('.aviso-consumo')).toBeNull();
      expect(el.querySelector('.par__saldo')?.className).not.toMatch(/atencao|critico/);
      expect(texto('.pxc__valor--consumo .pxc__pct')).toBe('90%');
    });

    it('OS concluída não mostra alerta de consumo, mesmo acima de 85%', async () => {
      await abrir(
        detalhe({ situacao: 'concluida', horasConsumidas: '135.000000', saldoHoras: '15.000000' }),
      );
      expect(el.querySelector('.aviso-consumo')).toBeNull();
      expect(el.querySelector('.par__saldo')?.classList).not.toContain('numero-grande--critico');
    });

    it('consumo acima do total: o texto diz o percentual real e a barra para em 100%', async () => {
      await abrir(detalhe({ horasConsumidas: '165.000000', saldoHoras: '-15.000000' }));
      expect(texto('.pxc__valor--consumo .pxc__pct')).toBe('110%');
      expect(
        (el.querySelector('.pxc__barra--consumo .barra__parte') as HTMLElement).style.width,
      ).toBe('100%');
    });
  });

  describe('horas por item', () => {
    it('cada item tem perfil, horas, trilho relativo ao maior item e consumo preenchido', async () => {
      const os = detalhe();
      os.itens[1].horasConsumidas = '5.000000';
      await abrir(os);
      expect(texto('#titulo-por-item')).toBe('Horas por item');
      expect(textos('.por-item .chave__item')).toEqual(['Consumidas', 'Saldo']);
      const itens = Array.from(el.querySelectorAll<HTMLElement>('.por-item__item'));
      expect(itens.map((i) => texto('.por-item__topo', i))).toEqual([
        'Analista de Sistemas 100,00 h',
        'Desenvolvedor 50,00 h',
      ]);
      const trilhos = itens.map((i) => i.querySelector('.barra') as HTMLElement);
      expect(trilhos.map((t) => t.style.width)).toEqual(['100%', '50%']);
      expect(
        trilhos.map((t) => (t.querySelector('.barra__parte') as HTMLElement).style.width),
      ).toEqual(['20%', '10%']);
      expect(trilhos.every((t) => t.getAttribute('aria-hidden') === 'true')).toBe(true);
      expect(itens.map((i) => texto('.por-item__rodape', i))).toEqual([
        '20,00 h consumidas R$ 10.000,00',
        '5,00 h consumidas R$ 4.000,00',
      ]);
    });

    it('OS cancelada: chave e rodapé dizem "devolvidas ao contrato" e o trilho não é saldo', async () => {
      await abrir(detalhe({ situacao: 'cancelada' }));
      expect(textos('.por-item .chave__item')).toEqual(['Devolvidas ao contrato']);
      expect(el.querySelector('.por-item .chave .amostra--devolvida')).not.toBeNull();
      expect(el.querySelector('.por-item .chave .amostra--vazia')).toBeNull();
      const itens = Array.from(el.querySelectorAll<HTMLElement>('.por-item__item'));
      expect(itens.map((i) => texto('.por-item__rodape', i))).toEqual([
        'devolvidas ao contrato R$ 10.000,00',
        'devolvidas ao contrato R$ 4.000,00',
      ]);
      const trilhos = itens.map((i) => i.querySelector('.barra') as HTMLElement);
      expect(trilhos.every((t) => t.classList.contains('barra--devolvida'))).toBe(true);
      expect(trilhos.map((t) => t.style.width)).toEqual(['100%', '50%']);
      expect(trilhos.some((t) => t.querySelector('.barra__parte'))).toBe(false);
      expect(el.querySelector('.por-item')?.textContent).not.toContain('Saldo');
    });

    it('OS ativa mantém a chave Consumidas e Saldo e o trilho comum', async () => {
      await abrir();
      expect(el.querySelector('.por-item .barra--devolvida')).toBeNull();
      expect(el.querySelector('.por-item .chave .amostra--vazia')).not.toBeNull();
    });

    it('item com horas fracionadas fica proporcional ao maior (7,25 de 120 h)', async () => {
      const os = detalhe();
      os.itens[0].horas = '120.000000';
      os.itens[1].horas = '7.250000';
      await abrir(os);
      const trilhos = Array.from(el.querySelectorAll<HTMLElement>('.por-item__item .barra'));
      expect(trilhos.map((t) => t.style.width)).toEqual(['100%', '6.04%']);
    });
  });

  describe('parte desta OS no contrato e na ESP', () => {
    function linhasParte(): string[][] {
      return Array.from(el.querySelectorAll('.tabela-parte tbody tr')).map((tr) =>
        Array.from(tr.querySelectorAll('td')).map(
          (td) => td.textContent?.replace(/\s+/g, ' ').trim() ?? '',
        ),
      );
    }

    function barras(): { esta: string | null; outras: string | null; rotulo: string | null }[] {
      return Array.from(el.querySelectorAll<HTMLElement>('.tabela-parte .barra')).map((b) => ({
        esta:
          (b.querySelector('.barra__parte:not(.barra__parte--outras)') as HTMLElement | null)
            ?.style.width ?? null,
        outras: (b.querySelector('.barra__parte--outras') as HTMLElement | null)?.style.width ?? null,
        rotulo: b.getAttribute('aria-label'),
      }));
    }

    it('uma linha por item do contrato, em horas, e a linha da ESP, em reais', async () => {
      await abrir();
      expect(texto('#titulo-parte')).toBe('Parte desta OS no contrato CT-01/2025 e na ESP-10');
      expect(textos('.tabela-parte th')).toEqual([
        'Contrato ou ESP',
        'Total',
        'Distribuição',
        'Esta OS',
        'Outras OS',
        'Livre',
      ]);
      // A chave de cores fica no cabeçalho da seção (o thead some no celular), não no th.
      expect(el.querySelectorAll('.tabela-parte th .amostra').length).toBe(0);
      const chave = el.querySelector('.parte .secao-cabecalho .chave') as HTMLElement;
      expect(chave.getAttribute('aria-label')).toBe('Legenda');
      expect(
        Array.from(chave.querySelectorAll('.chave__item')).map((li) => [
          li.textContent?.trim(),
          Array.from(li.querySelector('.amostra')?.classList ?? []).find((c) =>
            c.startsWith('amostra--'),
          ),
        ]),
      ).toEqual([
        ['Esta OS', 'amostra--consumo'],
        ['Outras OS', 'amostra--outras'],
        ['Livre', 'amostra--vazia'],
      ]);
      expect(linhasParte()).toEqual([
        ['Analista de Sistemas contrato CT-01/2025', '1.000,00 h', '', '100,00 h', '80,00 h', '820,00 h'],
        ['Desenvolvedor contrato CT-01/2025', '2.000,00 h', '', '50,00 h', '160,00 h', '1.790,00 h'],
        ['ESP-10 valor em R$', 'R$ 200.000,00', '', 'R$ 14.000,00', 'R$ 100.000,00', 'R$ 86.000,00'],
      ]);
      expect(barras()).toEqual([
        { esta: '10%', outras: '8%', rotulo: 'Esta OS 10%, outras OS 8%, livre 82%' },
        // Truncado, como todo percentual das telas de OS: 2,5% é 2% e 89,5% é 89%.
        { esta: '2.5%', outras: '8%', rotulo: 'Esta OS 2%, outras OS 8%, livre 89%' },
        { esta: '7%', outras: '50%', rotulo: 'Esta OS 7%, outras OS 50%, livre 43%' },
      ]);
      expect(
        Array.from(el.querySelectorAll('.tabela-parte .barra')).every(
          (b) => b.getAttribute('role') === 'img',
        ),
      ).toBe(true);
      expect(el.querySelector('.parte__nota')).toBeNull();
    });

    it('parte muito pequena aparece como "menos de 1%" na descrição', async () => {
      const os = detalhe();
      os.itens[1].noContrato = {
        horasTotais: '2000.000000',
        horasDestaOs: '7.250000',
        horasOutrasOs: '160.000000',
        horasLivres: '1832.750000',
      };
      await abrir(os);
      expect(barras()[1]).toEqual({
        esta: '0.36%',
        outras: '8%',
        rotulo: 'Esta OS menos de 1%, outras OS 8%, livre 91%',
      });
    });

    it('OS cancelada: esta OS zerada, sem parte desenhada, e a nota de que horas e valor voltaram', async () => {
      const os = detalhe({ situacao: 'cancelada' });
      os.itens[0].noContrato = {
        horasTotais: '1000.000000',
        horasDestaOs: '0.000000',
        horasOutrasOs: '80.000000',
        horasLivres: '920.000000',
      };
      os.itens[1].noContrato = {
        horasTotais: '2000.000000',
        horasDestaOs: '0.000000',
        horasOutrasOs: '160.000000',
        horasLivres: '1840.000000',
      };
      os.esp = { ...os.esp, valorDestaOs: '0.00', saldoDisponivel: '100000.00' };
      await abrir(os);
      expect(texto('.parte__nota')).toBe(
        'A OS foi cancelada: as horas voltaram ao contrato CT-01/2025 e o valor voltou à ESP-10. Por isso a parte desta OS está zerada.',
      );
      expect(linhasParte().map((l) => l[3])).toEqual(['0,00 h', '0,00 h', 'R$ 0,00']);
      expect(linhasParte()[2]).toEqual([
        'ESP-10 valor em R$',
        'R$ 200.000,00',
        '',
        'R$ 0,00',
        'R$ 100.000,00',
        'R$ 100.000,00',
      ]);
      expect(barras().map((b) => b.esta)).toEqual([null, null, null]);
      expect(barras()[2].rotulo).toBe('Esta OS 0%, outras OS 50%, livre 50%');
    });
  });

  describe('vínculos', () => {
    it('lista os oito vínculos na ordem, com o apoio de cada um e sem links', async () => {
      await abrir();
      const dl = el.querySelector('dl.vinculos') as HTMLElement;
      const pares = Array.from(dl.querySelectorAll(':scope > div')).map((d) => [
        texto('dt', d),
        texto('dd', d),
      ]);
      expect(pares).toEqual([
        ['Projeto', 'PRJ-01 Portal'],
        ['Fornecedor', 'Alfa Sistemas Ltda'],
        ['Contrato', 'CT-01/2025 Vigência 01/01/2025 a 31/12/2027'],
        ['ESP', 'ESP-10 Saldo disponível R$ 86.000,00'],
        ['Unidade', 'Diretoria de Tecnologia'],
        ['Processo SEI', '359.00000001/2026-01'],
        ['Vigência da OS', '01/02/2026 a 31/12/2026'],
        ['Valor total', 'R$ 14.000,00'],
      ]);
      expect(texto('dd small', dl)).toBe('Portal');
      expect(dl.querySelector('a')).toBeNull();
    });
  });

  describe('foco depois de alocar e remover', () => {
    it('depois de alocar, o foco vai para o select do item', async () => {
      await abrir();
      const select = el.querySelectorAll<HTMLSelectElement>('select')[1];
      select.value = 'pe-2';
      select.dispatchEvent(new Event('change'));
      await atualizar();
      botao('Alocar', linhasItens()[1])!.click();
      http.expectOne('/api/ordens-servico/id-1/itens/i-2/alocacoes').flush({ id: 'a-1' });
      const base = detalhe();
      base.itens[1].alocados = [{ pessoaId: 'pe-2', nome: 'Bruno Lima' }];
      http.expectOne('/api/ordens-servico/id-1').flush(base);
      await atualizar();
      expect(document.activeElement).toBe(el.querySelector('#pessoa-i-2'));
    });

    it('depois de remover, o foco vai para o próximo Remover da mesma célula', async () => {
      const base = detalhe();
      base.itens[0].alocados = [
        { pessoaId: 'pe-1', nome: 'Ana Souza' },
        { pessoaId: 'pe-2', nome: 'Bruno Lima' },
      ];
      await abrir(base);
      const primeiro = el.querySelector(
        'button[aria-label^="Remover Ana Souza"]',
      ) as HTMLButtonElement;
      primeiro.click();
      http.expectOne('/api/ordens-servico/id-1/itens/i-1/alocacoes/pe-1').flush(null);
      const depois = detalhe();
      depois.itens[0].alocados = [{ pessoaId: 'pe-2', nome: 'Bruno Lima' }];
      http.expectOne('/api/ordens-servico/id-1').flush(depois);
      await atualizar();
      expect(document.activeElement).toBe(
        el.querySelector('button[aria-label^="Remover Bruno Lima"]'),
      );
    });

    it('depois de remover a última pessoa da célula, o foco vai para o select do item', async () => {
      await abrir();
      (el.querySelector('button[aria-label^="Remover Ana Souza"]') as HTMLButtonElement).click();
      http.expectOne('/api/ordens-servico/id-1/itens/i-1/alocacoes/pe-1').flush(null);
      const depois = detalhe();
      depois.itens[0].alocados = [];
      http.expectOne('/api/ordens-servico/id-1').flush(depois);
      await atualizar();
      expect(document.activeElement).toBe(el.querySelector('#pessoa-i-1'));
    });
  });

  describe('bloco de alocação', () => {
    it('enquanto as elegíveis carregam, não diz que não há ninguém elegível', async () => {
      await harness.navigateByUrl('/ordens-servico/id-1');
      el = harness.routeNativeElement as HTMLElement;
      http.expectOne('/api/ordens-servico/id-1').flush(detalhe());
      await atualizar();
      expect(el.textContent).not.toContain('Nenhuma outra pessoa elegível');
      expect(el.querySelector('.alocar')?.textContent).toContain('Carregando pessoas...');
      http.expectOne('/api/ordens-servico/id-1/pessoas-elegiveis').flush(ELEGIVEIS);
      await atualizar();
      expect(el.textContent).not.toContain('Carregando pessoas...');
      expect(el.querySelectorAll('select').length).toBe(2);
    });

    it('falha no GET das elegíveis mostra o erro no bloco de alocação, não nas ações de situação', async () => {
      await harness.navigateByUrl('/ordens-servico/id-1');
      el = harness.routeNativeElement as HTMLElement;
      http.expectOne('/api/ordens-servico/id-1').flush(detalhe());
      http
        .expectOne('/api/ordens-servico/id-1/pessoas-elegiveis')
        .flush(
          { codigo: 'ERRO_INTERNO', mensagem: 'Falha ao listar pessoas.' },
          { status: 500, statusText: 'x' },
        );
      await atualizar();
      const alerta = el.querySelector('.alocar .alerta--erro');
      expect(alerta?.getAttribute('role')).toBe('alert');
      expect(alerta?.textContent).toContain('Falha ao listar pessoas.');
      expect(el.querySelector('.cabecalho-pagina + .alerta--erro')).toBeNull();
      expect(el.textContent).not.toContain('Nenhuma outra pessoa elegível');
    });
  });

  it('recarga bem-sucedida limpa erros 422 antigos de itens e de situação', async () => {
    await abrir();
    botao('Suspender')!.click();
    http
      .expectOne('/api/ordens-servico/id-1/situacao')
      .flush({ codigo: 'X', mensagem: 'Erro de situação.' }, { status: 422, statusText: 'x' });
    await atualizar();
    const select2 = el.querySelectorAll<HTMLSelectElement>('select')[1];
    select2.value = 'pe-2';
    select2.dispatchEvent(new Event('change'));
    await atualizar();
    botao('Alocar', linhasItens()[1])!.click();
    http
      .expectOne('/api/ordens-servico/id-1/itens/i-2/alocacoes')
      .flush({ codigo: 'X', mensagem: 'Erro do item 2.' }, { status: 422, statusText: 'x' });
    await atualizar();
    expect(el.textContent).toContain('Erro do item 2.');
    expect(el.textContent).toContain('Erro de situação.');

    const select1 = el.querySelectorAll<HTMLSelectElement>('select')[0];
    select1.value = 'pe-2';
    select1.dispatchEvent(new Event('change'));
    await atualizar();
    botao('Alocar', linhasItens()[0])!.click();
    http.expectOne('/api/ordens-servico/id-1/itens/i-1/alocacoes').flush({ id: 'a-2' });
    http.expectOne('/api/ordens-servico/id-1').flush(detalhe());
    await atualizar();
    expect(el.querySelector('.alerta--erro')).toBeNull();
  });

  it('com a confirmação aberta, os outros botões de situação ficam desabilitados', async () => {
    await abrir();
    botao('Cancelar')!.click();
    await atualizar();
    expect(botao('Suspender')!.disabled).toBe(true);
    expect(botao('Concluir')!.disabled).toBe(true);
    botao('Voltar')!.click();
    await atualizar();
    expect(botao('Suspender')!.disabled).toBe(false);
    expect(botao('Concluir')!.disabled).toBe(false);
    botao('Concluir')!.click();
    await atualizar();
    expect(botao('Suspender')!.disabled).toBe(true);
    expect(botao('Cancelar')!.disabled).toBe(true);
  });

  afterEach(() => http.verify());
});

describe('DetalheOs com o relógio vivo', () => {
  it('refaz o prazo quando o dia vira, sem recarregar a OS', async () => {
    const hoje = signal('2026-12-30');
    const relogio: Relogio = { hoje };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RELOGIO, useValue: relogio },
        provideRouter([{ path: 'ordens-servico/:id', component: DetalheOsComponent }]),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/ordens-servico/id-1');
    const el = harness.routeNativeElement as HTMLElement;
    http.expectOne('/api/ordens-servico/id-1').flush(detalhe());
    http.expectOne('/api/ordens-servico/id-1/pessoas-elegiveis').flush(ELEGIVEIS);
    await harness.fixture.whenStable();
    harness.detectChanges();
    const valor = () => el.querySelector('.par__prazo .numero-grande__valor')?.textContent?.trim();
    const decorrido = () => el.querySelector('.pxc__valor--prazo small')?.textContent?.trim();
    expect([valor(), decorrido()]).toEqual(['1', '333 de 334 dias']);

    hoje.set('2026-12-31');
    await harness.fixture.whenStable();
    expect([valor(), decorrido()]).toEqual(['0', '334 de 334 dias']);
    http.verify();
  });
});
