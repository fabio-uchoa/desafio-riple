import { Routes } from '@angular/router';
import { SituacaoServicos } from './situacao/situacao-servicos';
import { ListaOs } from './ordens-servico/lista/lista-os';
import { FormularioOs } from './ordens-servico/formulario/formulario-os';
import { DetalheDaOs } from './ordens-servico/detalhe/detalhe-os';
import { Lancamentos } from './apontamentos/lancamentos/lancamentos';
import { Aprovacao } from './apontamentos/aprovacao/aprovacao';
import { exigePapel } from './perfis/exige-papel.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: SituacaoServicos },
  { path: 'ordens-servico', component: ListaOs },
  { path: 'ordens-servico/nova', component: FormularioOs },
  { path: 'ordens-servico/:id/editar', component: FormularioOs },
  { path: 'ordens-servico/:id', component: DetalheDaOs },
  { path: 'apontamentos', component: Lancamentos, canActivate: [exigePapel('alocada')] },
  { path: 'aprovacao', component: Aprovacao, canActivate: [exigePapel('gestor')] },
];
