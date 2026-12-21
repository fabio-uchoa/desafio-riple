import { Routes } from '@angular/router';
import { SituacaoServicos } from './situacao/situacao-servicos';
import { ListaOs } from './ordens-servico/lista/lista-os';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: SituacaoServicos },
  { path: 'ordens-servico', component: ListaOs },
];
