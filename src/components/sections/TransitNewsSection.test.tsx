import React from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import TransitNewsSection from './TransitNewsSection';

afterEach(cleanup);

describe('TransitNewsSection', () => {
  it('announces the bus answers, labels the example as invented and leads to the demo', () => {
    render(<TransitNewsSection />);
    expect(screen.getByRole('heading', { level: 2, name: /¿Cuándo pasa el colectivo\?/ })).toBeInTheDocument();
    const charla = within(screen.getByRole('group', { name: 'Conversación de ejemplo' }));
    expect(charla.getByText(/Línea 110 a Centro: llega en 3 minutos\./)).toBeInTheDocument();
    expect(charla.getByText(/La parada más cercana es la 1234/)).toBeInTheDocument();
    expect(screen.getByText('Ejemplo con paradas y horarios inventados.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Probarlo en la demo' })).toHaveAttribute('href', '/municipios/probar');
    // No city is named as already working.
    expect(document.body.textContent).not.toMatch(/Mendoza|Buenos Aires|ya funciona en/i);
  });
});
