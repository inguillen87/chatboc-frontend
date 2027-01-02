import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const servicio = vi.hoisted(() => ({ updateTicketStatus: vi.fn(), assignTicketToAgent: vi.fn(), getSimilarTickets: vi.fn() }));
vi.mock('@/services/ticketService', () => ({ ...servicio, isTenantTicketV2: () => false }));
vi.mock('@/hooks/useAssignableAgents', () => ({ useAssignableAgents: () => ({ agents: [{ id: 9, nombre_usuario: 'Equipo Uno', abiertos: 3 }], loading: false }) }));
import { AccionesEnLote, ejecutarEnLote, pasosEnComun, type CasoDeLote } from './AccionesEnLote';
import { CasosParecidos } from './CasosParecidos';

const caso = (id: number, extra = {}): CasoDeLote => ({ id, tipo: 'municipio', estado: 'nuevo', nro_ticket: `M-${id}`, next_states: ['en_proceso', 'resuelto'], ...extra } as unknown as CasoDeLote);
const elegirEstado = async (nombre: string) => {
  fireEvent.keyDown(screen.getByRole('button', { name: 'Estado' }), { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: nombre }));
};
beforeEach(() => Object.values(servicio).forEach((f) => f.mockReset()));
afterEach(cleanup);

describe('AccionesEnLote', () => {
  it('never more than three at once, and one that fails does not stop the rest', async () => {
    let juntos = 0; let maximo = 0;
    const r = await ejecutarEnLote([1, 2, 3, 4, 5, 6].map((n) => caso(n)), async (c) => {
      juntos += 1; maximo = Math.max(maximo, juntos); await Promise.resolve(); juntos -= 1;
      if (c.id === 2) throw Object.assign(new Error('x'), { status: 409 });
    });
    expect(maximo).toBe(3);
    expect(r.bien.map((c) => c.id).sort()).toEqual([1, 3, 4, 5, 6]);
    expect(r.mal).toEqual([{ caso: expect.objectContaining({ id: 2 }), motivo: 'cambió mientras tanto' }]);
  });
  it('only offers the steps every case can take', () => {
    expect(pasosEnComun([caso(1), caso(2, { estado: 'en_proceso', next_states: ['resuelto'] })])).toEqual(['resuelto']);
    expect(pasosEnComun([caso(1), caso(2, { next_states: [] })])).toEqual([]);
    expect(pasosEnComun([])).toEqual([]);
  });
  it('asks first, shows the change at once and puts back the one the server refused', async () => {
    const onCambio = vi.fn(); const onListo = vi.fn();
    servicio.updateTicketStatus.mockImplementation(async (id: number) => { if (id === 2) throw Object.assign(new Error('no'), { status: 403 }); return { estado: 'en_proceso' }; });
    render(<AccionesEnLote casos={[caso(1), caso(2)]} onCambio={onCambio} onListo={onListo} />);
    await elegirEstado('Pasar a En proceso');
    expect(servicio.updateTicketStatus).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Sí, cambiar' }));
    await waitFor(() => expect(onListo).toHaveBeenCalled());
    expect(servicio.updateTicketStatus.mock.calls[0].slice(0, 3)).toEqual([1, 'municipio', 'en_proceso']);
    expect(onCambio.mock.calls.filter(([id]) => id === 2)).toEqual([[2, { estado: 'en_proceso' }], [2, { estado: 'nuevo' }]]);
    expect(screen.getByRole('status').textContent).toContain('1 caso pasó a En proceso.');
    expect(screen.getByRole('status').textContent).toContain('M-2no tenés permiso');
  });
  it('assigns all of them to one person', async () => {
    servicio.assignTicketToAgent.mockResolvedValue(undefined);
    render(<AccionesEnLote casos={[caso(1), caso(2)]} onCambio={vi.fn()} />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Asignar' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: /Equipo Uno/ }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('2 casos quedaron a cargo de Equipo Uno.'));
  });
});

describe('CasosParecidos', () => {
  const montar = (onAbrir = vi.fn()) => { render(<QueryClientProvider client={new QueryClient()}><CasosParecidos caso={caso(1, { asunto: 'Luz quemada' }) as never} tenantSlug="uno" onCambio={vi.fn()} onAbrir={onAbrir} /></QueryClientProvider>); return onAbrir; };
  it('says nothing when there is none', async () => {
    servicio.getSimilarTickets.mockResolvedValue([]); montar();
    await waitFor(() => expect(servicio.getSimilarTickets).toHaveBeenCalled());
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('chooses none in advance: the person decides which ones are the same problem', async () => {
    servicio.getSimilarTickets.mockResolvedValue([{ id: 2, tipo: 'municipio', source_model: 'MunicipioTicket', nro_ticket: 'M-2', asunto: 'Poste sin luz', estado: 'nuevo', fecha: new Date().toISOString(), distance_m: 90, reason: 'nearby', next_states: ['resuelto'] }]);
    const onAbrir = montar();
    fireEvent.click(await screen.findByRole('button', { name: '1 parecido cerca' }));
    expect(screen.queryByRole('button', { name: 'Estado' })).toBeNull();
    expect(screen.getByText(/A 90 m/)).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /Poste sin luz, M-2/ }));
    expect(screen.getByText('Los 2 casos juntos')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir M-2' }));
    expect(onAbrir).toHaveBeenCalledWith(expect.objectContaining({ id: 2 }));
  });
});
