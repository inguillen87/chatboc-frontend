import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AtajosDeTeclado, leerAccionesEnPantalla } from './AtajosDeTeclado';

const siguiente = vi.fn(); const tomar = vi.fn(); const estado = vi.fn();
const Pantalla = () => (
  <>
    <AtajosDeTeclado />
    <button data-atajo="j" aria-label="Caso siguiente" onClick={siguiente} />
    <button data-atajo="t" data-atajo-nombre="Tomar este caso" disabled onClick={tomar}>Tomar caso</button>
    <button data-atajo="e" aria-haspopup="menu" aria-label="Cambiar estado" onKeyDown={(e) => { if (e.key === 'ArrowDown') estado(); }} />
    <div aria-hidden="true"><button data-atajo="x">Tapado</button></div>
    <textarea data-atajo="r" data-atajo-nombre="Responder" aria-label="Respuesta" />
  </>
);
const tecla = (key: string, destino: Element | Window = window, mas = {}) => fireEvent.keyDown(destino, { key, ...mas });
beforeEach(() => { localStorage.clear(); [siguiente, tomar, estado].forEach((f) => f.mockClear()); });
afterEach(cleanup);

describe('AtajosDeTeclado', () => {
  it('does what the visible button does, opens menus and moves to the field', () => {
    render(<Pantalla />);
    tecla('j'); tecla('J');
    expect(siguiente).toHaveBeenCalledTimes(2);
    tecla('e');
    expect(estado).toHaveBeenCalledTimes(1);
    tecla('r');
    expect(document.activeElement).toBe(screen.getByLabelText('Respuesta'));
  });
  it('never acts while someone writes, with other keys held, or on a button that is off or covered', () => {
    render(<Pantalla />);
    tecla('j', screen.getByLabelText('Respuesta'));
    tecla('j', window, { ctrlKey: true });
    tecla('t'); tecla('x');
    expect(siguiente).not.toHaveBeenCalled();
    expect(tomar).not.toHaveBeenCalled();
    expect(leerAccionesEnPantalla().map((a) => a.tecla)).toEqual(['j', 'e', 'r']);
  });
  it('shows the keys of this screen with «?» and can be turned off for good', () => {
    render(<Pantalla />);
    tecla('?');
    expect(screen.getByRole('dialog').textContent).toContain('Caso siguiente');
    expect(screen.getByRole('dialog').textContent).toContain('Responder');
    fireEvent.click(screen.getByRole('switch', { name: 'Atajos de una sola tecla' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    tecla('j'); tecla('?');
    expect(siguiente).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
