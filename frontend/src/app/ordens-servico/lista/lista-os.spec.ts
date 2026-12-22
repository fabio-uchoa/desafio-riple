import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ResumoOs } from '../ordens-servico.api';
import { HOJE } from '../situacao-os';
import { ListaOs, escalaDeHoras, percentualInteiro, somarHoras } from './lista-os';

@Component({ template: 'Nova' })
class NovaStub {}

@Component({ template: 'Detalhe' })
class DetalheStub {}

const PORTAL = { codigo: 'PRJ-001', nome: 'Portal de Serviços' };
const PROTOCOLO = { codigo: 'PRJ-002', nome: 'Sistema de Protocolo' };
const ALFA = { razaoSocial: 'Alfa Sistemas Ltda' };
const GAMA = { razaoSocial: 'Gama Tecnologia Ltda' };

function os(extra: Partial<ResumoOs> = {}): ResumoOs {
  return {
    id: 'id-1',
    numero: '1/2026',
    processoSei: '359.00000001/2026-01',
    projeto: PORTAL,
    fornecedor: ALFA,
    situacao: 'ativa',
    horasTotais: '150.000000',
    horasConsumidas: '0.000000',
    saldoHoras: '150.000000',
    valorTotal: '14000.00',
    vigenciaInicio: '2026-02-01',
    vigenciaFim: '2026-12-31',
    ...extra,
  };
}

/** As seis OS de exemplo, na ordem da API (consumo 0, como hoje). */
function seis(): ResumoOs[] {
  return [
    os({
      id: 'os-6',
      numero: '6/2026',
      projeto: PROTOCOLO,
      fornecedor: GAMA,
      horasTotais: '340.000000',
      saldoHoras: '340.000000',
      valorTotal: '31900.00',
      vigenciaInicio: '2026-09-01',
      vigenciaFim: '2027-08-31',
    }),
    os({
      id: 'os-5',
      numero: '5/2026',
      situacao: 'suspensa',
      horasTotais: '80.000000',
      saldoHoras: '80.000000',
    }),
    os({
      id: 'os-4',
      numero: '4/2026',
      situacao: 'concluida',
      horasTotais: '160.000000',
      saldoHoras: '160.000000',
    }),
    os({
      id: 'os-3',
      numero: '3/2026',
      projeto: PROTOCOLO,
      fornecedor: GAMA,
      horasTotais: '200.000000',
      saldoHoras: '200.000000',
    }),
    os({ id: 'os-2', numero: '2/2026', horasTotais: '127.250000', saldoHoras: '127.250000' }),
    os({
      id: 'os-1',
      numero: '1/2026',
      situacao: 'cancelada',
      horasTotais: '140.000000',
      saldoHoras: '140.000000',
    }),
  ];
}

function texto(el: Element | null | undefined): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function textos(raiz: ParentNode, seletor: string): string[] {
  return [...raiz.querySelectorAll(seletor)].map((el) => texto(el));
}

describe('somarHoras', () => {
  it('soma strings decimais em micro-horas, sem erro de ponto flutuante', () => {
    expect(somarHoras(['120.000000', '7.250000'])).toBe('127.250000');
    expect(somarHoras(['0.1', '0.2'])).toBe('0.300000');
    expect(somarHoras(['-1.5', '1'])).toBe('-0.500000');
    expect(somarHoras([])).toBe('0.000000');
  });
});

describe('percentualInteiro', () => {
  it('trunca o percentual sem ponto flutuante, coerente com os limites do RN-22', () => {
    expect(percentualInteiro('29.000000', '100.000000')).toBe(29);
    expect(percentualInteiro('169.990000', '200.000000')).toBe(84);
    expect(percentualInteiro('170.000000', '200.000000')).toBe(85);
    expect(percentualInteiro('10.000000', '0.000000')).toBe(0);
  });
});

