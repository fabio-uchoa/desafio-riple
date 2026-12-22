import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { Sessao } from './acesso/sessao';
import { sessaoTerminou } from './acesso/sessao.interceptor';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptors([sessaoTerminou])),
    // A conta é lida antes da primeira tela, para as guardas já saberem se há sessão.
    provideAppInitializer(() => inject(Sessao).carregar()),
    provideRouter(routes),
  ],
};
