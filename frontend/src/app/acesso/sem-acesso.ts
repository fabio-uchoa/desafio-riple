import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CONSULTAR_OS, Sessao } from './sessao';

/** Aviso para o perfil que ainda não tem telas ou para a página que o perfil não abre. */
@Component({
  selector: 'app-sem-acesso',
  imports: [RouterLink],
  template: `
    @if (temTelas()) {
      <div class="cabecalho-pagina"><h1>Seu perfil não abre esta página</h1></div>
      <div class="vazio">
        <p class="vazio__frase">O perfil {{ perfis() }} não tem permissão para esta ação.</p>
        <p class="vazio__ensina">Você continua podendo consultar as suas ordens de serviço.</p>
        <a class="botao botao--principal" routerLink="/ordens-servico">Ver ordens de serviço</a>
      </div>
    } @else {
      <div class="cabecalho-pagina"><h1>Ainda não há telas para o seu perfil</h1></div>
      <div class="vazio">
        <p class="vazio__frase">Você entrou como {{ perfis() }}.</p>
        <p class="vazio__ensina">
          Por enquanto o sistema só tem as telas de ordens de serviço, que este perfil não acessa.
        </p>
      </div>
    }
  `,
})
export class SemAcesso {
  private readonly sessao = inject(Sessao);
  protected readonly perfis = this.sessao.rotuloPerfis;
  protected readonly temTelas = computed(() => this.sessao.pode(...CONSULTAR_OS));
}
