import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ResumoOs } from '../ordens-servico.api';
import { fixarHoje, RELOGIO, Relogio } from '../situacao-os';
import { ListaOs, escalaDeHoras } from './lista-os';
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

describe('escalaDeHoras', () => {
  it('fecha a escala na marca redonda logo acima do maior total', () => {
    const escala = escalaDeHoras(340);
    expect(escala.fim).toBe(400);
    expect(escala.marcas.map((m) => m.rotulo)).toEqual(['0 h', '100 h', '200 h', '300 h', '400 h']);
    expect(escala.marcas.map((m) => m.posicao)).toEqual(['0%', '25%', '50%', '75%', '100%']);
    expect(escalaDeHoras(80).fim).toBe(80);
    expect(escalaDeHoras(127.25).fim).toBe(150);
    expect(escalaDeHoras(2400).marcas.at(-1)?.rotulo).toBe('2.500 h');
    expect(escalaDeHoras(127.25).marcas.map((m) => m.posicao)).toEqual([
      '0%',
      '33.33%',
      '66.67%',
      '100%',
    ]);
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
      // Número da OS em numeral estreito, sem sublinhado fixo (a classe do link cuida disso).
      expect(rotulos[0].querySelector('a')?.classList).toContain('numero-estreito');
      expect(rotulos[0].querySelector('a')?.classList).toContain('lista-os__link');

      // Escala de 0 a 400 h: o comprimento é proporcional às horas totais, em fração da escala.
      const plots = [...secao.querySelectorAll<HTMLElement>('.horas-os__plot')];
      expect(plots.map((p) => p.style.getPropertyValue('--comprimento'))).toEqual([
        '0.85',
        '0.2',
        '0.5',
        '0.3181',
      ]);
      const barras = [...secao.querySelectorAll<HTMLElement>('.horas-os__barra')];
      // A barra das horas: o fundo azul claro é o saldo e o cobalto, o consumido.
      expect(
        barras.every((b) =>
          b.querySelector('.horas-os__horas')?.matches('.barra.barra--saldo.barra--grossa'),
        ),
      ).toBe(true);
      // A grade vertical mede a mesma escala do eixo.
      expect(
        [...plots[0].querySelectorAll<HTMLElement>('.horas-os__grade i')].map((i) => i.style.left),
      ).toEqual(['0%', '25%', '50%', '75%', '100%']);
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
        barras.map(
          (b) => (b.querySelector('.horas-os__horas .barra__parte') as HTMLElement).style.width,
        ),
      ).toEqual(['0%', '0%', '0%', '0%']);
      expect(secao.querySelector('.aviso')).toBeNull();
    });

    it('diz a escala na meta do cabeçalho: ativas e suspensas, de 0 ao fim do eixo', async () => {
      const el = await abrir();
      await responder(seis());
      const cabecalho = el.querySelector('.visao__horas .secao-cabecalho') as HTMLElement;
      expect(texto(cabecalho.querySelector('h2'))).toBe('Horas por OS');
      expect(texto(cabecalho.querySelector('.secao-cabecalho__meta'))).toBe(
        'Ativas e suspensas, de 0 a 400 h',
      );
    });

    it('anota à direita da barra: percentual, pausa ou aviso, e o prazo por último', async () => {
      const el = await abrir();
      const dados = seis();
      dados[3] = { ...dados[3], horasConsumidas: '180.000000', saldoHoras: '20.000000' }; // 90%
      await responder(dados);

      const plots = [...el.querySelectorAll('.horas-os__plot')];
      // Em cada linha do desenho: a grade atrás, a barra e, depois dela, a anotação.
      for (const plot of plots) {
        expect([...plot.children].map((c) => c.classList[0])).toEqual([
          'horas-os__grade',
          'horas-os__barra',
          'horas-os__nota',
        ]);
      }
      const notas = plots.map((p) => p.querySelector('.horas-os__nota') as HTMLElement);
      expect(notas.map((n) => texto(n))).toEqual([
        '0% prazo 30%',
        '0% Suspensa prazo 97%',
        '90% Crítico: restam 20,00 h prazo 97%',
        '0% prazo 97%',
      ]);
      // Ordem dentro da anotação: o percentual primeiro, o prazo por último.
      expect([...notas[1].children].map((c) => c.classList[0])).toEqual([
        'horas-os__percentual',
        'horas-os__suspensa',
        'horas-os__prazo-texto',
      ]);
      expect([...notas[2].children].map((c) => c.classList[0])).toEqual([
        'horas-os__percentual',
        'aviso',
        'horas-os__prazo-texto',
      ]);
    });

    it('desenha o prazo decorrido de cada OS num traço grafite sob a barra, sem alerta', async () => {
      const el = await abrir();
      await responder(seis());

      const secao = el.querySelector('.horas-os') as HTMLElement;
      const prazos = [...secao.querySelectorAll<HTMLElement>('.horas-os__barra .horas-os__prazo')];
      expect(prazos.length).toBe(4);
      // A variante tempo de .barra: grafite, sem cor de alerta.
      expect(prazos.every((p) => p.classList.contains('barra--tempo'))).toBe(true);
      // 6/2026 (01/09/2026 a 31/08/2027): 112 de 365 dias. As outras (01/02 a 31/12/2026):
      // 324 de 334 dias. O traço mede em % da própria barra da OS.
      expect(
        prazos.map((p) => (p.querySelector('.barra__parte') as HTMLElement).style.width),
      ).toEqual(['30.68%', '97.01%', '97.01%', '97.01%']);
      expect(textos(secao, '.horas-os__prazo-texto')).toEqual([
        'prazo 30%',
        'prazo 97%',
        'prazo 97%',
        'prazo 97%',
      ]);
      expect(secao.querySelector('.horas-os__prazo-texto')?.className).not.toMatch(
        /atencao|critico/,
      );
      expect(secao.querySelector('.aviso')).toBeNull();
    });

    it('o prazo decorrido segue o relógio: vigência que ainda não começou fica em 0%', async () => {
      const el = await abrir();
      await responder([
        os({ id: 'a', vigenciaInicio: '2027-01-01', vigenciaFim: '2027-12-31' }),
        os({ id: 'b', numero: '2/2026', vigenciaInicio: '2026-01-01', vigenciaFim: '2026-12-21' }),
      ]);
      const prazos = [...el.querySelectorAll<HTMLElement>('.horas-os__prazo .barra__parte')];
      expect(prazos.map((p) => p.style.width)).toEqual(['0%', '100%']);
      expect(textos(el, '.horas-os__prazo-texto')).toEqual(['prazo 0%', 'prazo 100%']);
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

    it('avisa "Crítico: restam X h" e "Atenção: restam X h", com texto além da cor (RN-22)', async () => {
      const el = await abrir();
      const dados = seis();
      dados[0] = { ...dados[0], horasConsumidas: '255.000000', saldoHoras: '85.000000' }; // 75%
      dados[3] = { ...dados[3], horasConsumidas: '180.000000', saldoHoras: '20.000000' }; // 90%
      await responder(dados);

      const plots = [...el.querySelectorAll('.horas-os__plot')];
      expect(textos(el, '.horas-os__percentual')).toEqual(['75%', '0%', '90%', '0%']);
      expect(
        plots.map(
          (p) => (p.querySelector('.horas-os__horas .barra__parte') as HTMLElement).style.width,
        ),
      ).toEqual(['75%', '0%', '90%', '0%']);

      const critico = plots[2].querySelector('.aviso') as HTMLElement;
      expect(critico.classList).toContain('aviso--critico');
      expect(texto(critico)).toBe('Crítico: restam 20,00 h');
      expect(critico.querySelector('svg.icone')).not.toBeNull();
      expect(plots[2].querySelector('.horas-os__percentual')?.classList).toContain(
        'horas-os__percentual--critico',
      );

      const atencao = plots[0].querySelector('.aviso') as HTMLElement;
      expect(atencao.classList).toContain('aviso--atencao');
      expect(texto(atencao)).toBe('Atenção: restam 85,00 h');
      // Mesmo ícone, mas o texto visível diz qual é o estado.
      expect(atencao.querySelector('svg.icone')).not.toBeNull();

      expect(plots[1].querySelector('.aviso')).toBeNull();
      expect(plots[3].querySelector('.aviso')).toBeNull();
    });

    it('diz "excedeu" quando o consumo passa das horas totais', async () => {
      const el = await abrir();
      await responder([
        os({ horasTotais: '100.000000', horasConsumidas: '110.000000', saldoHoras: '-10.000000' }),
      ]);
      expect(texto(el.querySelector('.horas-os .aviso'))).toBe('Crítico: excedeu 10,00 h');
      expect(textos(el, '.horas-os__percentual')).toEqual(['110%']);
    });

    it('só a OS ativa alerta: a suspensa com 90% não ganha aviso nem cor', async () => {
      const el = await abrir();
      const dados = seis();
      dados[1] = { ...dados[1], horasConsumidas: '72.000000', saldoHoras: '8.000000' }; // 90%
      await responder(dados);

      const plot = el.querySelectorAll('.horas-os__plot')[1];
      expect(texto(plot.querySelector('.horas-os__percentual'))).toBe('90%');
      expect(plot.querySelector('.aviso')).toBeNull();
      expect(plot.querySelector('.horas-os__percentual')?.className).not.toMatch(/atencao|critico/);
      const linha = linhasDaTabela(el)[1];
      expect(linha.querySelector('.uso__aviso')).toBeNull();
      expect(linha.querySelector('.saldo--critico')).toBeNull();
      expect(el.querySelector('.horas-os__grafico')?.getAttribute('aria-label')).not.toContain(
        'consumo crítico',
      );
    });

    it('84,6 de 100 h é 84%, truncado como no detalhe, e ainda em atenção', async () => {
      const el = await abrir();
      await responder([
        os({ horasTotais: '100.000000', horasConsumidas: '84.600000', saldoHoras: '15.400000' }),
      ]);
      expect(textos(el, '.horas-os__percentual')).toEqual(['84%']);
      expect(texto(el.querySelector('.horas-os .aviso'))).toBe('Atenção: restam 15,40 h');
      expect(texto(linhasDaTabela(el)[0].querySelector('.uso__percentual'))).toBe('84%');
    });

    it('resume o gráfico em role="img" com a legenda Consumidas, Saldo e Prazo decorrido', async () => {
      const el = await abrir();
      const dados = seis();
      dados[3] = { ...dados[3], horasConsumidas: '180.000000', saldoHoras: '20.000000' };
      await responder(dados);

      const grafico = el.querySelector('.horas-os__grafico');
      expect(grafico?.getAttribute('role')).toBe('img');
      const descricao = grafico?.getAttribute('aria-label') ?? '';
      expect(descricao).toContain(
        'Horas por OS ativas e suspensas, escala de 0 a 400 h, com o prazo decorrido de cada uma.',
      );
      expect(descricao).toContain(
        '6/2026: 0,00 h de 340,00 h consumidas, 0%; prazo decorrido 30%.',
      );
      expect(descricao).toContain(
        '5/2026, suspensa: 0,00 h de 80,00 h consumidas, 0%; prazo decorrido 97%.',
      );
      expect(descricao).toContain(
        '3/2026: 180,00 h de 200,00 h consumidas, 90%, consumo crítico, restam 20,00 h; prazo decorrido 97%.',
      );
      // Os links ficam fora do role="img", para continuarem acessíveis.
      expect(grafico?.querySelector('a')).toBeNull();
      expect(textos(el, '.visao__horas .chave__item')).toEqual([
        'Consumidas',
        'Saldo',
        'Prazo decorrido',
      ]);
      // As amostras novas: cobalto, azul claro do saldo e o traço grafite do prazo.
      expect(
        [...el.querySelectorAll('.visao__horas .chave .amostra')].map((a) =>
          [...a.classList].filter((c) => c.startsWith('amostra--')).join(' '),
        ),
      ).toEqual(['amostra--consumo', 'amostra--saldo', 'amostra--tempo amostra--traco']);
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
      // O ponto na cor de cada situação (a cancelada no cinza claro): o modificador da .situacao.
      expect(
        itens.map((li) =>
          [...(li.querySelector('.situacao')?.classList ?? [])].find((c) =>
            c.startsWith('situacao--'),
          ),
        ),
      ).toEqual([
        'situacao--ativa',
        'situacao--suspensa',
        'situacao--concluida',
        'situacao--cancelada',
      ]);
    });

    it('cada linha segue a ordem do esboço: ponto e rótulo, números das OS, contagem à direita', async () => {
      const el = await abrir();
      await responder(seis());

      const itens = [...el.querySelectorAll('.por-situacao li')];
      for (const li of itens) {
        expect(
          [...li.children].map((c) => [...c.classList].find((k) => k.startsWith('por-situacao__'))),
        ).toEqual(['por-situacao__rotulo', 'por-situacao__numeros', 'por-situacao__contagem']);
      }
      // O rótulo é a .situacao (ponto antes do texto); números em small; contagem em numeral estreito.
      expect(itens[0].children[0].classList).toContain('situacao');
      expect(itens[0].children[1].tagName).toBe('SMALL');
      expect(itens[0].children[2].classList).toContain('numero-estreito');
      expect(itens.map((li) => texto(li))).toEqual([
        'Ativas 6/2026, 3/2026, 2/2026 3',
        'Suspensa 5/2026 1',
        'Concluída 4/2026 1',
        'Cancelada 1/2026 1',
      ]);
    });

    it('usa o plural quando a contagem é zero', async () => {
      const el = await abrir();
      await responder([os()]);
      const itens = [...el.querySelectorAll('.por-situacao li')];
      expect(itens.map((li) => texto(li))).toEqual([
        'Ativa 1/2026 1',
        'Suspensas 0',
        'Concluídas 0',
        'Canceladas 0',
      ]);
      // Sem OS, a linha não tem números e fica apagada.
      expect(itens[1].querySelector('small')).toBeNull();
      expect(itens[1].classList).toContain('por-situacao--zero');
      expect(itens[0].classList).not.toContain('por-situacao--zero');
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
      // Numeral estreito, sem sublinhado fixo (sublinha no hover e no foco: .lista-os__link).
      expect(celulas[0].querySelector('a')?.classList).toContain('numero-estreito');
      expect(celulas[0].querySelector('a')?.classList).toContain('lista-os__link');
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

    it('escreve a vigência em duas linhas: o início e, embaixo, "a" mais o fim em small', async () => {
      const el = await abrir();
      await responder(seis());

      const vigencias = linhasDaTabela(el).map((tr) => tr.querySelectorAll('td')[3]);
      expect(vigencias.every((td) => td.getAttribute('data-rotulo') === 'Vigência')).toBe(true);
      expect(vigencias.map((td) => texto(td.querySelector('.lista-os__inicio')))).toEqual([
        '01/09/2026',
        '01/02/2026',
        '01/02/2026',
        '01/02/2026',
        '01/02/2026',
        '01/02/2026',
      ]);
      expect(vigencias.map((td) => texto(td.querySelector('small')))).toEqual([
        'a 31/08/2027',
        'a 31/12/2026',
        'a 31/12/2026',
        'a 31/12/2026',
        'a 31/12/2026',
        'a 31/12/2026',
      ]);
      // As duas linhas ficam num só filho da célula (no celular, a coluna de valor do par).
      expect(vigencias[0].children.length).toBe(1);
      expect(
        vigencias[0].querySelector(':scope > span > .lista-os__inicio + small'),
      ).not.toBeNull();
    });

    it('OS cancelada mostra "—" no consumo e no saldo, com as horas devolvidas ao contrato', async () => {
      const el = await abrir();
      await responder(seis());
      const linhas = linhasDaTabela(el);
      const cancelada = linhas[5].querySelectorAll('td');

      expect(texto(cancelada[4])).toBe('—');
      expect(cancelada[4].querySelector('.barra')).toBeNull();
      // No cartão do celular esse traço some (a classe o esconde); as OS com consumo não a levam.
      expect(cancelada[4].classList).toContain('lista-os__consumo--vazio');
      expect(linhas[0].querySelectorAll('td')[4].classList).not.toContain('lista-os__consumo--vazio');
      expect(texto(cancelada[7].querySelector('.saldo__valor'))).toBe('—');
      expect(texto(cancelada[7].querySelector('small'))).toBe('horas devolvidas');
      expect(texto(cancelada[7])).toBe('— horas devolvidas');
      expect(cancelada[7].querySelector('.saldo')?.classList).toContain('saldo--cancelada');
      expect(texto(cancelada[5])).toBe('140,00 h');
      // Só a cancelada leva o texto de apoio.
      expect(linhas[0].querySelectorAll('td')[7].querySelector('small')).toBeNull();

      // Concluída mantém o saldo, em tom secundário.
      const concluida = linhas[2].querySelectorAll('td');
      expect(texto(concluida[7])).toBe('160,00 h');
      expect(concluida[7].querySelector('.saldo')?.classList).toContain('saldo--secundario');
      expect(linhas[0].querySelector('.saldo')?.classList).not.toContain('saldo--secundario');
    });

    it('marca o consumo crítico com ícone, cor e a palavra "Crítico" visível', async () => {
      const el = await abrir();
      const dados = seis();
      dados[3] = { ...dados[3], horasConsumidas: '180.000000', saldoHoras: '20.000000' };
      await responder(dados);

      const linha = linhasDaTabela(el)[3].querySelectorAll('td');
      expect(linha[7].querySelector('.saldo')?.classList).toContain('saldo--critico');
      expect(texto(linha[7])).toBe('20,00 h');
      const percentual = linha[4].querySelector('.uso__percentual') as HTMLElement;
      expect(percentual.classList).toContain('uso__percentual--critico');
      expect(texto(percentual)).toBe('90%');
      const aviso = linha[4].querySelector('.uso__aviso') as HTMLElement;
      expect(aviso.classList).toContain('aviso--critico');
      expect(aviso.querySelector('svg.icone')).not.toBeNull();
      // Texto visível, sem depender de texto oculto.
      expect(aviso.querySelector('.visualmente-oculto')).toBeNull();
      expect(texto(linha[4])).toBe('90% Crítico');
      expect((linha[4].querySelector('.barra__parte') as HTMLElement).style.width).toBe('90%');

      expect(linhasDaTabela(el)[0].querySelector('.saldo--critico')).toBeNull();
      expect(linhasDaTabela(el)[0].querySelector('.uso__aviso')).toBeNull();
    });

    it('marca o consumo em atenção com a palavra "Atenção" visível', async () => {
      const el = await abrir();
      const dados = seis();
      dados[0] = { ...dados[0], horasConsumidas: '255.000000', saldoHoras: '85.000000' }; // 75%
      await responder(dados);

      const celula = linhasDaTabela(el)[0].querySelectorAll('td')[4];
      expect(texto(celula)).toBe('75% Atenção');
      expect(celula.querySelector('.uso__aviso')?.classList).toContain('aviso--atencao');
      expect(celula.querySelector('.uso__percentual')?.classList).toContain(
        'uso__percentual--atencao',
      );
      // Atenção não pinta o saldo; só o crítico.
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

    it('no celular vira cartão: cada célula leva a classe da coluna e o texto não muda', async () => {
      const el = await abrir();
      await responder(seis());
      const tabela = el.querySelector('table') as HTMLTableElement;
      // A variante cartão da empilhada: o CSS compõe o cartão pelas classes das células.
      expect(tabela.classList).toContain('tabela--empilhada');
      expect(tabela.classList).toContain('tabela--cartao');
      for (const linha of linhasDaTabela(el)) {
        expect(
          [...linha.querySelectorAll('td')].map((td) =>
            [...td.classList].find((c) => c.startsWith('lista-os__')),
          ),
        ).toEqual([
          'lista-os__os',
          'lista-os__situacao',
          'lista-os__projeto',
          'lista-os__vigencia',
          'lista-os__consumo',
          'lista-os__total',
          'lista-os__consumidas',
          'lista-os__saldo',
          'lista-os__valor',
        ]);
      }
      // "de saldo", "totais", "consumidas" e os "·" do cartão são só CSS (texto alternativo
      // vazio): o leitor de tela ouve o rótulo de data-rotulo e o valor, como no computador.
      const celulas = [...linhasDaTabela(el)[4].querySelectorAll('td')];
      expect(celulas.slice(5).map((td) => [td.getAttribute('data-rotulo'), texto(td)])).toEqual([
        ['Horas totais', '127,25 h'],
        ['Consumidas', '0,00 h'],
        ['Saldo', '127,25 h'],
        ['Valor', 'R$ 14.000,00'],
      ]);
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
    expect(textos(el, '.horas-os__prazo-texto')).toEqual(['prazo 99%']);

    hoje.set('2026-12-31');
    await harness.fixture.whenStable();
    expect(textos(el, '.horas-os__prazo-texto')).toEqual(['prazo 100%']);
    http.verify();
  });
});

describe('ListaOs para quem consulta e não gerencia', () => {
  async function abrir(): Promise<{ el: HTMLElement; responder: (c: ResumoOs[]) => Promise<void> }> {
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
    expect(texto(el.querySelector('.vazio__frase'))).toBe(
      'Nenhuma ordem de serviço cadastrada.',
    );
  });
});
