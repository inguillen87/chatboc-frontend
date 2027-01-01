import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { ZonaDesplazable } from './zona-desplazable';

afterEach(cleanup);

/** jsdom does not lay anything out: the sizes a browser would measure are set by hand. */
const conMedidas = (ancho: number, contenido: number) => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => ancho });
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get: () => contenido });
};

describe('ZonaDesplazable', () => {
  afterEach(() => {
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollWidth;
  });

  it('takes a keyboard stop, with a name, while its content does not fit', () => {
    conMedidas(320, 900);
    const { container } = render(<ZonaDesplazable className="overflow-x-auto"><table><tbody><tr><td>Dato</td></tr></tbody></table></ZonaDesplazable>);
    const zona = container.firstElementChild as HTMLElement;
    expect(zona.tabIndex).toBe(0);
    expect(zona.getAttribute('role')).toBe('group');
    expect(zona.getAttribute('aria-label')).toBe('Tabla: se desplaza hacia los costados');
    expect(zona.className).toContain('overflow-x-auto');
  });

  it('is a plain block while everything fits: no extra stop', () => {
    conMedidas(900, 900);
    const { container } = render(<ZonaDesplazable><table><tbody><tr><td>Dato</td></tr></tbody></table></ZonaDesplazable>);
    const zona = container.firstElementChild as HTMLElement;
    expect(zona.hasAttribute('tabindex')).toBe(false);
    expect(zona.hasAttribute('role')).toBe(false);
    expect(zona.hasAttribute('aria-label')).toBe(false);
  });

  it('adds no stop when something inside already takes focus', () => {
    conMedidas(320, 900);
    const { container } = render(<ZonaDesplazable><table><tbody><tr><td><button type="button">Ver</button></td></tr></tbody></table></ZonaDesplazable>);
    expect((container.firstElementChild as HTMLElement).hasAttribute('tabindex')).toBe(false);
  });
});
