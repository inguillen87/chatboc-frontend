import React from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import Accessibility from './Accessibility';

afterEach(cleanup);

describe('Accessibility statement', () => {
  it('says what works, what is missing and how to report a barrier, in a clean heading order', () => {
    render(<Accessibility />);
    expect(screen.getByRole('heading', { level: 1, name: 'Accesibilidad' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Qué podés usar hoy', 'Qué nos falta', 'Cómo lo revisamos', '¿Algo te frena?']);
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(4);
    // Honest about the gaps: sign language is named as missing, not hidden.
    expect(screen.getByText(/Todavía no ofrecemos interpretación en Lengua de Señas Argentina/)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Si no oís o escuchás poco' })).getByText(/Nada depende del sonido/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Escribinos por WhatsApp' })).toHaveAttribute('href', expect.stringContaining('wa.me/'));
    expect(screen.getByRole('link', { name: 'info@chatboc.ar' })).toHaveAttribute('href', expect.stringContaining('mailto:info@chatboc.ar'));
    // The layout owns the only main landmark of the page.
    expect(document.querySelector('main')).toBeNull();
    // It never claims full conformance.
    expect(document.body.textContent).not.toMatch(/cumple|cumplimos|100\s?%|certificad/i);
  });
});
