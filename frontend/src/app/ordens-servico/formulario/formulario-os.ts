import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, Observable, of } from 'rxjs';
import { mensagemDeErro } from '../../erro-api';
import { formatarData, formatarHoras, formatarReais } from '../../formatacao';
import { Icone } from '../../icone';
import {
  Contrato,
  DetalheOs,
  EntradaOs,
  OrdensServicoApi,
  Projeto,
  Unidade,
} from '../ordens-servico.api';
import { ROTULOS_SITUACAO } from '../situacao-os';

const PADRAO_NUMERO = /^(0|[1-9][0-9]*)\/[0-9]{4}$/;
const PADRAO_SEI = /^359\.\d{8}\/\d{4}-\d{2}$/;

const MSG_OBRIGATORIO = 'Preencha este campo.';
const MSGS_OBRIGATORIO: Record<string, string> = {
  numero: 'Informe o número da OS.',
  processoSei: 'Informe o processo SEI.',
  contratoId: 'Selecione o contrato.',
  projetoId: 'Selecione o projeto.',
  espId: 'Selecione a ESP.',
  unidadeId: 'Selecione a unidade.',
  vigenciaInicio: 'Informe a data de início.',
  vigenciaFim: 'Informe a data de fim.',
  itemContratoId: 'Selecione o item do contrato.',
};
const MSG_NUMERO = 'Use o formato número/ano, por exemplo 12/2026.';
const MSG_SEI = 'Use o formato 359.NNNNNNNN/AAAA-NN.';
const MSG_HORAS = 'Informe horas maiores que zero.';
const MSG_CASAS = 'Use no máximo 6 casas decimais.';

const MENSAGENS_PADRAO: Record<string, string> = { numero: MSG_NUMERO, processoSei: MSG_SEI };

// Aritmética só para exibição, em inteiros (BigInt). Quem decide valor e saldo é o servidor.
const MICRO = 1_000_000n; // horas têm 6 casas
const CENTAVOS = 100n;

/** "150.5" -> 150500000n (escala de 6 casas), truncando o que passar. */
function microHoras(decimal: string): bigint {
  const m = /^(\d+)(?:\.(\d*))?$/.exec(decimal.trim());
  if (!m) return 0n;
  return BigInt(m[1] + ((m[2] ?? '') + '000000').slice(0, 6));
}

/** "33.33" -> 3333n. */
function centavos(decimal: string): bigint {
  const m = /^(\d+)(?:\.(\d*))?$/.exec(decimal.trim());
  if (!m) return 0n;
  return BigInt(m[1] + ((m[2] ?? '') + '00').slice(0, 2));
}

function microParaTexto(micro: bigint): string {
  return `${micro / MICRO}.${(micro % MICRO).toString().padStart(6, '0')}`;
}

function centavosParaTexto(valor: bigint): string {
  return `${valor / CENTAVOS}.${(valor % CENTAVOS).toString().padStart(2, '0')}`;
}

/** round(horas × valorUnitario, 2), meio para cima, em centavos. */
function valorDoItem(horas: bigint, valorUnitario: bigint): bigint {
  return (horas * valorUnitario + MICRO / 2n) / MICRO;
}

type LeituraHoras = { normalizado: string } | { erro: 'horas' | 'casas' };

/** Lê "7,25" ou "7.25" como "7.25"; recusa vazio, zero, negativo, texto e mais de 6 casas. */
function lerHoras(texto: unknown): LeituraHoras {
  if (typeof texto !== 'string') return { erro: 'horas' };
  const m = /^(?:(\d+)(?:[.,](\d*))?|[.,](\d+))$/.exec(texto.trim());
  if (!m) return { erro: 'horas' };
  const inteiro = m[1] ?? '0';
  const fracao = m[2] ?? m[3] ?? '';
  if (fracao.length > 6) return { erro: 'casas' };
  const normalizado = `${inteiro}.${fracao || '0'}`;
  return microHoras(normalizado) > 0n ? { normalizado } : { erro: 'horas' };
}

