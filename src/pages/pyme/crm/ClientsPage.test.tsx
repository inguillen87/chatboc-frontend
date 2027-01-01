import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import ClientsPage from './ClientsPage';

const listar = vi.hoisted(() => vi.fn());
vi.mock('@/api/client', () => ({ apiClient: { adminListContacts: listar } }));
vi.mock('@/context/TenantContext', () => ({ useTenant: () => ({ currentSlug: 'ejemplo' }) }));
vi.mock('@/hooks/useUser', () => {
  const user = { id: 1 };
  return { useUser: () => ({ user, hasVerifiedSession: true }) };
});

const persona = (i: number, extra: Record<string, unknown> = {}) => ({ id: `c-${i}`, name: `Persona ${i}`, phone: `+5400000000${String(i).padStart(3, '0')}`, contact_type: 'neighbor', total_orders: 0, ltv: 0, last_seen: null, ...extra });
const abrir = () => render(<MemoryRouter><ClientsPage /></MemoryRouter>);

describe('ClientsPage', () => {
  beforeEach(() => listar.mockReset());
  afterEach(cleanup);

  it('reads the kind of person and the last activity as the server names them', async () => {
    listar.mockResolvedValue({ contacts: [persona(1, { last_seen: new Date(Date.now() - 2 * 86_400_000).toISOString() })] });
    abrir();
    expect(await screen.findByText('Vecino')).toBeInTheDocument();
    expect(screen.getByText(/hace 2 días/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Escribirle a Persona 1 por WhatsApp' })).toHaveAttribute('href', 'https://wa.me/5400000000001');
  });

  it('offers only the lists that have someone, and filters with them', async () => {
    listar.mockResolvedValue({ contacts: [persona(1), persona(2, { contact_type: 'customer', total_orders: 2, ltv: 1000 })] });
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: /Ya compraron/ }));
    expect(screen.getByText('Persona 2')).toBeInTheDocument();
    expect(screen.queryByText('Persona 1')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Interesados/ })).not.toBeInTheDocument();
  });

  it('finds by a piece of the phone and says when the list is only the most recent hundred', async () => {
    listar.mockResolvedValue({ contacts: Array.from({ length: 100 }, (_, i) => persona(i)) });
    abrir();
    expect(await screen.findByText('Ves las 100 personas con actividad más reciente.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver más (12 de 100)' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Buscar por nombre o teléfono'), { target: { value: '00 042' } });
    expect(screen.getByText('Persona 42')).toBeInTheDocument();
    expect(screen.queryByText('Persona 41')).not.toBeInTheDocument();
  });
});
