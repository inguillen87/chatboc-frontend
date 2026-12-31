import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import ResultadosBusqueda from './resultados-busqueda';

afterEach(cleanup);

const base = { total: 13, uno: 'unidad', varios: 'unidades' };

describe('ResultadosBusqueda', () => {
  it('keeps the notice region on the page, empty, while nobody is searching', () => {
    render(<ResultadosBusqueda {...base} activa={false} cantidad={13} />);
    expect(screen.getByRole('status').textContent).toBe('');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says how many are left, in singular and in plural', () => {
    const { rerender } = render(<ResultadosBusqueda {...base} activa cantidad={3} buscado="per" />);
    expect(screen.getByRole('status').textContent).toBe('3 de 13 unidades.');
    rerender(<ResultadosBusqueda {...base} activa cantidad={1} buscado="perez" />);
    expect(screen.getByRole('status').textContent).toBe('1 de 13 unidad.');
    expect(screen.queryByText(/No hay unidades/)).toBeNull();
  });

  it('shows why the list is empty, what was typed and a way back', () => {
    const onBorrar = vi.fn();
    render(<ResultadosBusqueda {...base} activa cantidad={0} buscado="  zzz " onBorrar={onBorrar} />);
    expect(screen.getByRole('status').textContent).toBe('Sin resultados: no hay unidades que coincidan.');
    expect(screen.getByText(/No hay unidades que coincidan con/).textContent).toContain('«zzz»');
    expect(screen.getByText('Se busca sin distinguir mayúsculas ni tildes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver todo' }));
    expect(onBorrar).toHaveBeenCalledTimes(1);
  });

  it('explains an empty filter without inventing a search text', () => {
    render(<ResultadosBusqueda total={8} uno="lote" varios="lotes" activa cantidad={0} />);
    expect(screen.getByText('No hay lotes en este filtro.')).toBeTruthy();
    expect(screen.queryByText(/tildes/)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
