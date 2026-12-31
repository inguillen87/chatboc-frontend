import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

import ContenidoPrincipal, { DentroDelPrincipal } from './ContenidoPrincipal';

afterEach(cleanup);

describe('ContenidoPrincipal', () => {
  it('is the main landmark of the page, and the place the skip link lands, when nobody else wrote one', () => {
    render(<ContenidoPrincipal className="mx-auto">Hola</ContenidoPrincipal>);
    const principal = screen.getByRole('main');
    expect(principal.id).toBe('main-content');
    expect(principal.getAttribute('tabindex')).toBe('-1');
    expect(principal.className).toBe('mx-auto');
  });

  it('is a plain block inside a frame that already has the main landmark: one main, one id', () => {
    const { container } = render(
      <main id="main-content">
        <DentroDelPrincipal><ContenidoPrincipal className="mx-auto">Hola</ContenidoPrincipal></DentroDelPrincipal>
      </main>,
    );
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(container.querySelectorAll('#main-content')).toHaveLength(1);
    expect(container.querySelector('div.mx-auto')?.textContent).toBe('Hola');
  });
});
