import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { BarChart3, Users } from 'lucide-react';
import { BuscadorPanel, buscarDestinos, type DestinoPanel } from './BuscadorPanel';

vi.mock('react-router-dom', async () => await vi.importActual('react-router-dom'));

const tema = vi.fn();
const destinos: DestinoPanel[] = [
  { id: 'empleados', label: 'Empleados', icon: Users, to: '/empleados', palabras: 'equipo contraseña' },
  { id: 'estadisticas', label: 'Estadísticas', icon: BarChart3, to: '/estadisticas', palabras: 'reportes equipo' },
  { id: 'tema', label: 'Pasar a modo oscuro', icon: BarChart3, accion: tema },
];
const Ruta = () => <output data-testid="ruta">{useLocation().pathname}</output>;
const abrir = () => { render(<MemoryRouter><BuscadorPanel destinos={destinos} /><Ruta /></MemoryRouter>); fireEvent.keyDown(window, { key: 'k', ctrlKey: true }); return screen.getByRole('combobox'); };
beforeEach(() => { localStorage.clear(); tema.mockClear(); });
afterEach(cleanup);

describe('BuscadorPanel', () => {
  it('finds without accents and by the other words people use, the name first', () => {
    expect(buscarDestinos(destinos, 'estadis').map((d) => d.id)).toEqual(['estadisticas']);
    expect(buscarDestinos(destinos, 'contrasena').map((d) => d.id)).toEqual(['empleados']);
    expect(buscarDestinos(destinos, 'zzz')).toEqual([]);
  });
  it('opens with Ctrl+K and goes with arrows and Enter', () => {
    const campo = abrir();
    fireEvent.change(campo, { target: { value: 'equipo' } });
    fireEvent.keyDown(campo, { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(campo, { key: 'Enter' });
    expect(screen.getByTestId('ruta').textContent).toBe('/estadisticas');
    expect(screen.queryByRole('combobox')).toBeNull();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getAllByRole('option')[0].textContent).toContain('Estadísticas');
  });
  it('runs an action, and says so when nothing matches', () => {
    const campo = abrir();
    fireEvent.change(campo, { target: { value: 'zzz' } });
    expect(screen.getByText(/No encontramos «zzz»/)).toBeTruthy();
    fireEvent.change(campo, { target: { value: 'oscuro' } });
    fireEvent.click(screen.getByRole('option'));
    expect(tema).toHaveBeenCalledTimes(1);
  });

  it('offers first what can be done on this screen, and does it after closing', async () => {
    const responder = vi.fn();
    render(<MemoryRouter><button data-atajo="r" aria-label="Responder" onClick={responder} /><BuscadorPanel destinos={destinos} /></MemoryRouter>);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByText('En esta pantalla')).toBeTruthy();
    expect(screen.getAllByRole('option')[0].textContent).toContain('Responder');
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
    await vi.waitFor(() => expect(responder).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem('chatboc.panel.recientes.v1')).toBeNull();
  });
  it('brings the cases themselves and never remembers them on the device', async () => {
    const buscarRegistros = vi.fn(async (q: string) => [{ id: 'caso-1', label: `Portón ${q}`, icon: Users, to: '/casos/1', grupo: 'registro' as const }]);
    render(<MemoryRouter><BuscadorPanel destinos={destinos} buscarRegistros={buscarRegistros} /><Ruta /></MemoryRouter>);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const campo = screen.getByRole('combobox');
    fireEvent.change(campo, { target: { value: 'p' } });
    fireEvent.change(campo, { target: { value: 'porton' } });
    fireEvent.click(await screen.findByText('Portón porton'));
    expect(buscarRegistros.mock.calls).toEqual([['porton']]);
    expect(screen.getByTestId('ruta').textContent).toBe('/casos/1');
    expect(localStorage.getItem('chatboc.panel.recientes.v1')).toBeNull();
  });
});
