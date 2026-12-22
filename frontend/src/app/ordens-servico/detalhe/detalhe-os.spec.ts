import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DetalheOs, PessoaElegivel, SituacaoOs } from '../ordens-servico.api';
import { DetalheDaOs as DetalheOsComponent } from './detalhe-os';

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

  it('empilha a tabela de itens no celular: data-rotulo igual ao th em cada célula, menos a primeira', async () => {
    await abrir();
    const tabela = el.querySelector('table') as HTMLTableElement;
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

  it('mostra título, selo, quadro de horas com régua, vínculos e itens', async () => {
    await abrir();
    expect(el.querySelector('h1')?.textContent).toContain('OS 1/2026');
    expect(el.querySelector('.selo')?.textContent?.trim()).toBe('Ativa');
    expect(el.querySelector('.selo')?.classList.contains('selo--ativa')).toBe(true);
    const regua = el.querySelector('.regua.regua--larga');
    expect(regua?.getAttribute('role')).toBe('img');
    expect(regua?.getAttribute('aria-label')).toBe('Saldo de 120,00 h de 150,00 h');
    expect((regua?.querySelector('.regua__saldo') as HTMLElement).style.width).toBe('80%');
    const quadro = el.querySelector('.quadro-horas')?.textContent ?? '';
    expect(quadro).toContain('Consumidas');
    expect(quadro).toContain('30,00 h');
    expect(quadro).toContain('Saldo');
    expect(quadro).toContain('120,00 h');
    expect(quadro).toContain('Totais');
    expect(quadro).toContain('150,00 h');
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
    const cabecalhos = textos('table.tabela th');
    expect(cabecalhos).toEqual([
      'Perfil',
      'Horas',
      'Valor unitário',
      'Valor do item',
      'Pessoas alocadas',
    ]);
    const primeira = el.querySelectorAll('tbody tr')[0].textContent ?? '';
    expect(primeira).toContain('Analista de Sistemas');
    expect(primeira).toContain('100,00 h');
    expect(primeira).toContain('R$ 100,00');
    expect(primeira).toContain('R$ 10.000,00');
    expect(primeira).toContain('Ana Souza');
    expect(el.textContent).toContain('Ninguém alocado neste item.');
    expect(el.querySelector('a[href="/ordens-servico"]')?.textContent).toContain(
      'Ordens de serviço',
    );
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

  it.each<SituacaoOs>(['cancelada', 'concluida'])(
    'OS %s não mostra botões de situação, Editar, Alocar pessoa nem Remover, e não busca elegíveis',
    async (situacao) => {
      await abrir(detalhe({ situacao }));
      for (const t of ['Suspender', 'Reativar', 'Concluir', 'Cancelar', 'Remover', 'Alocar']) {
        expect(botao(t)).toBeNull();
      }
      expect(el.querySelector('a[href$="/editar"]')).toBeNull();
      expect(el.textContent).not.toContain('Alocar pessoa');
      expect(el.querySelector('.selo--' + situacao)).not.toBeNull();
      expect(el.textContent).toContain('Ana Souza');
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
    expect(el.querySelector('.selo')?.textContent?.trim()).toBe('Suspensa');
    expect(botao('Reativar')).not.toBeNull();
  });

  it('Cancelar pede confirmação e só chama o PATCH se confirmada', async () => {
    await abrir();
    const origem = botao('Cancelar')!;
    origem.click();
    await atualizar();
    const conf = el.querySelector('.confirmacao') as HTMLElement;
    expect(conf.textContent).toContain('Cancelar a OS 1/2026? O valor volta para a ESP.');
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
    expect(el.querySelector('.selo')?.textContent?.trim()).toBe('Cancelada');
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
    const alerta = el.querySelector(
      '.acoes-situacao .alerta--erro, .cabecalho-pagina + .alerta--erro',
    );
    expect(alerta?.getAttribute('role')).toBe('alert');
    expect(alerta?.textContent).toContain('Transição não permitida.');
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
    const linha = el.querySelectorAll('tbody tr')[1] as HTMLElement;
    botao('Alocar', linha)!.click();
    const post = http.expectOne('/api/ordens-servico/id-1/itens/i-2/alocacoes');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ pessoaId: 'pe-2' });
    post.flush({ id: 'a-1' });
    const base = detalhe();
    base.itens[1].alocados = [{ pessoaId: 'pe-2', nome: 'Bruno Lima' }];
    http.expectOne('/api/ordens-servico/id-1').flush(base);
    await atualizar();
    const depois = el.querySelectorAll('tbody tr')[1].textContent ?? '';
    expect(depois).toContain('Bruno Lima');
    expect(depois).not.toContain('Ninguém alocado neste item.');
  });

  it('422 na alocação mostra a mensagem do servidor junto do item', async () => {
    await abrir();
    const select = el.querySelectorAll<HTMLSelectElement>('select')[1];
    select.value = 'pe-2';
    select.dispatchEvent(new Event('change'));
    await atualizar();
    botao('Alocar', el.querySelectorAll('tbody tr')[1])!.click();
    http
      .expectOne('/api/ordens-servico/id-1/itens/i-2/alocacoes')
      .flush(
        { codigo: 'OS_PESSOA_FORA_DA_UNIDADE', mensagem: 'A pessoa não é da unidade da OS.' },
        { status: 422, statusText: 'x' },
      );
    await atualizar();
    const alerta = el.querySelectorAll('tbody tr')[1].querySelector('.alerta--erro');
    expect(alerta?.getAttribute('role')).toBe('alert');
    expect(alerta?.textContent).toContain('A pessoa não é da unidade da OS.');
    expect(el.querySelectorAll('tbody tr')[0].querySelector('.alerta--erro')).toBeNull();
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
    const linha = el.querySelectorAll('tbody tr')[0];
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
    expect(el.querySelector('table')).toBeNull();
  });

  it('erro de rede mostra a mensagem de rede', async () => {
    await harness.navigateByUrl('/ordens-servico/id-1');
    el = harness.routeNativeElement as HTMLElement;
    http.expectOne('/api/ordens-servico/id-1').error(new ProgressEvent('error'));
    await atualizar();
    expect(el.querySelector('.alerta--erro')?.textContent).toContain(
      'Não foi possível falar com o servidor.',
    );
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
    botao('Alocar', el.querySelectorAll('tbody tr')[1])!.click();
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
    const b = botao('Alocar', el.querySelectorAll('tbody tr')[1])!;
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
    it('OS cancelada mostra "—", o apoio e a régua inativa com rótulo coerente', async () => {
      await abrir(
        detalhe({ situacao: 'cancelada', saldoHoras: '150.000000', horasConsumidas: '0.000000' }),
      );
      const saldo = el.querySelector('.quadro-horas__saldo') as HTMLElement;
      expect(saldo.querySelector('dd')?.textContent?.trim()).toBe('—');
      expect(saldo.textContent).toContain('Horas devolvidas ao contrato');
      expect(saldo.textContent).not.toContain('150,00 h');
      const regua = el.querySelector('.regua--larga');
      expect(regua?.classList).toContain('regua--inativa');
      expect(regua?.getAttribute('aria-label')).toBe('OS cancelada: horas devolvidas ao contrato');
    });

    it('OS concluída mantém o número do saldo, em tom secundário, com régua inativa', async () => {
      await abrir(detalhe({ situacao: 'concluida' }));
      const saldo = el.querySelector('.quadro-horas__saldo') as HTMLElement;
      expect(saldo.querySelector('dd')?.textContent?.trim()).toBe('120,00 h');
      expect(saldo.classList).toContain('quadro-horas__saldo--secundario');
      expect(el.querySelector('.regua--larga')?.classList).toContain('regua--inativa');
    });

    it('OS ativa mantém régua e saldo em destaque', async () => {
      await abrir();
      expect(el.querySelector('.regua--larga')?.classList).not.toContain('regua--inativa');
      expect(el.querySelector('.quadro-horas__saldo')?.classList).not.toContain(
        'quadro-horas__saldo--secundario',
      );
    });
  });

  describe('foco depois de alocar e remover', () => {
    it('depois de alocar, o foco vai para o select do item', async () => {
      await abrir();
      const select = el.querySelectorAll<HTMLSelectElement>('select')[1];
      select.value = 'pe-2';
      select.dispatchEvent(new Event('change'));
      await atualizar();
      botao('Alocar', el.querySelectorAll('tbody tr')[1])!.click();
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
    botao('Alocar', el.querySelectorAll('tbody tr')[1])!.click();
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
    botao('Alocar', el.querySelectorAll('tbody tr')[0])!.click();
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
