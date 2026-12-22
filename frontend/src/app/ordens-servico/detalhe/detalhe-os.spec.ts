import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DetalheOs, PessoaElegivel, SituacaoOs } from '../ordens-servico.api';
import { fixarHoje, RELOGIO, Relogio } from '../situacao-os';
import { DetalheDaOs as DetalheOsComponent, iniciais } from './detalhe-os';
import { ADMIN, comSessao } from '../../acesso/sessao-de-teste';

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
      cliente: 'Secretaria Exemplo',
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

/** Texto direto de um nó, sem o dos filhos ("127,25" em "127,25<span>h</span>"). */
function textoProprio(no: Element): string {
  return Array.from(no.childNodes)
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent ?? '')
    .join('')
    .trim();
}

/** Termo da conta: o valor sem a unidade, a unidade (ou null) e o rótulo. */
function lerTermo(t: Element): { valor: string; unidade: string | null; rotulo: string } {
  const valor = t.querySelector('.conta__valor') as HTMLElement;
  return {
    valor: textoProprio(valor),
    unidade: valor.querySelector('.conta__unidade')?.textContent?.trim() ?? null,
    rotulo: t.querySelector('.conta__rotulo')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
  };
}

/** Horas de um item em "Horas por item": o número e a unidade, à parte. */
function lerHoras(item: Element): [string, string] {
  const horas = item.querySelector('.por-item__horas') as HTMLElement;
  return [textoProprio(horas), horas.querySelector('.por-item__unidade')?.textContent?.trim() ?? ''];
}

