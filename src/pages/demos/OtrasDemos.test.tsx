import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import OtrasDemos from './OtrasDemos';

describe('OtrasDemos', () => {
  it('offers the other three demos and never the one being seen', () => {
    render(<OtrasDemos actual="/comercios/probar" />);
    const enlaces = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(enlaces).toEqual(['/municipios/probar', '/comunidades/probar', '/colegios/probar']);
    expect(screen.getByRole('navigation', { name: 'Otras demos' })).toBeInTheDocument();
  });
  it('shows nothing outside a demo', () => {
    const { container } = render(<OtrasDemos actual="/precios" />);
    expect(container).toBeEmptyDOMElement();
  });
});
