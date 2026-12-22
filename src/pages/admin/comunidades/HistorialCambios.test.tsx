import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const panel = vi.hoisted(() => vi.fn());
vi.mock('./comunidadesApi', () => ({ panel, mensaje: (error: unknown) => String(error) }));

import HistorialCambios from './HistorialCambios';

const datos = {
  comunidades: [{ id: 7, nombre: 'Edificio Mirador' }],
  cambios: [
    { id: 2, accion: 'Registró un pago', dinero: true, quien: 'Romina', comunidad: 'Edificio Mirador', cuando: '2026-12-22T15:00:00-03:00' },
    { id: 1, accion: 'Publicó un aviso', dinero: false, quien: 'Romina', comunidad: 'Edificio Mirador', cuando: '2026-12-22T10:00:00-03:00' },
  ],
};

describe('HistorialCambios', () => {
  beforeEach(() => { panel.mockReset(); panel.mockImplementation(() => Promise.resolve(datos)); });

  it('shows who did what and filters money movements and community', async () => {
    render(<HistorialCambios />);
    expect(await screen.findByText('Registró un pago')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('2 cambios');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Solo movimientos de dinero' }));
    expect(screen.queryByText('Publicó un aviso')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('1 cambio');
    fireEvent.change(screen.getByRole('combobox', { name: 'Comunidad' }), { target: { value: '7' } });
    await waitFor(() => expect(panel).toHaveBeenLastCalledWith('/api/v1/comunidades/historial?comunidad_id=7'));
  });
});
