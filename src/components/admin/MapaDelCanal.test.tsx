import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MapaDelCanal } from './MapaDelCanal';
import { SolapasPanel } from '@/components/ui/solapas-panel';
import { ListasCortas, useListaCorta } from '@/components/ui/lista-corta';

afterEach(cleanup);

describe('work screens without long scrolling', () => {
  it('the map says what is missing and each part opens its settings', () => {
    const onIr = vi.fn();
    render(<MapaDelCanal canalActivo={false} canalDetalle="Sin número." entradasActivas ramas={[{ id: 'reclamos', label: 'Reclamos', activo: true }, { id: 'catalogo', label: 'Catálogo', activo: false }]} onIr={onIr} />);
    expect(screen.getByText('WhatsApp, Catálogo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /WhatsApp\s*: Falta configurar/ }));
    fireEvent.click(screen.getByRole('button', { name: /Reclamos\s*: Activo/ }));
    expect(onIr.mock.calls.flat()).toEqual(['conexion', 'seguimiento']);
  });
  it('tabs move with the arrows and only the chosen one is in the Tab order', () => {
    const Prueba = () => { const [v, setV] = useState('a'); return <SolapasPanel nombre="Partes" panelId="p" activa={v} onCambiar={setV} solapas={[{ id: 'a', label: 'Uno' }, { id: 'b', label: 'Dos' }]} />; };
    render(<Prueba />);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Uno' }), { key: 'ArrowRight' });
    const dos = screen.getByRole('tab', { name: 'Dos' });
    expect([dos.getAttribute('aria-selected'), dos.tabIndex, screen.getByRole('tab', { name: 'Uno' }).tabIndex]).toEqual(['true', 0, -1]);
    expect(document.activeElement).toBe(dos);
  });
  it('a long list shows the first items and a button for the rest, only where asked', () => {
    const Lista = () => { const [v, boton] = useListaCorta([1, 2, 3, 4], 2, 'pruebas'); return <><ul>{v.map((n) => <li key={n}>{n}</li>)}</ul>{boton}</>; };
    render(<ListasCortas value><Lista /></ListasCortas>);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Ver 2 pruebas más' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    cleanup(); render(<Lista />);
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
  });
});
