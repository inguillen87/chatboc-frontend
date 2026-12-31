import React from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import MunicipalToolsSection from './MunicipalToolsSection';

afterEach(cleanup);

describe('MunicipalToolsSection', () => {
  it('announces the four tools, labels the example as invented and leads to the demo', () => {
    render(<MunicipalToolsSection />);
    expect(screen.getByRole('heading', { level: 2, name: /Cuatro cosas que el vecino resuelve solo/ })).toBeInTheDocument();
    for (const titulo of ['Teléfonos de ayuda', 'Qué pasa en mi cuadra', 'Turnos para trámites', '¿Cuándo pasa el colectivo?']) expect(screen.getByText(titulo)).toBeInTheDocument();
    const charla = within(screen.getByRole('group', { name: 'Conversación de ejemplo' }));
    expect(charla.getByText(/000 0001: Emergencias médicas/)).toBeInTheDocument();
    expect(charla.getByText(/Zona Centro\.\s+Recolección de residuos/)).toBeInTheDocument();
    expect(charla.getByText(/Podés sacar turno para: Licencia de conducir\./)).toBeInTheDocument();
    expect(screen.getByText('Ejemplo con teléfonos, zonas y trámites inventados.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Probarlo en la demo' })).toHaveAttribute('href', '/municipios/probar');
    // The bus answer says what it depends on, no city is named as already working, and no real emergency number is shown.
    expect(screen.getByText(/Necesita los datos de transporte que publica o habilita cada ciudad\./)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Mendoza|Buenos Aires|ya funciona en/i);
    expect(charla.getByText(/Teléfonos de ayuda\./).textContent).not.toMatch(/\b(911|107|144|100|102|103|0800)\b/);
  });
});
