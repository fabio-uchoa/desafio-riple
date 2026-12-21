import { Routes } from '@angular/router';
import { SituacaoServicos } from './situacao/situacao-servicos';
import { ListaOs } from './ordens-servico/lista/lista-os';
import { FormularioOs } from './ordens-servico/formulario/formulario-os';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: SituacaoServicos },
  { path: 'ordens-servico', component: ListaOs },
  { path: 'ordens-servico/nova', component: FormularioOs },
  { path: 'ordens-servico/:id/editar', component: FormularioOs },
];
