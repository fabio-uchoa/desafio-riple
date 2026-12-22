import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Sessao, telaInicial } from './sessao';

/** Aviso para o perfil que ainda não tem telas ou para a página que o perfil não abre. */
@Component({
  selector: 'app-sem-acesso',
  imports: [RouterLink],
  template: `
    @if (inicio(); as tela) {
      <div class="cabecalho-pagina"><h1>Seu perfil não abre esta página</h1></div>
      <div class="vazio">
        <p class="vazio__frase">O perfil {{ perfis() }} não tem permissão para esta ação.</p>
        <a class="botao botao--principal" [routerLink]="tela.rota">{{ tela.rotulo }}</a>
      </div>
    } @else {
      <div class="cabecalho-pagina"><h1>Ainda não há telas para o seu perfil</h1></div>
      <div class="vazio">
        <p class="vazio__frase">Você entrou como {{ perfis() }}.</p>
        <p class="vazio__ensina">
          Por enquanto o sistema só tem as telas de ordens de serviço, apontamentos e aprovação, que
          este perfil não acessa.
        </p>
      </div>
    }
  `,
})
export class SemAcesso {
  private readonly sessao = inject(Sessao);
  protected readonly perfis = this.sessao.rotuloPerfis;
  /** A tela inicial do perfil; `null` para o perfil que ainda não tem telas. */
  protected readonly inicio = computed(() => {
    const conta = this.sessao.usuario();
    const rota = conta ? telaInicial(conta) : '/sem-acesso';
    if (rota === '/sem-acesso') return null;
    return {
      rota,
      rotulo: rota === '/apontamentos' ? 'Ir para Apontamentos' : 'Ver ordens de serviço',
    };
  });
}