describe('DetalheOs', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        comSessao(ADMIN),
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

  /** Um termo da conta: o valor sem a unidade, a unidade e o rótulo, como aparecem na tela. */
  function termo(modificador: string): {
    el: HTMLElement;
    valor: string;
    unidade: string | null;
    rotulo: string;
  } {
    const t = el.querySelector(`.conta-os .conta__termo--${modificador}`) as HTMLElement;
    return { el: t, ...lerTermo(t) };
  }

  it('mostra o esqueleto enquanto carrega', async () => {
    await harness.navigateByUrl('/ordens-servico/id-1');
    el = harness.routeNativeElement as HTMLElement;
    expect(el.querySelector('.esqueleto')?.getAttribute('aria-busy')).toBe('true');
    expect(el.querySelector('.esqueleto')?.textContent).toContain('Carregando...');
    http.expectOne('/api/ordens-servico/id-1');
  });

  it('empilha a tabela de itens no celular: data-rotulo igual ao th em cada célula, menos a primeira', async () => {
    await abrir();
    const tabela = el.querySelector('.tabela-itens') as HTMLTableElement;
    expect(tabela.classList).toContain('tabela--empilhada');
    expect(tabela.getAttribute('role')).toBe('table');
    const cabecalhos = [...tabela.querySelectorAll('th[scope="col"]')].map((th) =>
      th.textContent?.trim(),
    );
    const linhas = [...tabela.querySelectorAll('tbody tr')];
    expect(linhas.length).toBe(2);
    for (const linha of linhas) {
      const celulas = [...linha.querySelectorAll('td')];
      expect(celulas[0].hasAttribute('data-rotulo')).toBe(false);
      expect(celulas.slice(1).map((td) => td.getAttribute('data-rotulo'))).toEqual(
        cabecalhos.slice(1),
      );
    }
  });

  it('volta para a lista pelo .voltar, com a seta, em vez da trilha', async () => {
    await harness.navigateByUrl('/ordens-servico/id-1');
    el = harness.routeNativeElement as HTMLElement;
    // Já enquanto carrega o caminho de volta está lá.
    const carregando = el.querySelector('a.voltar') as HTMLAnchorElement;
    expect(carregando.getAttribute('href')).toBe('/ordens-servico');
    http.expectOne('/api/ordens-servico/id-1').flush(detalhe());
    http.expectOne('/api/ordens-servico/id-1/pessoas-elegiveis').flush(ELEGIVEIS);
    await atualizar();
    const voltar = el.querySelector('a.voltar') as HTMLAnchorElement;
    expect(el.firstElementChild).toBe(voltar);
    expect(voltar.getAttribute('href')).toBe('/ordens-servico');
    expect(voltar.textContent?.trim()).toBe('Ordens de serviço');
    expect(voltar.querySelector('svg.icone')?.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelector('nav.trilha')).toBeNull();
    expect(el.querySelectorAll('a.voltar').length).toBe(1);
  });

  it('mostra título, situação, meta, conta, vínculos e itens', async () => {
    await abrir();
    const h1 = el.querySelector('h1.titulo-os') as HTMLElement;
    expect(h1.textContent).toContain('OS 1/2026');
    expect(texto('.titulo-os__prefixo', h1)).toBe('OS');
    expect(texto('.situacao', h1)).toBe('Ativa');
    expect(h1.querySelector('.situacao')?.classList.contains('situacao--ativa')).toBe(true);
    // Título, meta e ações no mesmo cabeçalho; no DOM a meta vem antes das ações.
    const cabecalho = el.querySelector('.cabecalho-os') as HTMLElement;
    expect(Array.from(cabecalho.children).map((c) => c.className.split(' ')[0])).toEqual([
      'titulo-os',
      'meta-os',
      'acoes-situacao',
    ]);
    expect(texto('.meta-os')).toBe(
      'Processo SEI 359.00000001/2026-01 · PRJ-01 Portal · Alfa Sistemas Ltda',
    );
    expect(texto('.meta-os b')).toBe('359.00000001/2026-01');
    expect(termo('saldo').valor).toBe('120,00');
    expect(termo('saldo').unidade).toBe('h');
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
      'Secretaria Exemplo',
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
      'Pessoa alocada',
      'Alocar pessoa',
    ]);
    expect(el.querySelector('section.itens .folha .tabela-itens')).not.toBeNull();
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

  it('pessoa alocada: iniciais no círculo claro, o nome e Remover; item sem ninguém ganha Alocar em cobalto', async () => {
    await abrir();
    const [primeira, segunda] = linhasItens();
    const pessoa = primeira.querySelector('.pessoa') as HTMLElement;
    expect(texto('.pessoa__iniciais', pessoa)).toBe('AS');
    expect(pessoa.textContent?.replace(/\s+/g, ' ').trim()).toBe('ASAna Souza');
    expect(botao('Remover', primeira)).not.toBeNull();
    // O fundo das iniciais é claro (não o grafite do casco).
    const fundos = Array.from(document.styleSheets)
      .flatMap((folha) => Array.from(folha.cssRules))
      .filter(
        (r): r is CSSStyleRule =>
          r instanceof CSSStyleRule && r.selectorText.includes('pessoa__iniciais'),
      )
      .map((r) => r.style.getPropertyValue('background'));
    expect(fundos).toEqual(['var(--cor-iniciais)']);
    // Alocar: principal só onde falta gente; continua desabilitado até escolher alguém.
    expect(botao('Alocar', primeira)?.classList).not.toContain('botao--principal');
    const alocar = botao('Alocar', segunda)!;
    expect(alocar.classList).toContain('botao--principal');
    expect(alocar.disabled).toBe(true);
  });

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
    const alerta = el.querySelector('.cabecalho-os + .alerta--erro.erro-situacao');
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

  describe('a conta (alocadas − consumidas = saldo | dias para o fim)', () => {
    it('escreve os termos na ordem, com operadores e divisor só de desenho', async () => {
      await abrir();
      const conta = el.querySelector('.conta-os') as HTMLElement;
      expect(conta.classList).toContain('conta');
      expect(conta.classList).toContain('conta--media');
      expect(conta.getAttribute('role')).toBe('group');
      expect(conta.getAttribute('aria-label')).toBe('Conta das horas e do prazo da OS 1/2026');
      // Ordem: alocadas, −, consumidas, =, saldo, divisor, prazo.
      expect(
        Array.from(conta.children).map((c) =>
          c.classList.contains('conta__termo')
            ? [...c.classList].find((k) => k.startsWith('conta__termo--'))
            : c.className,
        ),
      ).toEqual([
        'conta__termo--alocadas',
        'conta__operador',
        'conta__termo--consumo',
        'conta__operador',
        'conta__termo--saldo',
        'conta__divisor',
        'conta__termo--prazo',
      ]);
      expect(textos('.conta-os .conta__operador')).toEqual(['−', '=']);
      for (const desenho of conta.querySelectorAll('.conta__operador, .conta__divisor')) {
        expect(desenho.getAttribute('aria-hidden')).toBe('true');
      }
      // O total de horas da OS fica visível no primeiro termo.
      expect(termo('alocadas')).toMatchObject({ valor: '150,00', unidade: 'h', rotulo: 'alocadas' });
      expect(termo('consumo')).toMatchObject({ valor: '30,00', unidade: 'h', rotulo: 'consumidas' });
      expect(termo('consumo').el.querySelector('.conta__rotulo .amostra--consumo')).not.toBeNull();
      expect(termo('saldo')).toMatchObject({ valor: '120,00', unidade: 'h', rotulo: 'de saldo' });
      expect(termo('saldo').el.querySelector('.conta__rotulo .amostra--saldo')).not.toBeNull();
      expect(termo('prazo')).toMatchObject({
        valor: '10',
        unidade: 'dias',
        rotulo: 'para o fim da vigência, em 31/12/2026',
      });
    });

    it('"N dias" é informação neutra: sem amostra, sem cor de estado, nem com alerta de consumo', async () => {
      // 90% consumido: a OS está em alerta crítico, mas o prazo continua neutro.
      await abrir(detalhe({ horasConsumidas: '135.000000', saldoHoras: '15.000000' }));
      const prazo = termo('prazo').el;
      expect([...prazo.classList]).toEqual(['conta__termo', 'conta__termo--prazo']);
      expect(prazo.querySelector('.amostra, .aviso, svg')).toBeNull();
      // Nenhuma regra do componente pinta o termo do prazo.
      expect(coresDasRegras('conta__termo--prazo')).toEqual([]);
      expect(el.querySelector('.conta-os .aviso')).toBeNull();
    });
  });

  describe('saldo por situação', () => {
    it('OS cancelada mostra "—" sem unidade e deixa visível o total devolvido ao contrato', async () => {
      await abrir(
        detalhe({ situacao: 'cancelada', saldoHoras: '150.000000', horasConsumidas: '0.000000' }),
      );
      const saldo = termo('saldo');
      expect(saldo.valor).toBe('—');
      expect(saldo.unidade).toBeNull();
      expect(saldo.rotulo).toBe('sem saldo, 150,00 h devolvidas ao contrato');
      expect(saldo.el.classList).toContain('conta__termo--secundario');
      // A amostra é a hachura das horas devolvidas, não o azul do saldo.
      expect(saldo.el.querySelector('.amostra--devolvida')).not.toBeNull();
      expect(saldo.el.querySelector('.amostra--saldo')).toBeNull();
      // O total da OS continua escrito na conta e embaixo da barra de consumo.
      expect(termo('alocadas').valor).toBe('150,00');
      expect(texto('.pxc__legenda--consumo')).toBe('0,00 de 150,00 h');
      expect(el.querySelector('.pxc')?.getAttribute('aria-label')).toContain(
        'OS cancelada: 150,00 h devolvidas ao contrato.',
      );
    });

    it('OS concluída mantém o número do saldo, em tom secundário', async () => {
      await abrir(detalhe({ situacao: 'concluida' }));
      expect(termo('saldo').valor).toBe('120,00');
      expect(termo('saldo').el.classList).toContain('conta__termo--secundario');
    });

    it('OS ativa mantém o saldo em destaque', async () => {
      await abrir();
      expect(termo('saldo').el.classList).not.toContain('conta__termo--secundario');
    });
  });

  describe('prazo (hoje fixo em 21/12/2026)', () => {
    it('vigência 01/02/2026 a 31/12/2026: 10 dias para o fim e 324 de 334 dias decorridos', async () => {
      await abrir();
      expect(texto('#titulo-prazo')).toBe('Prazo x consumo de horas');
      expect(texto('.pxc-secao .secao-cabecalho__meta')).toBe('Vigência 01/02/2026 a 31/12/2026');
      expect(termo('prazo')).toMatchObject({
        valor: '10',
        unidade: 'dias',
        rotulo: 'para o fim da vigência, em 31/12/2026',
      });
      // Informação neutra: prazo não gera alerta.
      expect(el.querySelector('.pxc-secao .aviso')).toBeNull();
      expect(termo('prazo').el.className).not.toMatch(/atencao|critico/);

      const pxc = el.querySelector('.pxc') as HTMLElement;
      expect(pxc.getAttribute('role')).toBe('img');
      expect(texto('.pxc__nome--prazo', pxc)).toBe('Prazo decorrido');
      // Hoje conta como decorrido: 334 - 324 = 10, os mesmos dias para o fim.
      expect(texto('.pxc__legenda--prazo', pxc)).toBe('324 de 334 dias');
      expect(texto('.pxc__pct--prazo', pxc)).toBe('97%');
      const barraPrazo = pxc.querySelector('.pxc__barra--prazo') as HTMLElement;
      expect(barraPrazo.classList).toContain('barra--tempo');
      expect(barraPrazo.classList).toContain('barra--grossa');
      expect((barraPrazo.querySelector('.barra__parte') as HTMLElement).style.width).toBe(
        '97.01%',
      );
      // O traço "hoje" atravessa as duas barras, com o dia e o mês.
      const marca = pxc.querySelector('.pxc__hoje .pxc__marca') as HTMLElement;
      expect(marca.textContent?.trim()).toBe('hoje, 21/12');
      expect(marca.style.left).toBe('97.01%');
      expect(marca.classList).not.toContain('pxc__marca--direita');
    });

    it('no começo da vigência o rótulo "hoje" fica à direita do traço', async () => {
      await abrir(detalhe({ vigenciaInicio: '2026-12-01', vigenciaFim: '2027-11-30' }));
      const marca = el.querySelector('.pxc__marca') as HTMLElement;
      expect(marca.classList).toContain('pxc__marca--direita');
      expect(texto('.pxc__pct--prazo')).toBe('5%');
    });

    it('um dia só: "1 dia"', async () => {
      await abrir(detalhe({ vigenciaFim: '2026-12-22' }));
      expect(termo('prazo')).toMatchObject({
        valor: '1',
        unidade: 'dia',
        rotulo: 'para o fim da vigência, em 22/12/2026',
      });
    });

    it('vigência encerrada: dias desde o fim, prazo cheio e sem a marca "hoje"', async () => {
      await abrir(detalhe({ vigenciaInicio: '2026-01-01', vigenciaFim: '2026-06-30' }));
      expect(termo('prazo')).toMatchObject({
        valor: '174',
        unidade: 'dias',
        rotulo: 'desde o fim da vigência, em 30/06/2026',
      });
      expect(termo('prazo').el.className).not.toMatch(/atencao|critico/);
      expect(texto('.pxc__legenda--prazo')).toBe('181 de 181 dias');
      expect(texto('.pxc__pct--prazo')).toBe('100%');
      expect(
        (el.querySelector('.pxc__barra--prazo .barra__parte') as HTMLElement).style.width,
      ).toBe('100%');
      expect(el.querySelector('.pxc__hoje')).toBeNull();
    });

    it('vigência que ainda não começou: nada decorrido e sem a marca "hoje"', async () => {
      await abrir(detalhe({ vigenciaInicio: '2027-01-01', vigenciaFim: '2027-12-31' }));
      expect(termo('prazo').valor).toBe('375');
      expect(texto('.pxc__legenda--prazo')).toBe('0 de 365 dias');
      expect(texto('.pxc__pct--prazo')).toBe('0%');
      expect(el.querySelector('.pxc__hoje')).toBeNull();
    });

    it('vigência que termina hoje: "0 dias", "termina hoje" e o prazo inteiro decorrido', async () => {
      await abrir(detalhe({ vigenciaFim: '2026-12-21' }));
      expect(termo('prazo')).toMatchObject({
        valor: '0',
        unidade: 'dias',
        rotulo: 'a vigência termina hoje, 21/12/2026',
      });
      expect(texto('.pxc__legenda--prazo')).toBe('324 de 324 dias');
      expect(texto('.pxc__pct--prazo')).toBe('100%');
      expect(el.querySelector('.pxc__hoje')).not.toBeNull();
    });

    it('vigência de um dia, hoje: "1 de 1 dia"', async () => {
      await abrir(detalhe({ vigenciaInicio: '2026-12-21', vigenciaFim: '2026-12-21' }));
      expect(texto('.pxc__legenda--prazo')).toBe('1 de 1 dia');
      expect(texto('.pxc__pct--prazo')).toBe('100%');
    });
  });

  describe('consumo de horas', () => {
    function semConsumo(): DetalheOs {
      const os = detalhe({ horasConsumidas: '0.000000', saldoHoras: '150.000000' });
      for (const item of os.itens) item.horasConsumidas = '0.000000';
      return os;
    }

    it('consumo 0: "0,00 h consumidas", barra vazia, 0% e nenhum alerta', async () => {
      await abrir(semConsumo());
      expect(termo('consumo')).toMatchObject({ valor: '0,00', unidade: 'h', rotulo: 'consumidas' });
      expect(termo('saldo')).toMatchObject({ valor: '150,00', rotulo: 'de saldo' });
      expect(texto('.pxc__legenda--consumo')).toBe('0,00 de 150,00 h');
      expect(texto('.pxc__pct--consumo')).toBe('0%');
      expect(
        (el.querySelector('.pxc__barra--consumo .barra__parte') as HTMLElement).style.width,
      ).toBe('0%');
      expect(el.querySelector('.aviso-consumo')).toBeNull();
      expect(textos('.por-item__legenda')).toEqual([
        '66% da OS · 0,00 h consumidas · R$ 10.000,00',
        '33% da OS · 0,00 h consumidas · R$ 4.000,00',
      ]);
    });

    it('com consumo: termo de consumo, "X de Y h", barra em cobalto proporcional e percentual', async () => {
      await abrir();
      expect(termo('consumo').valor).toBe('30,00');
      expect(termo('consumo').el.className).not.toMatch(/atencao|critico/);
      const barra = el.querySelector('.pxc__barra--consumo') as HTMLElement;
      expect(barra.classList).not.toContain('barra--tempo');
      expect(barra.classList).toContain('barra--grossa');
      expect((barra.querySelector('.barra__parte') as HTMLElement).style.width).toBe('20%');
      expect(texto('.pxc__legenda--consumo')).toBe('30,00 de 150,00 h');
      expect(texto('.pxc__pct--consumo')).toBe('20%');
      expect(el.querySelector('.aviso-consumo')).toBeNull();
    });

    it('RN-22: 80% das horas dá atenção, com texto logo abaixo da conta e cor no termo de consumo', async () => {
      await abrir(detalhe({ horasConsumidas: '120.000000', saldoHoras: '30.000000' }));
      const aviso = el.querySelector('.conta-os + .aviso-consumo') as HTMLElement;
      expect(aviso.classList).toContain('aviso--atencao');
      expect(aviso.textContent?.trim()).toBe('Consumo em atenção: 80% das horas já foram usadas.');
      expect(aviso.querySelector('svg.icone')).not.toBeNull();
      expect(termo('consumo').el.classList).toContain('conta__termo--atencao');
      expect(termo('saldo').el.className).not.toMatch(/atencao|critico/);
      expect(el.querySelector('.pxc__pct--consumo')?.classList).toContain('pxc__pct--atencao');
    });

    it('RN-22: 90% das horas dá crítico', async () => {
      await abrir(detalhe({ horasConsumidas: '135.000000', saldoHoras: '15.000000' }));
      const aviso = el.querySelector('.aviso-consumo') as HTMLElement;
      expect(aviso.classList).toContain('aviso--critico');
      expect(aviso.textContent?.trim()).toBe('Consumo crítico: 90% das horas já foram usadas.');
      expect(termo('consumo').el.classList).toContain('conta__termo--critico');
      expect(texto('.pxc__pct--consumo')).toBe('90%');
      expect(el.querySelector('.pxc__pct--consumo')?.classList).toContain('pxc__pct--critico');
    });

    it('84,6 de 100 h é 84%, truncado como na lista, no gráfico e no texto do alerta', async () => {
      await abrir(
        detalhe({
          horasTotais: '100.000000',
          horasConsumidas: '84.600000',
          saldoHoras: '15.400000',
        }),
      );
      expect(texto('.pxc__pct--consumo')).toBe('84%');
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
      expect(texto('.pxc__pct--consumo')).toBe('85%');
    });

    it('OS suspensa não mostra alerta de consumo, mesmo com 90%', async () => {
      await abrir(
        detalhe({ situacao: 'suspensa', horasConsumidas: '135.000000', saldoHoras: '15.000000' }),
      );
      expect(el.querySelector('.aviso-consumo')).toBeNull();
      expect(termo('consumo').el.className).not.toMatch(/atencao|critico/);
      expect(el.querySelector('.pxc__pct--consumo')?.className).not.toMatch(/atencao|critico/);
      expect(texto('.pxc__pct--consumo')).toBe('90%');
    });

    it('OS concluída não mostra alerta de consumo, mesmo acima de 85%', async () => {
      await abrir(
        detalhe({ situacao: 'concluida', horasConsumidas: '135.000000', saldoHoras: '15.000000' }),
      );
      expect(el.querySelector('.aviso-consumo')).toBeNull();
      expect(termo('consumo').el.classList).not.toContain('conta__termo--critico');
    });

    it('consumo acima do total: o texto diz o percentual real e a barra para em 100%', async () => {
      await abrir(detalhe({ horasConsumidas: '165.000000', saldoHoras: '-15.000000' }));
      expect(texto('.pxc__pct--consumo')).toBe('110%');
      expect(
        (el.querySelector('.pxc__barra--consumo .barra__parte') as HTMLElement).style.width,
      ).toBe('100%');
    });
  });

  describe('horas por item', () => {
    it('cada item tem perfil, horas, trilho com a parte do item na OS, consumo e legenda', async () => {
      const os = detalhe();
      os.itens[1].horasConsumidas = '5.000000';
      await abrir(os);
      expect(texto('#titulo-por-item')).toBe('Horas por item');
      expect(texto('.por-item .secao-cabecalho__meta')).toBe('150,00 h na OS');
      const itens = Array.from(el.querySelectorAll<HTMLElement>('.por-item__item'));
      expect(itens.map((i) => [texto('.por-item__perfil', i), lerHoras(i)])).toEqual([
        ['Analista de Sistemas', ['100,00', 'h']],
        ['Desenvolvedor', ['50,00', 'h']],
      ]);
      const trilhos = itens.map((i) => i.querySelector('.barra') as HTMLElement);
      expect(trilhos.every((t) => t.classList.contains('barra--saldo'))).toBe(true);
      expect(trilhos.map((t) => t.style.width)).toEqual(['66.67%', '33.33%']);
      expect(
        trilhos.map((t) => (t.querySelector('.barra__parte') as HTMLElement).style.width),
      ).toEqual(['20%', '10%']);
      expect(trilhos.every((t) => t.getAttribute('aria-hidden') === 'true')).toBe(true);
      // "N% da OS · X h consumidas · valor", com os separadores fora da leitura.
      expect(itens.map((i) => texto('.por-item__legenda', i))).toEqual([
        '66% da OS · 20,00 h consumidas · R$ 10.000,00',
        '33% da OS · 5,00 h consumidas · R$ 4.000,00',
      ]);
      expect(
        Array.from(itens[0].querySelectorAll('.por-item__legenda > span[aria-hidden="true"]')).map(
          (s) => s.textContent?.trim(),
        ),
      ).toEqual(['·', '·']);
    });

    it('OS cancelada: meta e legenda dizem "devolvidas ao contrato" e o trilho é hachura, não saldo', async () => {
      await abrir(detalhe({ situacao: 'cancelada' }));
      expect(texto('.por-item .secao-cabecalho__meta')).toBe(
        '150,00 h na OS, devolvidas ao contrato',
      );
      expect(el.querySelector('.por-item .secao-cabecalho .amostra--devolvida')).not.toBeNull();
      const itens = Array.from(el.querySelectorAll<HTMLElement>('.por-item__item'));
      expect(itens.map((i) => texto('.por-item__legenda', i))).toEqual([
        '66% da OS · devolvidas ao contrato · R$ 10.000,00',
        '33% da OS · devolvidas ao contrato · R$ 4.000,00',
      ]);
      const trilhos = itens.map((i) => i.querySelector('.barra') as HTMLElement);
      expect(trilhos.every((t) => t.classList.contains('barra--devolvida'))).toBe(true);
      expect(trilhos.some((t) => t.classList.contains('barra--saldo'))).toBe(false);
      expect(trilhos.map((t) => t.style.width)).toEqual(['66.67%', '33.33%']);
      expect(trilhos.some((t) => t.querySelector('.barra__parte'))).toBe(false);
      expect(el.querySelector('.por-item')?.textContent).not.toContain('Saldo');
      expect(el.querySelector('.por-item')?.textContent).not.toContain('consumidas');
    });

    it('a hachura das horas devolvidas é neutra: tons de fio, sem cor de estado', async () => {
      await abrir(detalhe({ situacao: 'cancelada' }));
      const regras = Array.from(document.styleSheets)
        .flatMap((folha) => Array.from(folha.cssRules))
        .filter(
          (r): r is CSSStyleRule =>
            r instanceof CSSStyleRule && r.selectorText.includes('barra--devolvida'),
        );
      expect(regras.length).toBeGreaterThan(0);
      const fundo = regras.map((r) => r.style.getPropertyValue('background')).join(' ');
      expect(fundo).toContain('repeating-linear-gradient');
      expect(fundo).toContain('var(--cor-sublinhado)');
      expect(fundo).not.toMatch(/atencao|critico|acao/);
    });

    it('OS ativa mantém o trilho de saldo, sem hachura', async () => {
      await abrir();
      expect(el.querySelector('.por-item .barra--devolvida')).toBeNull();
      expect(el.querySelectorAll('.por-item .barra--saldo').length).toBe(2);
    });

    it('o trilho bate com o "% da OS" da legenda (120 e 7,25 de 127,25 h)', async () => {
      const os = detalhe({ horasTotais: '127.250000' });
      os.itens[0].horas = '120.000000';
      os.itens[1].horas = '7.250000';
      await abrir(os);
      const trilhos = Array.from(el.querySelectorAll<HTMLElement>('.por-item__item .barra'));
      expect(trilhos.map((t) => t.style.width)).toEqual(['94.3%', '5.7%']);
      const itens = Array.from(el.querySelectorAll<HTMLElement>('.por-item__item'));
      expect(itens.map((i) => texto('.por-item__legenda', i).split(' · ')[0])).toEqual([
        '94% da OS',
        '5% da OS',
      ]);
    });
  });

  describe('parte desta OS na ESP e no contrato', () => {
    /** Cada linha: o nome (com o total embaixo) e as células, como aparecem na tela. */
    function linhasParte(): string[][] {
      return Array.from(el.querySelectorAll('.parte__tabela tbody tr')).map((tr) =>
        Array.from(tr.querySelectorAll('th, td')).map(
          (c) => c.textContent?.replace(/\s+/g, ' ').trim() ?? '',
        ),
      );
    }

    function barras(): { esta: string | null; outras: string | null; rotulo: string | null }[] {
      return Array.from(el.querySelectorAll<HTMLElement>('.parte__tabela .barra')).map((b) => ({
        esta:
          (b.querySelector('.barra__parte:not(.barra__parte--outras)') as HTMLElement | null)
            ?.style.width ?? null,
        outras: (b.querySelector('.barra__parte--outras') as HTMLElement | null)?.style.width ?? null,
        rotulo: b.getAttribute('aria-label'),
      }));
    }

    function amostraDe(no: Element): string | undefined {
      return Array.from(no.querySelector('.amostra')?.classList ?? []).find((c) =>
        c.startsWith('amostra--'),
      );
    }

    it('a ESP primeiro (em reais), depois cada item do contrato (em horas)', async () => {
      await abrir();
      expect(texto('#titulo-parte')).toBe('Parte desta OS na ESP e no contrato');
      expect(linhasParte()).toEqual([
        ['ESP-10 Secretaria Exemplo · R$ 200.000,00', '', 'R$ 14.000,00', 'R$ 100.000,00', 'R$ 86.000,00'],
        [
          'Contrato CT-01/2025 · Analista de Sistemas 1.000,00 h no contrato',
          '',
          '100,00 h',
          '80,00 h',
          '820,00 h',
        ],
        [
          'Contrato CT-01/2025 · Desenvolvedor 2.000,00 h no contrato',
          '',
          '50,00 h',
          '160,00 h',
          '1.790,00 h',
        ],
      ]);
      // O nome em negrito e o total embaixo, em small.
      const nomes = Array.from(el.querySelectorAll('.parte__tabela tbody th.parte__nome'));
      expect(nomes.map((n) => [texto('b', n), texto('small', n)])).toEqual([
        ['ESP-10', 'Secretaria Exemplo · R$ 200.000,00'],
        ['Contrato CT-01/2025 · Analista de Sistemas', '1.000,00 h no contrato'],
        ['Contrato CT-01/2025 · Desenvolvedor', '2.000,00 h no contrato'],
      ]);
      // "Esta OS" em destaque (cobalto e negrito) em todas as linhas.
      expect(
        Array.from(el.querySelectorAll('.parte__tabela tbody tr')).map((tr) =>
          tr.querySelector('td[data-rotulo="Esta OS"]')?.classList.contains('parte__valor--esta'),
        ),
      ).toEqual([true, true, true]);
      expect(barras()).toEqual([
        { esta: '7%', outras: '50%', rotulo: 'Esta OS 7%, outras OS 50%, livre 43%' },
        { esta: '10%', outras: '8%', rotulo: 'Esta OS 10%, outras OS 8%, livre 82%' },
        // Truncado, como todo percentual das telas de OS: 2,5% é 2% e 89,5% é 89%.
        { esta: '2.5%', outras: '8%', rotulo: 'Esta OS 2%, outras OS 8%, livre 89%' },
      ]);
      const desenhos = Array.from(el.querySelectorAll('.parte__tabela .barra'));
      expect(desenhos.every((b) => b.getAttribute('role') === 'img')).toBe(true);
      expect(desenhos.every((b) => b.classList.contains('barra--partes'))).toBe(true);
      expect(el.querySelector('.parte__nota')).toBeNull();
    });

    it('tabela leve e acessível: papéis explícitos, cabeçalhos com nome e a chave acima dos valores', async () => {
      await abrir();
      const tabela = el.querySelector('.parte__tabela') as HTMLTableElement;
      expect(tabela.getAttribute('role')).toBe('table');
      expect(tabela.getAttribute('aria-labelledby')).toBe('titulo-parte');
      // Sem a tabela pesada global nem a folha: direto no papel.
      expect(tabela.classList).not.toContain('tabela');
      expect(tabela.closest('.folha')).toBeNull();
      const cabecalhos = Array.from(tabela.querySelectorAll('thead th'));
      expect(cabecalhos.every((th) => th.getAttribute('role') === 'columnheader')).toBe(true);
      expect(cabecalhos.map((th) => th.textContent?.trim())).toEqual([
        'ESP ou item do contrato',
        'Distribuição',
        'Esta OS',
        'Outras OS',
        'Livre',
      ]);
      // A chave fica no cabeçalho das colunas de valor.
      expect(cabecalhos.slice(2).map(amostraDe)).toEqual([
        'amostra--consumo',
        'amostra--outras',
        'amostra--livre',
      ]);
      for (const linha of tabela.querySelectorAll('tbody tr')) {
        expect(linha.getAttribute('role')).toBe('row');
        expect(linha.querySelector('th')?.getAttribute('role')).toBe('rowheader');
        // No celular cada valor leva o rótulo da coluna (data-rotulo), igual ao cabeçalho.
        expect(
          Array.from(linha.querySelectorAll('td[data-rotulo]')).map((td) =>
            td.getAttribute('data-rotulo'),
          ),
        ).toEqual(['Esta OS', 'Outras OS', 'Livre']);
      }
    });

    it('a chave também fica no cabeçalho da seção, para o celular (onde os cabeçalhos somem)', async () => {
      await abrir();
      const chave = el.querySelector('.parte .secao-cabecalho .chave.parte__chave') as HTMLElement;
      expect(chave.getAttribute('aria-hidden')).toBe('true');
      expect(
        Array.from(chave.querySelectorAll('.chave__item')).map((li) => [
          li.textContent?.trim(),
          amostraDe(li),
        ]),
      ).toEqual([
        ['Esta OS', 'amostra--consumo'],
        ['Outras OS', 'amostra--outras'],
        ['Livre', 'amostra--livre'],
      ]);
      // A regra que mostra a chave no celular existe no CSS do componente.
      const regras = Array.from(document.styleSheets)
        .flatMap((folha) => Array.from(folha.cssRules))
        .filter((r): r is CSSContainerRule => r instanceof CSSContainerRule)
        .flatMap((r) => Array.from(r.cssRules))
        .filter(
          (r): r is CSSStyleRule =>
            r instanceof CSSStyleRule && r.selectorText.includes('parte__chave'),
        );
      expect(regras.map((r) => r.style.getPropertyValue('display'))).toContain('flex');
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
      expect(barras()[2]).toEqual({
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
      expect(linhasParte().map((l) => l[2])).toEqual(['R$ 0,00', '0,00 h', '0,00 h']);
      expect(linhasParte()[0]).toEqual([
        'ESP-10 Secretaria Exemplo · R$ 200.000,00',
        '',
        'R$ 0,00',
        'R$ 100.000,00',
        'R$ 100.000,00',
      ]);
      expect(barras().map((b) => b.esta)).toEqual([null, null, null]);
      expect(barras()[0].rotulo).toBe('Esta OS 0%, outras OS 50%, livre 50%');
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
        ['ESP', 'ESP-10 Secretaria Exemplo'],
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
      expect(el.querySelector('.cabecalho-os + .alerta--erro')).toBeNull();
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
        comSessao(ADMIN),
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
    const valor = () => lerTermo(el.querySelector('.conta-os .conta__termo--prazo')!).valor;
    const decorrido = () => el.querySelector('.pxc__legenda--prazo')?.textContent?.trim();
    expect([valor(), decorrido()]).toEqual(['1', '333 de 334 dias']);

    hoje.set('2026-12-31');
    await harness.fixture.whenStable();
    expect([valor(), decorrido()]).toEqual(['0', '334 de 334 dias']);
    http.verify();
  });
});

describe('DetalheOs para quem consulta e não gerencia', () => {
  it('mostra a OS e as pessoas, sem ações e sem buscar pessoas elegíveis', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        comSessao({ ...ADMIN, permissoes: ['os:consultar_todas'] }),
        provideRouter([{ path: 'ordens-servico/:id', component: DetalheOsComponent }]),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/ordens-servico/id-1');
    http.expectOne('/api/ordens-servico/id-1').flush(detalhe());
    await harness.fixture.whenStable();
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;

    http.verify();
    expect(el.querySelector('.titulo-os__numero')?.textContent).toContain('1/2026');
    expect(el.querySelector('.tabela-itens .pessoa')).not.toBeNull();
    expect(el.querySelectorAll('button, select')).toHaveLength(0);
    expect(el.querySelector('a[href$="/editar"]')).toBeNull();
  });
});
