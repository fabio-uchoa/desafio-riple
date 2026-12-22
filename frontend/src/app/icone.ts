import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Ícones do app, desenhados à mão numa grade de 24 com traço de 1,8 (classe global `.icone`). */
export type NomeIcone = 'mais' | 'alerta' | 'pausa' | 'seta' | 'voltar';

/**
 * Ícone SVG inline e decorativo: o texto ao lado diz o que ele quer dizer.
 * Uso: `<svg appIcone="alerta"></svg>`. Tamanho e cor vêm do CSS (`.icone`, `currentColor`).
 */
@Component({
  selector: 'svg[appIcone]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'icone',
    viewBox: '0 0 24 24',
    'aria-hidden': 'true',
    focusable: 'false',
  },
  template: `
    @switch (appIcone()) {
      @case ('mais') {
        <svg:path d="M12 5v14M5 12h14" />
      }
      @case ('alerta') {
        <svg:path d="M12 3.5 2.5 20h19z" />
        <svg:path d="M12 10v4.5M12 17.4v.1" />
      }
      @case ('pausa') {
        <svg:path d="M9 5.5v13M15 5.5v13" />
      }
      @case ('seta') {
        <svg:path d="m9 6 6 6-6 6" />
      }
      @case ('voltar') {
        <!-- O espelho da seta, apontando para a esquerda (link .voltar). -->
        <svg:path d="m15 6-6 6 6 6" />
      }
    }
  `,
})
export class Icone {
  readonly appIcone = input.required<NomeIcone>();
}
