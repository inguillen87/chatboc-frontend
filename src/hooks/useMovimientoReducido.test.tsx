import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { movimientoReducidoAhora, sitioPideMenosMovimiento } from './movimientoDelSitio';
import { useMovimientoReducido } from './useMovimientoReducido';

const Sonda = () => <span data-testid="quieto">{String(useMovimientoReducido())}</span>;
const raiz = document.documentElement;

afterEach(() => { cleanup(); raiz.classList.remove('a11y-reduced-motion', 'a11y-still'); });

describe('menos movimiento, pedido en el sitio', () => {
  it('is off while nobody asked for it', () => {
    render(<Sonda />);
    expect(screen.getByTestId('quieto').textContent).toBe('false');
    expect(sitioPideMenosMovimiento()).toBe(false);
  });

  it.each(['a11y-reduced-motion', 'a11y-still'])('follows the %s switch as soon as it changes, without reloading', async (clase) => {
    render(<Sonda />);
    await act(async () => { raiz.classList.add(clase); await Promise.resolve(); });
    expect(screen.getByTestId('quieto').textContent).toBe('true');
    expect(movimientoReducidoAhora()).toBe(true);
    await act(async () => { raiz.classList.remove(clase); await Promise.resolve(); });
    expect(screen.getByTestId('quieto').textContent).toBe('false');
  });

  it('ignores other accessibility switches', async () => {
    render(<Sonda />);
    await act(async () => { raiz.classList.add('a11y-high-contrast', 'a11y-large-controls'); await Promise.resolve(); });
    expect(screen.getByTestId('quieto').textContent).toBe('false');
    raiz.classList.remove('a11y-high-contrast', 'a11y-large-controls');
  });

  it('starts already quiet when the switch was on before the page mounted', () => {
    raiz.classList.add('a11y-still');
    render(<Sonda />);
    expect(screen.getByTestId('quieto').textContent).toBe('true');
  });
});
