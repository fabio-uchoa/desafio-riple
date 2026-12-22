import { afterNextRender, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { mensagemDeErro } from '../erro-api';
import { Icone } from '../icone';
import { destinoAoEntrar, Sessao } from './sessao';

@Component({
  selector: 'app-entrar',
  imports: [Icone],
  templateUrl: './entrar.html',
})
export class Entrar {
  private readonly sessao = inject(Sessao);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly email = viewChild.required<ElementRef<HTMLInputElement>>('email');
  private readonly senha = viewChild.required<ElementRef<HTMLInputElement>>('senha');

  protected readonly sessaoTerminou = this.sessao.terminou;
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly erroEmail = signal<string | null>(null);
  protected readonly erroSenha = signal<string | null>(null);

  constructor() {
    afterNextRender(() => this.email().nativeElement.focus());
  }

  /** Os valores são lidos do campo no envio: assim o que o navegador preenche sozinho também vale. */
  protected enviar(evento: Event): void {
    evento.preventDefault();
    if (this.enviando()) return;
    const email = this.email().nativeElement.value.trim();
    const senha = this.senha().nativeElement.value;
    this.erro.set(null);
    this.erroEmail.set(email ? null : 'Informe o e-mail.');
    this.erroSenha.set(senha ? null : 'Informe a senha.');
    if (!email) return this.email().nativeElement.focus();
    if (!senha) return this.senha().nativeElement.focus();

    this.enviando.set(true);
    this.sessao.entrar(email, senha).subscribe({
      next: (conta) => {
        const voltar = this.rota.snapshot.queryParamMap.get('voltar');
        void this.router.navigateByUrl(destinoAoEntrar(conta, voltar));
      },
      error: (e: unknown) => {
        this.enviando.set(false);
        this.erro.set(mensagemDeErro(e));
        this.senha().nativeElement.focus();
        this.senha().nativeElement.select();
      },
    });
  }
}
