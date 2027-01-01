import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AlarmClock, BarChart3 } from 'lucide-react';
import SeccionesInicio from './SeccionesInicio';

const pantalla = (angosta: boolean) => vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: angosta && consulta.includes('767'), addEventListener: vi.fn(), removeEventListener: vi.fn() }));
const montado = vi.fn();
const Informe = ({ nombre }: { nombre: string }) => { React.useEffect(() => { montado(nombre); }, [nombre]); return <p>Informe de {nombre}</p>; };
const secciones = [
  { id: 'a', titulo: 'Vencimientos', icono: AlarmClock, tono: '', contenido: <Informe nombre="vencimientos" /> },
  { id: 'b', titulo: 'Morosidad', icono: BarChart3, tono: '', contenido: <Informe nombre="morosidad" /> },
  { id: 'c', titulo: 'Sin datos', icono: BarChart3, tono: '', contenido: null },
];

describe('SeccionesInicio', () => {
  afterEach(() => { vi.unstubAllGlobals(); montado.mockClear(); });

  it('shows one report at a time on a computer, the first one open, and fetches the rest when chosen', () => {
    pantalla(false); render(<SeccionesInicio secciones={secciones} />);
    expect(screen.getByText('Informe de vencimientos')).toBeInTheDocument(); expect(montado.mock.calls).toEqual([['vencimientos']]);
    fireEvent.click(screen.getByRole('tab', { name: 'Morosidad' }));
    expect(screen.getByText('Informe de morosidad')).toBeInTheDocument(); expect(screen.queryByText('Informe de vencimientos')).toBeNull();
  });

  it('folds them into buttons on a phone and fetches a report only when it is opened', () => {
    pantalla(true); render(<SeccionesInicio secciones={secciones} />);
    expect(montado).not.toHaveBeenCalled(); expect(screen.queryByText(/Informe de/)).toBeNull();
    const boton = screen.getByRole('button', { name: 'Morosidad' });
    fireEvent.click(boton);
    expect(boton).toHaveAttribute('aria-expanded', 'true'); expect(screen.getByText('Informe de morosidad')).toBeInTheDocument();
    expect(montado.mock.calls).toEqual([['morosidad']]);
    fireEvent.click(screen.getByRole('button', { name: 'Vencimientos' }));
    expect(screen.queryByText('Informe de morosidad')).toBeNull(); expect(boton).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Sin datos' }));
    expect(screen.getByText('Todavía no hay datos para mostrar acá.')).toHaveClass('only:block');
  });
});
