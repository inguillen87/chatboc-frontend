import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AbandonedCartRecoveryPanel from './AbandonedCartRecoveryPanel';

const list = vi.hoisted(() => vi.fn());
vi.mock('@/api/client', () => ({ apiClient: { adminListUnfinishedCarts: list } }));
const show = () => render(<QueryClientProvider client={new QueryClient()}><AbandonedCartRecoveryPanel tenantSlug="tienda" /></QueryClientProvider>);
const cart = { id: 1, cliente_nombre: 'Ana Ejemplo', cliente_telefono: '+54 9 000 000-0001', puede_escribirle: true, canal: 'web', items: [{ nombre: 'Yerba', cantidad: 2, precio: 1500, subtotal: 3000 }], total: 3000, actualizado_en: new Date().toISOString(), minutos_inactivo: 40, mensaje_sugerido: 'Hola Ana' };

describe('unfinished carts', () => {
  beforeEach(() => list.mockReset());
  afterEach(cleanup);

  it('says there are none instead of showing invented people', async () => {
    list.mockResolvedValue({ contract_version: 'market.unfinished_carts.v1', total_abandonados: 0, monto_total: 0, carritos: [] });
    show();
    expect(await screen.findByText('No hay compras a medio hacer')).toBeInTheDocument();
    expect(screen.queryByText(/WhatsApp/)).not.toBeInTheDocument();
  });

  it('opens WhatsApp with the message and never says it was sent', async () => {
    list.mockResolvedValue({ contract_version: 'market.unfinished_carts.v1', total_abandonados: 2, monto_total: 6000, carritos: [cart, { ...cart, id: 2, cliente_nombre: null, cliente_telefono: null, puede_escribirle: false }] });
    show();
    expect(await screen.findByText('Visitante sin nombre')).toBeInTheDocument();
    expect(screen.getByText('No dejó teléfono')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Escribirle a Ana Ejemplo por WhatsApp' }));
    fireEvent.change(screen.getByLabelText('Mensaje'), { target: { value: '¿Seguimos & cerramos?' } });
    expect(screen.getByRole('link', { name: 'Abrir WhatsApp' })).toHaveAttribute('href', `https://wa.me/5490000000001?text=${encodeURIComponent('¿Seguimos & cerramos?')}`);
    expect(screen.queryByText(/enviado/i)).not.toBeInTheDocument();
  });
});
