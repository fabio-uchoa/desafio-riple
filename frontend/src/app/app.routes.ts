import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { Entrar } from './acesso/entrar';
import { exigePermissao, exigeSessao, soVisitante } from './acesso/guardas';
import { SemAcesso } from './acesso/sem-acesso';
import { Sessao, telaInicial } from './acesso/sessao';
import { SituacaoServicos } from './situacao/situacao-servicos';
import { ListaOs } from './ordens-servico/lista/lista-os';
import { FormularioOs } from './ordens-servico/formulario/formulario-os';
import { DetalheDaOs } from './ordens-servico/detalhe/detalhe-os';
import { Lancamentos } from './apontamentos/lancamentos/lancamentos';
import { Aprovacao } from './apontamentos/aprovacao/aprovacao';

const consultaOs = [exigePermissao('os:consultar_todas')];
const gerenciaOs = [exigePermissao('os:gerenciar')];
const fechaPeriodo = [exigePermissao('periodo:fechar')];

export const routes: Routes = [
  { path: 'entrar', component: Entrar, canActivate: [soVisitante] },
  { path: 'sem-acesso', component: SemAcesso, canActivate: [exigeSessao] },
  { path: '', pathMatch: 'full', component: SituacaoServicos, canActivate: [exigeSessao] },
  { path: 'ordens-servico', component: ListaOs, canActivate: consultaOs },
  { path: 'ordens-servico/nova', component: FormularioOs, canActivate: gerenciaOs },
  { path: 'ordens-servico/:id/editar', component: FormularioOs, canActivate: gerenciaOs },
  { path: 'ordens-servico/:id', component: DetalheDaOs, canActivate: consultaOs },
  {
    path: 'apontamentos',
    component: Lancamentos,
    canActivate: [exigePermissao('apontamento:lancar')],
  },
  {
    path: 'aprovacao',
    component: Aprovacao,
    canActivate: [exigePermissao('apontamento:aprovar')],
  },
  {
    path: 'faturamento',
    loadComponent: () => import('./fechamento/fechamento').then((m) => m.Fechamento),
    canActivate: fechaPeriodo,
  },
  {
    path: 'faturamento/:periodoId/os/:osId',
    loadComponent: () => import('./documentos/documentos-da-os').then((m) => m.DocumentosDaOs),
    canActivate: fechaPeriodo,
  },
  // O nome antigo da tela: quem guardou o endereço continua chegando nela.
  { path: 'fechamento', redirectTo: 'faturamento' },
  {
    path: 'periodos',
    loadComponent: () => import('./fechamento/periodos').then((m) => m.Periodos),
    canActivate: [exigePermissao('periodo:administrar')],
  },
  {
    path: 'fornecedor',
    loadComponent: () => import('./fechamento/fornecedor').then((m) => m.PeriodosDoFornecedor),
    canActivate: [exigePermissao('periodo:consultar_fornecedor')],
  },
  // Endereço que não existe: a tela inicial do perfil, ou a entrada.
  {
    path: '**',
    redirectTo: () => {
      const conta = inject(Sessao).usuario();
      return conta ? telaInicial(conta) : '/entrar';
    },
  },
];
