import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Sessao, telaInicial } from './sessao';

const ROTULOS: Record<string, string> = {
  '/ordens-servico': 'Ver ordens de serviço',
  '/apontamentos': 'Ir para Apontamentos',
  '/fornecedor': 'Ver os períodos',
};

/** Aviso para a conta que ainda não tem perfil ou para a página que o perfil não abre. */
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
      <div class="cabecalho-pagina"><h1>Sua conta ainda não tem telas</h1></div>
      <div class="vazio">
        <p class="vazio__frase">Você entrou, mas nenhum perfil foi dado a esta conta.</p>
        <p class="vazio__ensina">Peça ao administrador um perfil para a conta.</p>
      </div>
    }
  `,
})
export class SemAcesso {
  private readonly sessao = inject(Sessao);
  protected readonly perfis = this.sessao.rotuloPerfis;
  /** A tela inicial do perfil; `null` para a conta que ainda não tem perfil. */
  protected readonly inicio = computed(() => {
    const conta = this.sessao.usuario();
    const rota = conta ? telaInicial(conta) : '/sem-acesso';
    if (rota === '/sem-acesso') return null;
    return { rota, rotulo: ROTULOS[rota] };
  });
}