describe('escalaDeHoras', () => {
  it('fecha a escala na marca redonda logo acima do maior total', () => {
    const escala = escalaDeHoras(340);
    expect(escala.fim).toBe(400);
    expect(escala.marcas.map((m) => m.rotulo)).toEqual(['0 h', '100 h', '200 h', '300 h', '400 h']);
    expect(escala.marcas.map((m) => m.posicao)).toEqual(['0%', '25%', '50%', '75%', '100%']);
    expect(escalaDeHoras(80).fim).toBe(80);
    expect(escalaDeHoras(127.25).fim).toBe(150);
    expect(escalaDeHoras(2400).marcas.at(-1)?.rotulo).toBe('2.500 h');
  });
});

describe('ListaOs', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: HOJE, useValue: '2026-12-21' },
        provideRouter([
          { path: 'ordens-servico', component: ListaOs },
          { path: 'ordens-servico/nova', component: NovaStub },
          { path: 'ordens-servico/:id', component: DetalheStub },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  async function abrir(url = '/ordens-servico'): Promise<HTMLElement> {
    await harness.navigateByUrl(url);
    return harness.routeNativeElement as HTMLElement;
  }

  async function estabilizar(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function responder(corpo: ResumoOs[]): Promise<void> {
    http.expectOne('/api/ordens-servico').flush(corpo);
    await estabilizar();
  }

  function linhasDaTabela(el: HTMLElement): HTMLTableRowElement[] {
    return [...el.querySelectorAll<HTMLTableRowElement>('table tbody tr')];
  }

  function numerosNaTabela(el: HTMLElement): string[] {
    return linhasDaTabela(el).map((tr) => texto(tr.querySelector('td')));
  }

  function aba(el: HTMLElement, rotulo: string): HTMLButtonElement {
    const botao = [...el.querySelectorAll<HTMLButtonElement>('.abas button')].find((b) =>
      texto(b).startsWith(rotulo),
    );
    if (!botao) throw new Error(`Aba ${rotulo} não encontrada`);
    return botao;
  }

  describe('estados', () => {
    it('mostra o esqueleto enquanto carrega', async () => {
      const el = await abrir();
      expect(el.querySelector('.esqueleto')?.getAttribute('aria-busy')).toBe('true');
      expect(el.querySelector('.esqueleto')?.textContent).toContain('Carregando...');
      http.expectOne('/api/ordens-servico');
    });

    it('mostra o estado vazio com a frase, a dica e a ação', async () => {
      const el = await abrir();
      await responder([]);

      expect(el.querySelector('table')).toBeNull();
      expect(el.querySelector('.resumo')).toBeNull();
      expect(el.querySelector('.vazio')?.textContent).toContain(
        'Nenhuma ordem de serviço cadastrada.',
      );
      const acao = el.querySelector('.vazio a.botao--principal');
      expect(texto(acao)).toBe('Nova OS');
      expect(acao?.getAttribute('href')).toBe('/ordens-servico/nova');
    });

    it('mostra a mensagem de erro de rede e recarrega ao tentar de novo', async () => {
      const el = await abrir();
      http.expectOne('/api/ordens-servico').error(new ProgressEvent('error'));
      await estabilizar();

      const alerta = el.querySelector('.alerta.alerta--erro');
      expect(alerta?.getAttribute('role')).toBe('alert');
      expect(alerta?.textContent).toContain('Não foi possível falar com o servidor.');

      const botao = alerta?.querySelector('button') as HTMLButtonElement;
      expect(texto(botao)).toBe('Tentar de novo');
      botao.click();
      harness.detectChanges();
      expect(el.querySelector('.alerta')).toBeNull();
      expect(el.querySelector('.esqueleto')).not.toBeNull();
      await responder([os()]);
      expect(linhasDaTabela(el).length).toBe(1);
    });

    it('mostra a mensagem do servidor quando a API recusa', async () => {
      const el = await abrir();
      http
        .expectOne('/api/ordens-servico')
        .flush(
          { codigo: 'ERRO_INTERNO', mensagem: 'Falha no banco.' },
          { status: 500, statusText: 'x' },
        );
      await estabilizar();
      expect(el.querySelector('.alerta')?.textContent).toContain('Falha no banco.');
    });

    it('o botão Nova OS, com o ícone mais, leva a /ordens-servico/nova', async () => {
      const el = await abrir();
      await responder([os()]);

      const botao = el.querySelector(
        '.cabecalho-pagina a.botao.botao--principal',
      ) as HTMLAnchorElement;
      expect(texto(botao)).toBe('Nova OS');
      expect(botao.querySelector('svg.icone')).not.toBeNull();
      botao.click();
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe('/ordens-servico/nova');
    });
  });

  describe('resumo tipográfico', () => {
    it('conta as OS ativas e suspensas e soma as horas fracionadas delas', async () => {
      const el = await abrir();
      await responder([
        os({
          id: 'a',
          numero: '1/2026',
          horasTotais: '120.000000',
          horasConsumidas: '30.500000',
          saldoHoras: '89.500000',
        }),
        os({
          id: 'b',
          numero: '2/2026',
          situacao: 'suspensa',
          horasTotais: '7.250000',
          horasConsumidas: '0.250000',
          saldoHoras: '7.000000',
        }),
        // Concluída e cancelada ficam fora da conta.
        os({ id: 'c', numero: '3/2026', situacao: 'concluida', horasTotais: '160.000000' }),
        os({ id: 'd', numero: '4/2026', situacao: 'cancelada', horasTotais: '140.000000' }),
      ]);

      const resumo = el.querySelector('dl.resumo') as HTMLElement;
      expect(resumo.getAttribute('aria-label')).toBe('Resumo das OS ativas e suspensas');
      expect(textos(resumo, '.numero-grande__valor')).toEqual(['2', '127,25', '30,75', '96,50']);
      expect(textos(resumo, 'dt')).toEqual([
        'OS ativas e suspensas',
        'Horas reservadas',
        'Horas consumidas',
        'Horas de saldo',
      ]);
      const itens = [...resumo.querySelectorAll('.numero-grande')];
      expect(itens.map((i) => i.classList.contains('numero-grande--consumo'))).toEqual([
        false,
        false,
        true,
        false,
      ]);
      // Nenhuma caixa nem cartão de métrica: só tipografia.
      expect(resumo.querySelector('.folha, .cartao')).toBeNull();
    });
  });

  describe('Horas por OS', () => {
    it('desenha uma barra por OS ativa ou suspensa, numa escala comum, com links para o detalhe', async () => {
      const el = await abrir();
      await responder(seis());

      const secao = el.querySelector('.horas-os') as HTMLElement;
      const rotulos = [...secao.querySelectorAll('.horas-os__rotulo')];
      expect(rotulos.map((r) => texto(r.querySelector('a')))).toEqual([
        '6/2026',
        '5/2026',
        '3/2026',
        '2/2026',
      ]);
      expect(rotulos.map((r) => texto(r.querySelector('small')))).toEqual([
        'Gama Tecnologia Ltda',
        'Alfa Sistemas Ltda',
        'Gama Tecnologia Ltda',
        'Alfa Sistemas Ltda',
      ]);
      expect(rotulos[0].querySelector('a')?.getAttribute('href')).toBe('/ordens-servico/os-6');

      // Escala de 0 a 400 h: o comprimento é proporcional às horas totais.
      const barras = [...secao.querySelectorAll<HTMLElement>('.horas-os__barra')];
      expect(barras.map((b) => b.style.width)).toEqual(['85%', '20%', '50%', '31.8125%']);
      expect(textos(secao, '.horas-os__eixo span')).toEqual([
        '0 h',
        '100 h',
        '200 h',
        '300 h',
        '400 h',
      ]);
      expect(textos(secao, '.horas-os__percentual')).toEqual(['0%', '0%', '0%', '0%']);
      // Consumo 0 (RN-20): nenhuma barra enche e nenhum aviso aparece.
      expect(
        barras.map((b) => (b.querySelector('.barra__parte') as HTMLElement).style.width),
      ).toEqual(['0%', '0%', '0%', '0%']);
      expect(secao.querySelector('.aviso')).toBeNull();
    });

    it('marca a suspensa com o ícone de pausa e não alerta pelo prazo', async () => {
      const el = await abrir();
      await responder(seis());

      const plots = [...el.querySelectorAll('.horas-os__plot')];
      const suspensas = plots.map((p) => p.querySelector('.horas-os__suspensa'));
      expect(suspensas.map((s) => s !== null)).toEqual([false, true, false, false]);
      expect(texto(suspensas[1])).toBe('Suspensa');
      expect(suspensas[1]?.querySelector('svg.icone')).not.toBeNull();
      // 2/2026 termina em 10 dias, mas o Riple não avisa por vigência.
      expect(el.querySelector('.horas-os')?.textContent).not.toContain('Termina');
    });

    it('avisa "Restam X h" na cor do estado quando o consumo passa dos limites do RN-22', async () => {
      const el = await abrir();
      const dados = seis();
      dados[0] = { ...dados[0], horasConsumidas: '255.000000', saldoHoras: '85.000000' }; // 75%
      dados[3] = { ...dados[3], horasConsumidas: '180.000000', saldoHoras: '20.000000' }; // 90%
      await responder(dados);

      const plots = [...el.querySelectorAll('.horas-os__plot')];
      expect(textos(el, '.horas-os__percentual')).toEqual(['75%', '0%', '90%', '0%']);
      expect(
        plots.map(
          (p) => (p.querySelector('.barra__parte') as HTMLElement | null)?.style.width ?? null,
        ),
      ).toEqual(['75%', '0%', '90%', '0%']);

      const critico = plots[2].querySelector('.aviso') as HTMLElement;
      expect(critico.classList).toContain('aviso--critico');
      expect(texto(critico)).toBe('Restam 20,00 h');
      expect(critico.querySelector('svg.icone')).not.toBeNull();
      expect(plots[2].querySelector('.horas-os__percentual')?.classList).toContain(
        'horas-os__percentual--critico',
      );

      const atencao = plots[0].querySelector('.aviso') as HTMLElement;
      expect(atencao.classList).toContain('aviso--atencao');
      expect(texto(atencao)).toBe('Restam 85,00 h');

      expect(plots[1].querySelector('.aviso')).toBeNull();
      expect(plots[3].querySelector('.aviso')).toBeNull();
    });

    it('resume o gráfico em role="img" com a legenda Consumidas e Saldo', async () => {
      const el = await abrir();
      const dados = seis();
      dados[3] = { ...dados[3], horasConsumidas: '180.000000', saldoHoras: '20.000000' };
      await responder(dados);

      const grafico = el.querySelector('.horas-os__grafico');
      expect(grafico?.getAttribute('role')).toBe('img');
      const descricao = grafico?.getAttribute('aria-label') ?? '';
      expect(descricao).toContain('Horas por OS ativas e suspensas, escala de 0 a 400 h.');
      expect(descricao).toContain('6/2026: 0,00 h de 340,00 h consumidas, 0%.');
      expect(descricao).toContain('5/2026, suspensa: 0,00 h de 80,00 h consumidas, 0%.');
      expect(descricao).toContain(
        '3/2026: 180,00 h de 200,00 h consumidas, 90%, consumo crítico, restam 20,00 h.',
      );
      // Os links ficam fora do role="img", para continuarem acessíveis.
      expect(grafico?.querySelector('a')).toBeNull();
      expect(textos(el, '.visao__horas .chave__item')).toEqual(['Consumidas', 'Saldo']);
    });

    it('diz quando não há OS ativa nem suspensa', async () => {
      const el = await abrir();
      await responder([os({ situacao: 'concluida' })]);
      expect(el.querySelector('.horas-os')).toBeNull();
      expect(texto(el.querySelector('.visao__horas'))).toContain('Nenhuma OS ativa ou suspensa.');
    });
  });

  describe('Por situação', () => {
    it('conta as OS por situação, com um quadradinho por OS e os números de cada grupo', async () => {
      const el = await abrir();
      await responder(seis());

      const secao = el.querySelector('.visao__situacao') as HTMLElement;
      expect(texto(secao.querySelector('.secao-cabecalho__meta'))).toBe('6 OS');

      const unidades = secao.querySelector('.unidades') as HTMLElement;
      expect(unidades.getAttribute('role')).toBe('img');
      expect(unidades.getAttribute('aria-label')).toBe(
        '6 OS: 3 ativas, 1 suspensa, 1 concluída, 1 cancelada',
      );
      expect(
        [...unidades.querySelectorAll('.amostra')].map((a) =>
          [...a.classList].find((c) => c.startsWith('amostra--')),
        ),
      ).toEqual([
        'amostra--ativa',
        'amostra--ativa',
        'amostra--ativa',
        'amostra--suspensa',
        'amostra--concluida',
        'amostra--cancelada',
      ]);

      const itens = [...secao.querySelectorAll('.por-situacao li')];
      expect(itens.map((li) => texto(li.querySelector('.por-situacao__contagem')))).toEqual([
        '3',
        '1',
        '1',
        '1',
      ]);
      expect(itens.map((li) => texto(li.querySelector('.situacao')))).toEqual([
        'Ativas',
        'Suspensa',
        'Concluída',
        'Cancelada',
      ]);
      expect(itens.map((li) => texto(li.querySelector('small')))).toEqual([
        '6/2026, 3/2026, 2/2026',
        '5/2026',
        '4/2026',
        '1/2026',
      ]);
      expect(itens[0].querySelector('.situacao')?.classList).toContain('situacao--ativa');
    });

    it('usa o plural quando a contagem é zero', async () => {
      const el = await abrir();
      await responder([os()]);
      const itens = [...el.querySelectorAll('.por-situacao li')];
      expect(itens.map((li) => texto(li))).toEqual([
        '1 Ativa 1/2026',
        '0 Suspensas',
        '0 Concluídas',
        '0 Canceladas',
      ]);
      expect(el.querySelector('.unidades')?.getAttribute('aria-label')).toBe('1 OS: 1 ativa');
    });
  });

  describe('tabela', () => {
    it('mostra as colunas do esboço, na ordem da API, com a vigência formatada', async () => {
      const el = await abrir();
      await responder(seis());

      expect(textos(el, 'th[scope="col"]')).toEqual([
        'OS',
        'Situação',
        'Projeto e fornecedor',
        'Vigência',
        'Consumo',
        'Horas totais',
        'Consumidas',
        'Saldo',
        'Valor',
      ]);
      expect(numerosNaTabela(el)).toEqual([
        '6/2026',
        '5/2026',
        '4/2026',
        '3/2026',
        '2/2026',
        '1/2026',
      ]);

      const primeira = linhasDaTabela(el)[0];
      const celulas = [...primeira.querySelectorAll('td')];
      expect(celulas.map((td) => texto(td))).toEqual([
        '6/2026',
        'Ativa',
        'PRJ-002 Gama Tecnologia Ltda',
        '01/09/2026 a 31/08/2027',
        '0%',
        '340,00 h',
        '0,00 h',
        '340,00 h',
        'R$ 31.900,00',
      ]);
      expect(celulas[0].querySelector('a')?.getAttribute('href')).toBe('/ordens-servico/os-6');
      expect(celulas[0].querySelector('a')?.classList).toContain('numero-estreito');
      expect(celulas[1].querySelector('.situacao')?.classList).toContain('situacao--ativa');
      expect(texto(celulas[2].querySelector('small'))).toBe('Gama Tecnologia Ltda');
      expect(celulas[4].querySelector('.barra.barra--fina')).not.toBeNull();

      expect(linhasDaTabela(el).map((tr) => texto(tr.querySelectorAll('td')[3]))).toEqual([
        '01/09/2026 a 31/08/2027',
        '01/02/2026 a 31/12/2026',
        '01/02/2026 a 31/12/2026',
        '01/02/2026 a 31/12/2026',
        '01/02/2026 a 31/12/2026',
        '01/02/2026 a 31/12/2026',
      ]);
    });

    it('OS cancelada mostra "—" no consumo e no saldo, com as horas devolvidas ao contrato', async () => {
      const el = await abrir();
      await responder(seis());
      const linhas = linhasDaTabela(el);
      const cancelada = linhas[5].querySelectorAll('td');

      expect(texto(cancelada[4])).toBe('—');
      expect(cancelada[4].querySelector('.barra')).toBeNull();
      expect(texto(cancelada[7].querySelector('.saldo__valor'))).toBe('—');
      expect(texto(cancelada[7])).toContain('Horas devolvidas ao contrato');
      expect(texto(cancelada[7])).not.toContain('140,00 h');
      expect(texto(cancelada[5])).toBe('140,00 h');

      // Concluída mantém o saldo, em tom secundário.
      const concluida = linhas[2].querySelectorAll('td');
      expect(texto(concluida[7])).toBe('160,00 h');
      expect(concluida[7].querySelector('.saldo')?.classList).toContain('saldo--secundario');
      expect(linhas[0].querySelector('.saldo')?.classList).not.toContain('saldo--secundario');
    });

    it('pinta o saldo de crítico e marca o consumo com ícone e texto quando o alerta é crítico', async () => {
      const el = await abrir();
      const dados = seis();
      dados[3] = { ...dados[3], horasConsumidas: '180.000000', saldoHoras: '20.000000' };
      await responder(dados);

      const linha = linhasDaTabela(el)[3].querySelectorAll('td');
      expect(linha[7].querySelector('.saldo')?.classList).toContain('saldo--critico');
      expect(texto(linha[7])).toBe('20,00 h');
      const percentual = linha[4].querySelector('.uso__percentual') as HTMLElement;
      expect(percentual.classList).toContain('uso__percentual--critico');
      expect(percentual.querySelector('svg.icone')).not.toBeNull();
      expect(texto(percentual)).toBe('consumo crítico 90%');
      expect((linha[4].querySelector('.barra__parte') as HTMLElement).style.width).toBe('90%');

      expect(linhasDaTabela(el)[0].querySelector('.saldo--critico')).toBeNull();
    });

    it('empilha no celular: cada célula (menos a primeira) tem data-rotulo igual ao th', async () => {
      const el = await abrir();
      await responder(seis());
      const tabela = el.querySelector('table') as HTMLTableElement;
      expect(tabela.classList).toContain('tabela--empilhada');
      const cabecalhos = textos(tabela, 'th[scope="col"]');
      for (const linha of linhasDaTabela(el)) {
        const celulas = [...linha.querySelectorAll('td')];
        expect(celulas[0].hasAttribute('data-rotulo')).toBe(false);
        expect(celulas.slice(1).map((td) => td.getAttribute('data-rotulo'))).toEqual(
          cabecalhos.slice(1),
        );
      }
    });

    it('põe roles explícitos na tabela empilhada', async () => {
      const el = await abrir();
      await responder([os()]);
      const tabela = el.querySelector('table') as HTMLTableElement;
      expect(tabela.getAttribute('role')).toBe('table');
      expect(tabela.querySelector('thead')?.getAttribute('role')).toBe('rowgroup');
      expect(tabela.querySelector('tbody')?.getAttribute('role')).toBe('rowgroup');
      expect(tabela.querySelector('tr')?.getAttribute('role')).toBe('row');
      expect(tabela.querySelector('th')?.getAttribute('role')).toBe('columnheader');
      expect(tabela.querySelector('td')?.getAttribute('role')).toBe('cell');
    });
  });

  describe('filtros', () => {
    it('as abas mostram a contagem por situação e filtram a tabela', async () => {
      const el = await abrir();
      await responder(seis());

      expect(el.querySelector('.abas')?.getAttribute('role')).toBe('group');
      expect(textos(el, '.abas button')).toEqual([
        'Todas 6',
        'Ativas 3',
        'Suspensas 1',
        'Concluídas 1',
        'Canceladas 1',
      ]);
      expect(aba(el, 'Todas').getAttribute('aria-pressed')).toBe('true');

      aba(el, 'Ativas').click();
      await estabilizar();
      expect(numerosNaTabela(el)).toEqual(['6/2026', '3/2026', '2/2026']);
      expect(aba(el, 'Ativas').getAttribute('aria-pressed')).toBe('true');
      expect(aba(el, 'Todas').getAttribute('aria-pressed')).toBe('false');
      expect(TestBed.inject(Router).url).toBe('/ordens-servico?situacao=ativa');
      expect(texto(el.querySelector('.lista-os__status'))).toBe('3 OS na lista');

      // O resumo e os gráficos não mudam com o filtro da tabela.
      expect(el.querySelectorAll('.horas-os__rotulo').length).toBe(4);

      aba(el, 'Todas').click();
      await estabilizar();
      expect(numerosNaTabela(el).length).toBe(6);
      expect(TestBed.inject(Router).url).toBe('/ordens-servico');
    });

    it('o seletor lista os projetos presentes e filtra; as contagens das abas seguem o projeto', async () => {
      const el = await abrir();
      await responder(seis());

      const seletor = el.querySelector('select.seletor') as HTMLSelectElement;
      expect(el.querySelector(`label[for="${seletor.id}"]`)?.textContent?.trim()).toBe('Projeto');
      expect(textos(seletor, 'option')).toEqual([
        'Todos os projetos',
        'PRJ-001 Portal de Serviços',
        'PRJ-002 Sistema de Protocolo',
      ]);

      seletor.value = 'PRJ-002';
      seletor.dispatchEvent(new Event('change'));
      await estabilizar();

      expect(numerosNaTabela(el)).toEqual(['6/2026', '3/2026']);
      expect(textos(el, '.abas button')).toEqual([
        'Todas 2',
        'Ativas 2',
        'Suspensas 0',
        'Concluídas 0',
        'Canceladas 0',
      ]);
      expect(TestBed.inject(Router).url).toBe('/ordens-servico?projeto=PRJ-002');
    });

    it('filtro sem resultado: frase curta e botão que limpa os filtros', async () => {
      const el = await abrir('/ordens-servico?projeto=PRJ-002&situacao=suspensa');
      await responder(seis());

      expect(el.querySelector('table')).toBeNull();
      const sem = el.querySelector('.lista-os__sem-resultado') as HTMLElement;
      expect(texto(sem.querySelector('p'))).toBe('Nenhuma OS suspensa no projeto PRJ-002.');
      const limpar = sem.querySelector('button') as HTMLButtonElement;
      expect(texto(limpar)).toBe('Limpar filtros');

      limpar.click();
      await estabilizar();
      expect(numerosNaTabela(el).length).toBe(6);
      expect((el.querySelector('select.seletor') as HTMLSelectElement).value).toBe('');
      expect(aba(el, 'Todas').getAttribute('aria-pressed')).toBe('true');
      expect(document.activeElement).toBe(aba(el, 'Todas'));
      expect(TestBed.inject(Router).url).toBe('/ordens-servico');
    });

    it('lê a situação e o projeto da query string e ignora valores desconhecidos', async () => {
      const el = await abrir('/ordens-servico?situacao=concluida&projeto=PRJ-001');
      await responder(seis());
      expect(numerosNaTabela(el)).toEqual(['4/2026']);
      expect(aba(el, 'Concluídas').getAttribute('aria-pressed')).toBe('true');
      expect((el.querySelector('select.seletor') as HTMLSelectElement).value).toBe('PRJ-001');

      await harness.navigateByUrl('/ordens-servico?situacao=xyz&projeto=PRJ-999');
      harness.detectChanges();
      // Mesma rota: o componente é reaproveitado e não recarrega.
      expect(numerosNaTabela(el).length).toBe(6);
      expect(aba(el, 'Todas').getAttribute('aria-pressed')).toBe('true');
    });
  });
});