function horasValidas(c: AbstractControl): ValidationErrors | null {
  const leitura = lerHoras(c.value);
  if ('normalizado' in leitura) return null;
  return leitura.erro === 'casas' ? { casas: true } : { horas: true };
}

/** "7.250000" -> "7,25"; "120.000000" -> "120". */
function horasParaCampo(decimal: string): string {
  const [inteiro, fracao = ''] = decimal.split('.');
  const util = fracao.replace(/0+$/, '');
  return util ? `${inteiro},${util}` : inteiro;
}

interface PendenciaItem {
  grupo: FormGroup;
  acao: 'remover' | 'trocar';
  indice: number;
  perfil: string;
  anterior: string;
  pessoas: number;
}

/** Quanto do disponível no contrato a linha pede: largura da barra fina e o mesmo em texto. */
interface PedidoItem {
  largura: number;
  texto: string;
}

interface LinhaItem {
  grupo: FormGroup;
  alocados: number;
  textoAlocados: string | null;
  disponivel: string;
  pedido: PedidoItem | null;
  valor: string;
}

/** Só exibição: horas pedidas sobre as disponíveis, sem regra nenhuma (quem recusa é o servidor). */
function pedidoDoItem(pedidas: bigint, disponiveis: bigint): PedidoItem {
  if (disponiveis <= 0n) {
    return pedidas > 0n
      ? { largura: 100, texto: 'Não há horas disponíveis neste item do contrato' }
      : { largura: 0, texto: 'Nenhuma hora pedida e nenhuma disponível' };
  }
  const decimos = Number((pedidas * 1000n) / disponiveis); // décimos de ponto percentual
  const inteiro = Math.round(decimos / 10);
  const percentual = pedidas > 0n && inteiro === 0 ? 'menos de 1%' : `${inteiro}%`;
  return {
    largura: Math.min(decimos / 10, 100),
    texto: `Esta OS pede ${percentual} das horas disponíveis`,
  };
}

@Component({
  selector: 'app-formulario-os',
  imports: [ReactiveFormsModule, RouterLink, Icone],
  styleUrl: './formulario-os.scss',
  templateUrl: './formulario-os.html',
})
export class FormularioOs {
  private readonly api = inject(OrdensServicoApi);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Id da OS em edição; nulo na criação. */
  protected readonly osId = this.rota.snapshot.paramMap.get('id');

  protected readonly carregando = signal(true);
  protected readonly erroCarga = signal<string | null>(null);
  protected readonly salvando = signal(false);
  protected readonly erroServidor = signal<string | null>(null);
  protected readonly tentou = signal(false);

  protected readonly contratos = signal<Contrato[]>([]);
  protected readonly projetos = signal<Projeto[]>([]);
  protected readonly unidades = signal<Unidade[]>([]);
  /** A OS como veio do servidor, na edição: dá o número e a situação do cabeçalho. */
  protected readonly original = signal<DetalheOs | null>(null);
  protected readonly rotulosSituacao = ROTULOS_SITUACAO;

