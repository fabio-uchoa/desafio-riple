import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Icone } from './icone';

@Component({
  imports: [Icone],
  template: `<p class="aviso"><svg appIcone="alerta" class="extra"></svg>Restam 4,00 h</p>`,
})
class ComIcone {}

describe('Icone', () => {
  it('desenha o SVG inline, decorativo, com a classe global de ícone', () => {
    const fixture = TestBed.createComponent(ComIcone);
    fixture.detectChanges();
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg')!;

    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('focusable')).toBe('false');
    expect(svg.classList).toContain('icone');
    expect(svg.classList).toContain('extra');

    const tracos = [...svg.querySelectorAll('path')];
    expect(tracos.length).toBe(2);
    expect(tracos.every((p) => p.namespaceURI === 'http://www.w3.org/2000/svg')).toBe(true);
  });
});
