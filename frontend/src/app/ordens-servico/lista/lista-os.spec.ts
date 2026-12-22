import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ResumoOs } from '../ordens-servico.api';
import { fixarHoje, RELOGIO, Relogio } from '../situacao-os';
import { ListaOs } from './lista-os';
import { ADMIN, comSessao } from '../../acesso/sessao-de-teste';

@Component({ selector: 'app-nova-stub', template: 'Nova' })
class NovaStub {}

@Component({ selector: 'app-detalhe-stub', template: 'Detalhe' })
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

/** Texto que chega ao leitor de tela: sem o que está em aria-hidden. */
function textoAcessivel(el: Element | null | undefined): string {
  if (!el) return '';
  const copia = el.cloneNode(true) as Element;
  copia.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
  return texto(copia);
}

/** Só o texto direto do elemento, sem o dos filhos (o valor da conta sem a unidade). */
function textoProprio(el: Element | null | undefined): string {
  return [...(el?.childNodes ?? [])]
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent ?? '')
    .join('')
    .trim();
}

describe('ListaOs', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        comSessao(ADMIN),
        // Vigência de exemplo: 01/02/2026 a 31/12/2026; em 21/12, 324 de 334 dias (97%).
        fixarHoje('2026-12-21'),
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
      expect(el.querySelector('.conta')).toBeNull();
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

  describe('a conta', () => {
    /** Duas em andamento, com horas fracionadas, e duas fora da conta. */
    function quatro(): ResumoOs[] {
      return [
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
      ];
    }

    it('conta as OS em andamento (ativas e suspensas) e soma as horas fracionadas delas', async () => {
      const el = await abrir();
      await responder(quatro());

      const conta = el.querySelector('.conta') as HTMLElement;
      const termos = [...conta.querySelectorAll('.conta__termo')];
      // O valor sem a unidade: soma exata, 120 + 7,25 e 30,5 + 0,25.
      expect(termos.map((t) => textoProprio(t.querySelector('.conta__valor')))).toEqual([
        '2',
        '127,25',
        '30,75',
        '96,50',
      ]);
      // A quantidade de OS não leva unidade; as horas levam "h" em __unidade.
      expect(termos.map((t) => texto(t.querySelector('.conta__unidade')))).toEqual([
        '',
        'h',
        'h',
        'h',
      ]);
      // "Alocadas", não "reservadas": o servidor também reserva as horas da OS concluída.
      expect(termos.map((t) => texto(t.querySelector('.conta__rotulo')))).toEqual([
        'OS ativas e suspensas',
        'alocadas',
        'consumidas',
        'de saldo',
      ]);
      expect(conta.textContent).not.toContain('reservadas');
      // Nenhuma caixa nem cartão de métrica: só tipografia. E nada do .numero-grande, que sai.
      expect(conta.querySelector('.folha, .cartao')).toBeNull();
      expect(el.querySelector('.numero-grande, [class*="numero-grande__"]')).toBeNull();
    });

    it('escreve os termos na ordem: OS, divisor, alocadas − consumidas = saldo', async () => {
      const el = await abrir();
      await responder(quatro());

      const conta = el.querySelector('.conta') as HTMLElement;
      // Cada filho da conta: "termo" (com o modificador), "divisor" ou "operador" (com o sinal).
      const filhos = [...conta.children].map((c) => {
        if (c.classList.contains('conta__termo')) {
          const mods = [...c.classList].filter((k) => k.startsWith('conta__termo--'));
          return ['termo', ...mods.map((k) => k.replace('conta__termo', ''))].join('');
        }
        if (c.classList.contains('conta__operador')) return `operador ${texto(c)}`;
        return c.classList.contains('conta__divisor') ? 'divisor' : c.className;
      });
      expect(filhos).toEqual([
        'termo',
        'divisor',
        'termo',
        'operador −',
        'termo--consumo',
        'operador =',
        'termo--saldo',
      ]);
      // As amostras no rótulo: cobalto no consumido, azul claro no saldo.
      const termos = [...conta.querySelectorAll('.conta__termo')];
      expect(
        termos.map((t) => t.querySelector('.conta__rotulo .amostra')?.className ?? ''),
      ).toEqual(['', '', 'amostra amostra--consumo', 'amostra amostra--saldo']);
    });

    it('é um grupo com nome e lê bem no leitor de tela, sem operadores nem amostras', async () => {
      const el = await abrir();
      await responder(quatro());

      const conta = el.querySelector('.conta') as HTMLElement;
      expect(conta.getAttribute('role')).toBe('group');
      expect(conta.getAttribute('aria-label')).toBe(
        'Resumo das OS em andamento: ativas e suspensas',
      );
      // Operadores, divisor, amostras e a unidade abreviada ficam de fora da leitura.
      for (const seletor of [
        '.conta__operador',
        '.conta__divisor',
        '.amostra',
        '.conta__unidade',
      ]) {
        const marcas = [...conta.querySelectorAll(seletor)];
        expect(marcas.length).toBeGreaterThan(0);
        expect(marcas.every((m) => m.getAttribute('aria-hidden') === 'true')).toBe(true);
      }
      // Cada termo é um bloco lido como "valor, rótulo", com "horas" por extenso.
      expect([...conta.querySelectorAll('.conta__termo')].map((t) => textoAcessivel(t))).toEqual([
        '2 OS ativas e suspensas',
        '127,25 horas alocadas',
        '30,75 horas consumidas',
        '96,50 horas de saldo',
      ]);
      // Fora dos termos, nada é lido: só os termos são filhos visíveis ao leitor de tela.
      expect(
        [...conta.children].filter(
          (c) => !c.classList.contains('conta__termo') && c.getAttribute('aria-hidden') !== 'true',
        ),
      ).toEqual([]);
    });
  });

  it('não tem mais o gráfico "Horas por OS" nem o quadro "Por situação"', async () => {
    const el = await abrir();
    await responder(seis());
    expect(textos(el, 'h2')).toEqual(['Lista de OS']);
    expect(el.querySelector('[role="img"]')).toBeNull();
  });

  describe('tabela', () => {
    function celulas(el: HTMLElement, linha: number): HTMLTableCellElement[] {
      return [...linhasDaTabela(el)[linha].querySelectorAll('td')];
    }

    it('mostra as 7 colunas aprovadas, na ordem da API', async () => {
      const el = await abrir();
      const dados = seis();
      dados[0] = { ...dados[0], horasConsumidas: '40.500000', saldoHoras: '299.500000' };
      await responder(dados);

      expect(textos(el, 'th[scope="col"]')).toEqual([
        'OS',
        'Situação',
        'Projeto e fornecedor',
        'Vigência',
        'Horas',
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
      const primeira = celulas(el, 0);
      expect(primeira.map((td) => texto(td))).toEqual([
        '6/2026',
        'Ativa',
        'PRJ-002 Gama Tecnologia Ltda',
        '01/09/2026 a 31/08/2027 30% do prazo',
        '40,50 de 340 h 11%',
        '299,50 h',
        'R$ 31.900,00',
      ]);
      expect(primeira[0].querySelector('a')?.getAttribute('href')).toBe('/ordens-servico/os-6');
      expect(primeira[1].querySelector('.situacao')?.classList).toContain('situacao--ativa');
      expect((primeira[4].querySelector('.barra__parte') as HTMLElement).style.width).toBe(
        '11.91%',
      );
    });

    it('não repete o ano da vigência que começa e termina no mesmo ano', async () => {
      const el = await abrir();
      await responder(seis());
      expect(texto(celulas(el, 1)[3])).toBe('01/02 a 31/12/2026 97% do prazo');
    });

    it('o prazo fica em 0% antes do início e em 100% no último dia', async () => {
      const el = await abrir();
      await responder([
        os({ id: 'a', vigenciaInicio: '2027-01-01', vigenciaFim: '2027-12-31' }),
        os({ id: 'b', numero: '2/2026', vigenciaInicio: '2026-01-01', vigenciaFim: '2026-12-21' }),
      ]);
      expect(textos(el, '.lista-os__prazo')).toEqual(['0% do prazo', '100% do prazo']);
    });

    it('cancelada: sem barra nem percentual, e o saldo diz que as horas foram devolvidas', async () => {
      const el = await abrir();
      await responder(seis());
      const cancelada = celulas(el, 5);
      expect(texto(cancelada[4])).toBe('0 de 140 h');
      expect(cancelada[4].querySelector('.barra')).toBeNull();
      expect(texto(cancelada[5])).toBe('— horas devolvidas');
      // Concluída mantém o saldo, em tom secundário.
      expect(texto(celulas(el, 2)[5])).toBe('160 h');
      expect(celulas(el, 2)[5].querySelector('.saldo--secundario')).not.toBeNull();
      expect(celulas(el, 0)[5].querySelector('.saldo--secundario')).toBeNull();
    });

    it('escreve "Crítico" e "Atenção" ao lado do percentual, além da cor (RN-22)', async () => {
      const el = await abrir();
      const dados = seis();
      dados[0] = { ...dados[0], horasConsumidas: '255.000000', saldoHoras: '85.000000' }; // 75%
      dados[1] = { ...dados[1], horasConsumidas: '72.000000', saldoHoras: '8.000000' }; // suspensa
      dados[3] = { ...dados[3], horasConsumidas: '180.000000', saldoHoras: '20.000000' }; // 90%
      await responder(dados);

      expect(texto(celulas(el, 0)[4])).toBe('255 de 340 h 75% · Atenção');
      expect(celulas(el, 0)[4].querySelector('.lista-os__uso--atencao')).not.toBeNull();
      expect(celulas(el, 0)[5].querySelector('.saldo--critico')).toBeNull();

      expect(texto(celulas(el, 3)[4])).toBe('180 de 200 h 90% · Crítico');
      expect(celulas(el, 3)[4].querySelector('.lista-os__uso--critico')).not.toBeNull();
      expect(celulas(el, 3)[5].querySelector('.saldo--critico')).not.toBeNull();

      // Só a OS ativa alerta: a suspensa com 90% não ganha palavra nem cor.
      expect(texto(celulas(el, 1)[4])).toBe('72 de 80 h 90%');
      expect(celulas(el, 1)[4].querySelector('[class*="--critico"]')).toBeNull();
    });

    it('84,6 de 100 h é 84%, truncado como no detalhe; acima do total, a barra para em 100%', async () => {
      const el = await abrir();
      await responder([
        os({ horasTotais: '100.000000', horasConsumidas: '84.600000', saldoHoras: '15.400000' }),
        os({
          id: 'b',
          horasTotais: '100.000000',
          horasConsumidas: '110.000000',
          saldoHoras: '-10.000000',
        }),
      ]);
      expect(texto(celulas(el, 0)[4])).toBe('84,60 de 100 h 84% · Atenção');
      expect(texto(celulas(el, 1)[4])).toBe('110 de 100 h 110% · Crítico');
      expect(texto(celulas(el, 1)[5])).toBe('-10 h');
      expect((celulas(el, 1)[4].querySelector('.barra__parte') as HTMLElement).style.width).toBe(
        '100%',
      );
    });

    it('no cartão do celular, as células sem título próprio levam o nome da coluna', async () => {
      const el = await abrir();
      await responder([os()]);
      expect(celulas(el, 0).map((td) => td.getAttribute('data-rotulo'))).toEqual([
        null,
        null,
        'Projeto',
        'Vigência',
        'Horas',
        'Saldo',
        'Valor',
      ]);
      // O conteúdo fica num filho só: é a coluna de valor do par.
      expect(
        celulas(el, 0)
          .slice(2)
          .every((td) => td.children.length === 1),
      ).toBe(true);
    });

    it('põe roles explícitos, que o cartão do celular apagaria', async () => {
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
      // Abas exclusivas: aria-current no botão ativo, não aria-pressed.
      expect(el.querySelector('.abas [aria-pressed]')).toBeNull();
      expect(aba(el, 'Todas').getAttribute('aria-current')).toBe('true');
      expect(el.querySelectorAll('.abas [aria-current]').length).toBe(1);

      aba(el, 'Ativas').click();
      await estabilizar();
      expect(numerosNaTabela(el)).toEqual(['6/2026', '3/2026', '2/2026']);
      expect(aba(el, 'Ativas').getAttribute('aria-current')).toBe('true');
      expect(aba(el, 'Todas').hasAttribute('aria-current')).toBe(false);
      expect(el.querySelectorAll('.abas [aria-current]').length).toBe(1);
      expect(TestBed.inject(Router).url).toBe('/ordens-servico?situacao=ativa');
      expect(texto(el.querySelector('.lista-os__status'))).toBe('1 a 3 de 3 OS');

      // O resumo do topo não muda com o filtro da tabela.
      expect(textoProprio(el.querySelector('.conta__valor'))).toBe('4');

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
      expect(aba(el, 'Todas').getAttribute('aria-current')).toBe('true');
      expect(document.activeElement).toBe(aba(el, 'Todas'));
      expect(TestBed.inject(Router).url).toBe('/ordens-servico');
    });

    it('lê a situação e o projeto da query string e ignora valores desconhecidos', async () => {
      const el = await abrir('/ordens-servico?situacao=concluida&projeto=PRJ-001');
      await responder(seis());
      expect(numerosNaTabela(el)).toEqual(['4/2026']);
      expect(aba(el, 'Concluídas').getAttribute('aria-current')).toBe('true');
      expect((el.querySelector('select.seletor') as HTMLSelectElement).value).toBe('PRJ-001');

      await harness.navigateByUrl('/ordens-servico?situacao=xyz&projeto=PRJ-999');
      harness.detectChanges();
      // Mesma rota: o componente é reaproveitado e não recarrega.
      expect(numerosNaTabela(el).length).toBe(6);
      expect(aba(el, 'Todas').getAttribute('aria-current')).toBe('true');
    });
  });

  /** `n` OS, da mais nova para a mais antiga, como a API devolve. */
  function muitas(n: number): ResumoOs[] {
    return Array.from({ length: n }, (_, i) => os({ id: `os-${n - i}`, numero: `${n - i}/2026` }));
  }

  function buscar(el: HTMLElement, valor: string): Promise<void> {
    const campo = el.querySelector('input[type="search"]') as HTMLInputElement;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    return estabilizar();
  }

  describe('busca por número', () => {
    it('filtra pelo trecho do número, guarda no endereço e acompanha as abas', async () => {
      const el = await abrir();
      await responder(seis());
      const campo = el.querySelector('input[type="search"]') as HTMLInputElement;
      expect(el.querySelector(`label[for="${campo.id}"]`)?.textContent?.trim()).toBe(
        'Número da OS',
      );

      await buscar(el, ' 3/2026 ');
      expect(numerosNaTabela(el)).toEqual(['3/2026']);
      expect(textos(el, '.abas button').slice(0, 2)).toEqual(['Todas 1', 'Ativas 1']);
      expect(TestBed.inject(Router).parseUrl(TestBed.inject(Router).url).queryParams).toEqual({
        numero: '3/2026',
      });

      // Sem a barra, a busca olha só o número: o "2" de 2026 não conta.
      await buscar(el, '2');
      expect(numerosNaTabela(el)).toEqual(['2/2026']);

      await buscar(el, '');
      expect(numerosNaTabela(el).length).toBe(6);
      expect(TestBed.inject(Router).url).toBe('/ordens-servico');
    });

    it('sem resultado, diz o que foi buscado e o botão limpa também a busca', async () => {
      const el = await abrir('/ordens-servico?numero=99&situacao=ativa');
      await responder(seis());
      expect((el.querySelector('input[type="search"]') as HTMLInputElement).value).toBe('99');
      const sem = el.querySelector('.lista-os__sem-resultado') as HTMLElement;
      expect(texto(sem.querySelector('p'))).toBe('Nenhuma OS ativa com o número "99".');
      expect(texto(el.querySelector('.lista-os__status'))).toBe('Nenhuma OS na lista');

      (sem.querySelector('button') as HTMLButtonElement).click();
      await estabilizar();
      expect(numerosNaTabela(el).length).toBe(6);
      expect((el.querySelector('input[type="search"]') as HTMLInputElement).value).toBe('');
      expect(TestBed.inject(Router).url).toBe('/ordens-servico');
    });
  });

  describe('paginação na tela (DN-29)', () => {
    function botao(el: HTMLElement, nome: string): HTMLButtonElement {
      const achado = [...el.querySelectorAll<HTMLButtonElement>('.lista-os__paginas button')].find(
        (b) => (b.getAttribute('aria-label') ?? texto(b)) === nome,
      );
      if (!achado) throw new Error(`Botão ${nome} não encontrado`);
      return achado;
    }

    it('com até 20 OS não há páginas, só a contagem', async () => {
      const el = await abrir();
      await responder(muitas(20));
      expect(linhasDaTabela(el).length).toBe(20);
      expect(el.querySelector('.lista-os__paginas')).toBeNull();
      expect(texto(el.querySelector('.lista-os__contagem'))).toBe('1 a 20 de 20 OS');
    });

    it('mostra 20 por página e anda entre elas, com a página no endereço', async () => {
      const el = await abrir();
      await responder(muitas(45));
      expect(numerosNaTabela(el)[0]).toBe('45/2026');
      expect(linhasDaTabela(el).length).toBe(20);
      expect(texto(el.querySelector('.lista-os__contagem'))).toBe('1 a 20 de 45 OS');
      expect(botao(el, 'Anterior').disabled).toBe(true);
      expect(botao(el, 'Página 1').getAttribute('aria-current')).toBe('page');

      botao(el, 'Página 3').click();
      await estabilizar();
      expect(numerosNaTabela(el)).toEqual(['5/2026', '4/2026', '3/2026', '2/2026', '1/2026']);
      expect(texto(el.querySelector('.lista-os__contagem'))).toBe('41 a 45 de 45 OS');
      expect(botao(el, 'Próxima').disabled).toBe(true);
      expect(TestBed.inject(Router).url).toBe('/ordens-servico?pagina=3');
      // O foco volta ao começo da lista: "Próxima" desabilitada o perderia.
      expect(document.activeElement).toBe(el.querySelector('#titulo-lista'));

      botao(el, 'Anterior').click();
      await estabilizar();
      expect(numerosNaTabela(el)[0]).toBe('25/2026');
      botao(el, 'Página 1').click();
      await estabilizar();
      expect(TestBed.inject(Router).url).toBe('/ordens-servico');
    });

    it('as abas contam todas as páginas, e filtrar ou buscar volta para a primeira', async () => {
      const el = await abrir('/ordens-servico?pagina=2');
      await responder(muitas(45));
      expect(numerosNaTabela(el)[0]).toBe('25/2026');
      expect(textos(el, '.abas button')[0]).toBe('Todas 45');

      aba(el, 'Ativas').click();
      await estabilizar();
      expect(numerosNaTabela(el)[0]).toBe('45/2026');
      expect(TestBed.inject(Router).url).toBe('/ordens-servico?situacao=ativa');

      botao(el, 'Próxima').click();
      await estabilizar();
      await buscar(el, '4');
      expect(texto(el.querySelector('.lista-os__contagem'))).toBe('1 a 10 de 10 OS');
    });

    it('página inválida no endereço cai na mais próxima que existe', async () => {
      const el = await abrir('/ordens-servico?pagina=99');
      await responder(muitas(45));
      expect(texto(el.querySelector('.lista-os__contagem'))).toBe('41 a 45 de 45 OS');
      for (const valor of ['0', '-1', 'abc', '1.5']) {
        await harness.navigateByUrl(`/ordens-servico?pagina=${valor}`);
        harness.detectChanges();
        expect(texto(el.querySelector('.lista-os__contagem'))).toBe('1 a 20 de 45 OS');
      }
    });
  });
});

describe('ListaOs com o relógio vivo', () => {
  it('refaz o prazo decorrido quando o dia vira, sem recarregar', async () => {
    const hoje = signal('2026-12-30');
    const relogio: Relogio = { hoje };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        comSessao(ADMIN),
        { provide: RELOGIO, useValue: relogio },
        provideRouter([{ path: 'ordens-servico', component: ListaOs }]),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/ordens-servico');
    const el = harness.routeNativeElement as HTMLElement;
    http.expectOne('/api/ordens-servico').flush([os()]);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(textos(el, '.lista-os__prazo')).toEqual(['99% do prazo']);

    hoje.set('2026-12-31');
    await harness.fixture.whenStable();
    expect(textos(el, '.lista-os__prazo')).toEqual(['100% do prazo']);
    http.verify();
  });
});

describe('ListaOs para quem consulta e não gerencia', () => {
  async function abrir(): Promise<{
    el: HTMLElement;
    responder: (c: ResumoOs[]) => Promise<void>;
  }> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        comSessao({ ...ADMIN, permissoes: ['os:consultar_todas'] }),
        provideRouter([{ path: 'ordens-servico', component: ListaOs }]),
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/ordens-servico');
    return {
      el: harness.routeNativeElement as HTMLElement,
      responder: async (corpo) => {
        TestBed.inject(HttpTestingController).expectOne('/api/ordens-servico').flush(corpo);
        await harness.fixture.whenStable();
        harness.detectChanges();
      },
    };
  }

  it('não oferece "Nova OS", nem com a lista vazia', async () => {
    const { el, responder } = await abrir();
    expect(el.querySelector('a[href="/ordens-servico/nova"]')).toBeNull();
    await responder([]);
    expect(el.querySelector('a[href="/ordens-servico/nova"]')).toBeNull();
    expect(texto(el.querySelector('.vazio__frase'))).toBe('Nenhuma ordem de serviço cadastrada.');
  });
});