  protected readonly itens = new FormArray<FormGroup>([]);
  protected readonly form = new FormGroup({
    numero: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(PADRAO_NUMERO)],
    }),
    processoSei: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(PADRAO_SEI)],
    }),
    contratoId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    projetoId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    espId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    unidadeId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    vigenciaInicio: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    vigenciaFim: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    itens: this.itens,
  });

  protected readonly pendencia = signal<PendenciaItem | null>(null);
  /** Pessoas alocadas por linha, vindas do servidor; zeram quando o item é trocado. */
  private readonly alocadosDaLinha = new WeakMap<FormGroup, number>();
  /** Item do contrato já confirmado em cada linha, para desfazer uma troca recusada. */
  private readonly itemConfirmado = new WeakMap<FormGroup, string>();
  private desfazendo = false;

  /** Muda a cada alteração do formulário, para os `computed` relerem os controles. */
  private readonly versao = signal(0);

  protected readonly voltarPara = computed(() =>
    this.osId ? ['/ordens-servico', this.osId] : ['/ordens-servico'],
  );

  /**
   * Texto do link de volta, acima do título: "Ordens de serviço" na criação e "OS 2/2026" na
   * edição. Enquanto a OS não chega (ou se ela não carregar), o link já leva ao detalhe.
   */
  protected readonly textoVoltar = computed(() => {
    if (!this.osId) return 'Ordens de serviço';
    const os = this.original();
    return os ? `OS ${os.numero}` : 'Voltar à OS';
  });

  protected readonly contratoEscolhido = computed(() => {
    this.versao();
    return this.contratos().find((c) => c.id === this.form.controls.contratoId.value) ?? null;
  });

  protected readonly estadoEdicao = computed(() => {
    const os = this.original();
    if (!os) return null;
    return os.situacao === 'concluida' || os.situacao === 'cancelada'
      ? ROTULOS_SITUACAO[os.situacao].toLowerCase()
      : null;
  });

  /**
   * DN-07: por que o servidor recusa trocar contrato, projeto ou ESP. As horas vêm antes: com
   * elas, remover as alocações não destrava.
   */
  protected readonly trava = computed(() => {
    const os = this.original();
    if (os && microHoras(os.horasConsumidas) > 0n) return 'horas';
    return os?.itens.some((i) => i.alocados.length > 0) ? 'pessoas' : null;
  });

  protected readonly vigenciaContrato = computed(() => {
    const c = this.contratoEscolhido();
    if (!c) return null;
    return {
      inicio: c.vigenciaInicio.slice(0, 10),
      fim: c.vigenciaFim.slice(0, 10),
      texto: `Vigência do contrato: ${formatarData(c.vigenciaInicio.slice(0, 10))} a ${formatarData(c.vigenciaFim.slice(0, 10))}.`,
    };
  });

  protected readonly itensDoContrato = computed(() => this.contratoEscolhido()?.itens ?? []);

  protected readonly projetoEscolhido = computed(() => {
    this.versao();
    return this.projetos().find((p) => p.id === this.form.controls.projetoId.value) ?? null;
  });

  protected readonly esps = computed(() => this.projetoEscolhido()?.esps ?? []);

  private readonly espEscolhida = computed(() => {
    this.versao();
    return this.esps().find((e) => e.id === this.form.controls.espId.value) ?? null;
  });

  protected readonly linhas = computed<LinhaItem[]>(() => {
    this.versao();
    const contrato = this.contratoEscolhido();
    const original = this.original();
    return this.itens.controls.map((grupo) => {
      const item = contrato?.itens.find((i) => i.id === grupo.controls['itemContratoId'].value);
      const leitura = lerHoras(grupo.controls['horas'].value);
      const pedidas = 'normalizado' in leitura ? microHoras(leitura.normalizado) : 0n;
      let disponivel = '—';
      let pedido: PedidoItem | null = null;
      let valor = '—';
      if (item) {
        let micro = microHoras(item.horasDisponiveis);
        if (original && contrato?.id === original.contrato.id) {
          // As horas que esta OS já tinha neste item voltam a ser dela na edição.
          for (const o of original.itens) {
            if (o.itemContratoId === item.id) micro += microHoras(o.horas);
          }
        }
        disponivel = formatarHoras(microParaTexto(micro));
        pedido = pedidoDoItem(pedidas, micro);
        if ('normalizado' in leitura) {
          valor = formatarReais(
            centavosParaTexto(valorDoItem(pedidas, centavos(item.valorUnitario))),
          );
        }
      }
      const alocados = this.alocadosDaLinha.get(grupo) ?? 0;
      const textoAlocados =
        alocados === 0
          ? null
          : alocados === 1
            ? '1 pessoa alocada'
            : `${alocados} pessoas alocadas`;
      return { grupo, alocados, textoAlocados, disponivel, pedido, valor };
    });
  });

  /**
   * Linha de total da OS: horas das linhas com horas válidas e valor das linhas que também têm
   * item escolhido. Número e unidade vão separados para a unidade sair menor ao lado do número.
   */
  protected readonly totais = computed(() => {
    this.versao();
    const contrato = this.contratoEscolhido();
    let horas = 0n;
    let valor = 0n;
    for (const grupo of this.itens.controls) {
      const item = contrato?.itens.find((i) => i.id === grupo.controls['itemContratoId'].value);
      const leitura = lerHoras(grupo.controls['horas'].value);
      if (!('normalizado' in leitura)) continue;
      const micro = microHoras(leitura.normalizado);
      horas += micro;
      if (item) valor += valorDoItem(micro, centavos(item.valorUnitario));
    }
    // formatarHoras dá "127,25 h" e formatarReais dá "R$ 12.580,00" (o total nunca é negativo).
    return {
      horas: formatarHoras(microParaTexto(horas)).slice(0, -2),
      valor: formatarReais(centavosParaTexto(valor)).slice(3),
    };
  });

  protected readonly saldoEsp = computed(() => {
    const esp = this.espEscolhida();
    return esp ? formatarReais(esp.saldoDisponivel) : '—';
  });

  protected readonly avisoReservado = computed(() => {
    const original = this.original();
    const esp = this.espEscolhida();
    if (!original || !esp || esp.id !== original.esp.id) return null;
    return `O valor atual desta OS (${formatarReais(original.valorTotal)}) já está reservado nesta ESP.`;
  });

  constructor() {
    this.form.valueChanges.subscribe(() => this.versao.update((v) => v + 1));
    this.form.controls.contratoId.valueChanges.subscribe(() => {
      this.itens.clear();
      this.itens.push(this.novoItem());
    });
    this.form.controls.projetoId.valueChanges.subscribe(() => {
      this.form.controls.espId.setValue('');
    });
    this.carregar();
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.erroCarga.set(null);
    const detalhe$: Observable<DetalheOs | null> = this.osId
      ? this.api.detalhar(this.osId)
      : of(null);
    forkJoin({
      contratos: this.api.contratos(),
      projetos: this.api.projetos(),
      unidades: this.api.unidades(),
      detalhe: detalhe$,
    }).subscribe({
      next: ({ contratos, projetos, unidades, detalhe }) => {
        this.contratos.set(contratos);
        this.projetos.set(projetos);
        this.unidades.set(unidades);
        this.original.set(detalhe);
        if (detalhe) this.preencher(detalhe);
        else if (this.itens.length === 0) this.itens.push(this.novoItem());
        this.versao.update((v) => v + 1);
        this.carregando.set(false);
      },
      error: (e: unknown) => {
        this.erroCarga.set(mensagemDeErro(e));
        this.carregando.set(false);
      },
    });
  }

  private preencher(os: DetalheOs): void {
    // Sem emitir eventos: os ouvintes de contrato e projeto limpam itens e ESP.
    this.form.patchValue(
      {
        numero: os.numero,
        processoSei: os.processoSei,
        contratoId: os.contrato.id,
        projetoId: os.projeto.id,
        espId: os.esp.id,
        unidadeId: os.unidade.id,
        vigenciaInicio: os.vigenciaInicio.slice(0, 10),
        vigenciaFim: os.vigenciaFim.slice(0, 10),
      },
      { emitEvent: false },
    );
    if (this.trava()) {
      for (const c of [
        this.form.controls.contratoId,
        this.form.controls.projetoId,
        this.form.controls.espId,
      ]) {
        c.disable({ emitEvent: false });
      }
    }
    this.itens.clear({ emitEvent: false });
    for (const item of os.itens) {
      this.itens.push(
        this.novoItem(item.itemContratoId, horasParaCampo(item.horas), item.alocados.length),
        {
          emitEvent: false,
        },
      );
    }
  }

  private novoItem(itemContratoId = '', horas = '', alocados = 0): FormGroup {
    const grupo = new FormGroup({
      itemContratoId: new FormControl(itemContratoId, {
        nonNullable: true,
        validators: [Validators.required],
      }),
      horas: new FormControl(horas, { nonNullable: true, validators: [horasValidas] }),
    });
    this.alocadosDaLinha.set(grupo, alocados);
    this.itemConfirmado.set(grupo, itemContratoId);
    grupo.controls['itemContratoId'].valueChanges.subscribe((novo: string) =>
      this.aoTrocarItem(grupo, novo),
    );
    return grupo;
  }

  private perfilDoItem(grupo: FormGroup, itemContratoId: string): string {
    return (
      this.contratoEscolhido()?.itens.find((i) => i.id === itemContratoId)?.perfil ??
      this.original()?.itens.find((i) => i.itemContratoId === itemContratoId)?.perfil ??
      'selecionado'
    );
  }

  private aoTrocarItem(grupo: FormGroup, novo: string): void {
    if (this.desfazendo) return;
    const anterior = this.itemConfirmado.get(grupo) ?? '';
    const pessoas = this.alocadosDaLinha.get(grupo) ?? 0;
    if (pessoas > 0 && novo !== anterior) {
      this.desfazerPendenciaDeOutraLinha(grupo);
      this.pendencia.set({
        grupo,
        acao: 'trocar',
        indice: this.itens.controls.indexOf(grupo),
        perfil: this.perfilDoItem(grupo, anterior),
        anterior,
        pessoas,
      });
      this.focarDepois('.confirmacao');
      return;
    }
    this.itemConfirmado.set(grupo, novo);
  }

  protected adicionarItem(): void {
    this.itens.push(this.novoItem());
  }

  protected removerItem(indice: number): void {
    const grupo = this.itens.at(indice);
    const pessoas = this.alocadosDaLinha.get(grupo) ?? 0;
    if (pessoas > 0) {
      this.desfazerPendenciaDeOutraLinha(grupo);
      const atual = grupo.controls['itemContratoId'].value as string;
      this.pendencia.set({
        grupo,
        acao: 'remover',
        indice,
        perfil: this.perfilDoItem(grupo, atual),
        anterior: atual,
        pessoas,
      });
      this.focarDepois('.confirmacao');
      return;
    }
    this.itens.removeAt(indice);
  }

  /** Abrir uma confirmação em outra linha desfaz a anterior, como se tivesse clicado Voltar. */
  private desfazerPendenciaDeOutraLinha(grupo: FormGroup): void {
    const p = this.pendencia();
    if (!p || p.grupo === grupo) return;
    this.pendencia.set(null);
    if (p.acao === 'trocar') {
      this.desfazendo = true;
      p.grupo.controls['itemContratoId'].setValue(p.anterior);
      this.desfazendo = false;
    }
  }

  protected textoPendencia(p: PendenciaItem): string {
    const sujeito =
      p.pessoas === 1
        ? 'A 1 pessoa alocada nele sai'
        : `As ${p.pessoas} pessoas alocadas nele saem`;
    return `${p.acao === 'remover' ? 'Remover' : 'Trocar'} o item ${p.perfil}? ${sujeito} da OS ao salvar.`;
  }

  protected confirmarPendencia(): void {
    const p = this.pendencia();
    if (!p) return;
    this.pendencia.set(null);
    if (p.acao === 'remover') {
      const i = this.itens.controls.indexOf(p.grupo);
      if (i >= 0) this.itens.removeAt(i);
      this.focarDepois('#adicionar-item');
    } else {
      this.alocadosDaLinha.set(p.grupo, 0);
      this.itemConfirmado.set(p.grupo, p.grupo.controls['itemContratoId'].value as string);
      this.versao.update((v) => v + 1);
      this.focarDepois(`#item-${p.indice}-itemContratoId`);
    }
  }

  protected voltarDaPendencia(): void {
    const p = this.pendencia();
    if (!p) return;
    this.pendencia.set(null);
    if (p.acao === 'trocar') {
      // Desfaz a troca do select sem reabrir a pergunta.
      this.desfazendo = true;
      p.grupo.controls['itemContratoId'].setValue(p.anterior);
      this.desfazendo = false;
      this.versao.update((v) => v + 1);
      this.focarDepois(`#item-${p.indice}-itemContratoId`);
    } else {
      this.focarDepois(`#remover-item-${p.indice}`);
    }
  }

  /** O item já foi escolhido em outra linha: a opção fica desabilitada. */
  protected escolhidoEmOutra(grupo: FormGroup, itemContratoId: string): boolean {
    return this.itens.controls.some(
      (g) => g !== grupo && g.controls['itemContratoId'].value === itemContratoId,
    );
  }

  protected contratoDesabilitado(c: Contrato): boolean {
    return !c.fornecedor.ativo && c.id !== this.original()?.contrato.id;
  }

  private focarDepois(seletor: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus(), {
      injector: this.injector,
    });
  }

  // ---- erros de campo ----

  private visivel(c: AbstractControl): boolean {
    return c.invalid && (c.touched || this.tentou());
  }

  private mensagem(c: AbstractControl, nome: string): string | null {
    if (!this.visivel(c)) return null;
    if (c.hasError('required')) return MSGS_OBRIGATORIO[nome] ?? MSG_OBRIGATORIO;
    if (c.hasError('pattern')) return MENSAGENS_PADRAO[nome] ?? MSG_OBRIGATORIO;
    if (c.hasError('horas')) return MSG_HORAS;
    if (c.hasError('casas')) return MSG_CASAS;
    return null;
  }

  protected invalido(nome: keyof typeof this.form.controls): boolean {
    return this.visivel(this.form.controls[nome]);
  }

  protected erroDe(nome: keyof typeof this.form.controls): string | null {
    return this.mensagem(this.form.controls[nome], nome);
  }

  protected descricao(nome: keyof typeof this.form.controls, comAjuda = false): string | null {
    const ids = [];
    if (comAjuda) ids.push(`ajuda-${nome}`);
    if (this.trava() && (nome === 'contratoId' || nome === 'projetoId' || nome === 'espId')) {
      ids.push('ajuda-trava');
    }
    if (nome === 'vigenciaInicio' || nome === 'vigenciaFim') {
      if (this.vigenciaContrato()) ids.push('ajuda-vigencia');
    }
    if (this.invalido(nome)) ids.push(`erro-${nome}`);
    return ids.length ? ids.join(' ') : null;
  }

  protected descricaoItem(linha: LinhaItem, i: number): string | null {
    const ids = [];
    if (linha.textoAlocados) ids.push(`alocados-item-${i}`);
    if (this.invalidoItem(linha.grupo, 'itemContratoId')) ids.push(`erro-item-${i}-itemContratoId`);
    return ids.length ? ids.join(' ') : null;
  }

  protected invalidoItem(grupo: FormGroup, nome: string): boolean {
    return this.visivel(grupo.controls[nome]);
  }

  protected erroDoItem(grupo: FormGroup, nome: string): string | null {
    return this.mensagem(grupo.controls[nome], nome);
  }

  // ---- salvar ----

  protected salvar(): void {
    if (this.salvando()) return;
    this.erroServidor.set(null);
    this.tentou.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.cdr.detectChanges();
      this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    const v = this.form.getRawValue();
    const entrada: EntradaOs = {
      numero: v.numero.trim(),
      processoSei: v.processoSei.trim(),
      contratoId: v.contratoId,
      projetoId: v.projetoId,
      espId: v.espId,
      unidadeId: v.unidadeId,
      vigenciaInicio: v.vigenciaInicio,
      vigenciaFim: v.vigenciaFim,
      itens: this.itens.controls.map((g) => ({
        itemContratoId: g.controls['itemContratoId'].value as string,
        horas: Number((lerHoras(g.controls['horas'].value) as { normalizado: string }).normalizado),
      })),
    };
    this.salvando.set(true);
    const chamada = this.osId ? this.api.editar(this.osId, entrada) : this.api.criar(entrada);
    chamada.subscribe({
      next: ({ id }) => {
        void this.router.navigate(['/ordens-servico', id]);
      },
      error: (e: unknown) => {
        this.erroServidor.set(mensagemDeErro(e));
        this.salvando.set(false);
      },
    });
  }
}
