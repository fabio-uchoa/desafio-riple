import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ResumoOs } from '../ordens-servico.api';
import { ListaOs } from './lista-os';

@Component({ template: 'Nova' })
class NovaStub {}

function os(extra: Partial<ResumoOs> = {}): ResumoOs {
  return {
    id: 'id-1',
    numero: '1/2026',
    processoSei: '359.00000001/2026-01',
    projeto: { codigo: 'PRJ-01', nome: 'Portal' },
    fornecedor: { razaoSocial: 'Alfa Sistemas Ltda' },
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

describe('ListaOs', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'ordens-servico', component: ListaOs },
          { path: 'ordens-servico/nova', component: NovaStub },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  async function abrir(): Promise<HTMLElement> {
    await harness.navigateByUrl('/ordens-servico');
    return harness.routeNativeElement as HTMLElement;
  }

  async function responder(corpo: ResumoOs[]): Promise<void> {
    http.expectOne('/api/ordens-servico').flush(corpo);
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it('mostra o esqueleto enquanto carrega', async () => {
    const el = await abrir();
    expect(el.querySelector('.esqueleto')?.getAttribute('aria-busy')).toBe('true');
    expect(el.querySelector('.esqueleto')?.textContent).toContain('Carregando...');
    http.expectOne('/api/ordens-servico');
  });

  it('mostra uma linha por OS com número, projeto, fornecedor, situação e saldo', async () => {
    const el = await abrir();
    await responder([
      os(),
      os({
        id: 'id-2',
        numero: '2/2026',
        situacao: 'concluida',
        horasTotais: '200.000000',
        saldoHoras: '50.500000',
      }),
      os({ id: 'id-3', numero: '3/2026', situacao: 'suspensa' }),
      os({ id: 'id-4', numero: '4/2026', situacao: 'cancelada' }),
    ]);

    const linhas = [...el.querySelectorAll('tbody tr')];
    expect(linhas.length).toBe(4);
    const celulas = [...linhas[0].querySelectorAll('td')].map((td) => td.textContent?.trim());
    expect(celulas[0]).toBe('1/2026');
    expect(celulas[1]).toBe('Ativa');
    expect(celulas[2]).toBe('150,00 h');
    expect(celulas[3]).toContain('PRJ-01');
    expect(celulas[3]).toContain('Portal');
    expect(celulas[4]).toBe('Alfa Sistemas Ltda');
    expect(linhas.map((l) => l.querySelector('.selo')?.textContent?.trim())).toEqual([
      'Ativa',
      'Concluída',
      'Suspensa',
      'Cancelada',
    ]);
    expect(linhas[1].querySelector('.selo')?.classList).toContain('selo--concluida');
    expect(linhas[1].querySelectorAll('td')[2].textContent?.trim()).toBe('50,50 h');
    expect([...el.querySelectorAll('th[scope="col"]')].map((th) => th.textContent?.trim())).toEqual(
      ['Número', 'Situação', 'Saldo de horas', 'Projeto', 'Fornecedor'],
    );
  });

  it('empilha a tabela no celular: cada célula (menos a primeira) tem data-rotulo igual ao th', async () => {
    const el = await abrir();
    await responder([os(), os({ id: 'id-2', numero: '2/2026' })]);
    const tabela = el.querySelector('table') as HTMLTableElement;
    expect(tabela.classList).toContain('tabela--empilhada');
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

  it('põe roles explícitos na tabela empilhada', async () => {
    const el = await abrir();
    await responder([os()]);
    expect(el.querySelector('table')?.getAttribute('role')).toBe('table');
    expect(el.querySelector('thead')?.getAttribute('role')).toBe('rowgroup');
    expect(el.querySelector('tbody')?.getAttribute('role')).toBe('rowgroup');
    expect(el.querySelector('tr')?.getAttribute('role')).toBe('row');
    expect(el.querySelector('th')?.getAttribute('role')).toBe('columnheader');
    expect(el.querySelector('td')?.getAttribute('role')).toBe('cell');
  });

  it('liga o número ao detalhe e descreve a régua em texto', async () => {
    const el = await abrir();
    await responder([os({ saldoHoras: '50.000000' })]);

    expect(el.querySelector('tbody a')?.getAttribute('href')).toBe('/ordens-servico/id-1');
    const regua = el.querySelector('.regua.regua--fina');
    expect(regua?.getAttribute('role')).toBe('img');
    expect(regua?.getAttribute('aria-label')).toBe('Saldo de 50,00 h de 150,00 h');
    expect((regua?.querySelector('.regua__saldo') as HTMLElement).style.width).toBe('33.3333%');
  });

  it('deixa a régua vazia quando o total é zero', async () => {
    const el = await abrir();
    await responder([os({ horasTotais: '0.000000', saldoHoras: '0.000000' })]);
    expect((el.querySelector('.regua__saldo') as HTMLElement).style.width).toBe('0%');
  });

  it('OS cancelada mostra "—", o apoio e a régua inativa; concluída mantém o saldo com régua inativa', async () => {
    const el = await abrir();
    await responder([
      os({ id: 'c', numero: '5/2026', situacao: 'cancelada', saldoHoras: '150.000000' }),
      os({ id: 'd', numero: '6/2026', situacao: 'concluida', saldoHoras: '20.000000' }),
      os({ id: 'e', numero: '7/2026', situacao: 'ativa' }),
    ]);
    const [cancelada, concluida, ativa] = [...el.querySelectorAll('tbody tr')];

    const celulaCancelada = cancelada.querySelectorAll('td')[2];
    expect(celulaCancelada.querySelector('.saldo__numero')?.textContent?.trim()).toBe('—');
    expect(celulaCancelada.textContent).toContain('Horas devolvidas ao contrato');
    expect(celulaCancelada.textContent).not.toContain('150,00 h');
    const reguaCancelada = cancelada.querySelector('.regua');
    expect(reguaCancelada?.classList).toContain('regua--inativa');
    expect(reguaCancelada?.getAttribute('aria-label')).toBe(
      'OS cancelada: horas devolvidas ao contrato',
    );

    const celulaConcluida = concluida.querySelectorAll('td')[2];
    expect(celulaConcluida.querySelector('.saldo__numero')?.textContent?.trim()).toBe('20,00 h');
    expect(celulaConcluida.querySelector('.saldo__numero')?.classList).toContain(
      'saldo__numero--secundario',
    );
    expect(concluida.querySelector('.regua')?.classList).toContain('regua--inativa');

    expect(ativa.querySelector('.regua')?.classList).not.toContain('regua--inativa');
    expect(ativa.querySelector('.saldo__numero')?.classList).not.toContain(
      'saldo__numero--secundario',
    );
  });

  it('mostra o estado vazio com a frase, a dica e a ação', async () => {
    const el = await abrir();
    await responder([]);

    expect(el.querySelector('table')).toBeNull();
    expect(el.querySelector('.vazio')?.textContent).toContain(
      'Nenhuma ordem de serviço cadastrada.',
    );
    const acao = el.querySelector('.vazio a.botao--principal');
    expect(acao?.textContent?.trim()).toBe('Nova OS');
    expect(acao?.getAttribute('href')).toBe('/ordens-servico/nova');
  });

  it('mostra a mensagem de erro de rede e recarrega ao tentar de novo', async () => {
    const el = await abrir();
    http.expectOne('/api/ordens-servico').error(new ProgressEvent('error'));
    await harness.fixture.whenStable();
    harness.detectChanges();

    const alerta = el.querySelector('.alerta.alerta--erro');
    expect(alerta?.getAttribute('role')).toBe('alert');
    expect(alerta?.textContent).toContain('Não foi possível falar com o servidor.');

    (alerta?.querySelector('button') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(el.querySelector('.alerta')).toBeNull();
    await responder([os()]);
    expect(el.querySelectorAll('tbody tr').length).toBe(1);
  });

  it('mostra a mensagem do servidor quando a API recusa', async () => {
    const el = await abrir();
    http
      .expectOne('/api/ordens-servico')
      .flush(
        { codigo: 'ERRO_INTERNO', mensagem: 'Falha no banco.' },
        { status: 500, statusText: 'x' },
      );
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(el.querySelector('.alerta')?.textContent).toContain('Falha no banco.');
  });

  it('o botão Nova OS leva a /ordens-servico/nova', async () => {
    const el = await abrir();
    await responder([os()]);

    const botao = el.querySelector(
      '.cabecalho-pagina a.botao.botao--principal',
    ) as HTMLAnchorElement;
    expect(botao.textContent?.trim()).toBe('Nova OS');
    botao.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/ordens-servico/nova');
  });
});
