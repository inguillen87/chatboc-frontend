import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';

import ProductCatalog from './ProductCatalog';
import { apiFetch } from '@/utils/api';

const addMarketItem = vi.fn();
vi.mock('@/api/market', () => ({ addMarketItem: (...args: unknown[]) => addMarketItem(...args), fetchMarketCart: vi.fn().mockResolvedValue({ items: [] }) }));
vi.mock('@/context/TenantContext', () => {
  const tenant = { slug: 'tienda', nombre: 'Tienda', tipo: 'pyme' };
  return { useTenant: () => ({ currentSlug: 'tienda', tenant }) };
});
vi.mock('@/hooks/useUser', () => ({ useUser: () => ({ user: null }) }));
vi.mock('@/hooks/useCartCount', () => ({ default: () => 0, useCartCount: () => 0 }));
vi.mock('@/hooks/usePointsBalance', () => ({ default: () => ({ points: 0, requiresAuth: false, error: null }) }));
vi.mock('@/components/cart/UploadOrderFromFile', () => ({ default: () => null }));

const producto = (id: number, extra: Record<string, unknown> = {}) => ({
  catalog_item_id: id, catalogo_item_id: id, tenant_slug: 'tienda', nombre: `Producto ${id}`, categoria: id % 2 ? 'Bebidas' : 'Almacén',
  precio_unitario: `${100 * id}.00`, precio_texto: String(100 * id), stock_quantity: 5, stock_status: 'in_stock', available_to_sell: true, modalidad: 'compra', moneda: 'ARS',
  inventory: { available_to_sell: true, can_start_order: true, can_confirm_order: true, stock_quantity: 5, stock_status: 'in_stock' }, ...extra,
});
const abrir = (items: unknown[]) => {
  vi.mocked(apiFetch).mockResolvedValue(items);
  render(<MemoryRouter><ProductCatalog /><Toaster /></MemoryRouter>);
};

describe('ProductCatalog', () => {
  beforeEach(() => { vi.mocked(apiFetch).mockReset(); addMarketItem.mockReset().mockResolvedValue({}); });
  afterEach(cleanup);

  it('says the product was added and keeps the page standing', async () => {
    abrir([producto(1)]);
    fireEvent.click(await screen.findByRole('button', { name: /^Agregar/ }));
    expect(await screen.findByText('Producto agregado')).toBeInTheDocument();
    expect(screen.getByText('Producto 1 ya está en tu carrito.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver carrito' })).toBeInTheDocument();
    expect(addMarketItem).toHaveBeenCalledWith('tienda', expect.objectContaining({ cantidad: 1 }));
  });

  it('says it plainly when the cart did not take it', async () => {
    addMarketItem.mockRejectedValue(new Error('sin conexión'));
    abrir([producto(1)]);
    fireEvent.click(await screen.findByRole('button', { name: /^Agregar/ }));
    await waitFor(() => expect(screen.getByText('No se pudo agregar Producto 1 al carrito.')).toBeInTheDocument());
  });

  it('shows twelve at a time and lets the shopper ask for more', async () => {
    abrir(Array.from({ length: 30 }, (_, i) => producto(i + 1)));
    fireEvent.click(await screen.findByRole('button', { name: 'Ver más productos (12 de 30)' }));
    expect(screen.getAllByRole('button', { name: /^Agregar/ })).toHaveLength(30);
    fireEvent.click(screen.getByRole('button', { name: 'Bebidas' }));
    expect(screen.getByRole('button', { name: 'Ver más productos (12 de 15)' })).toBeInTheDocument();
  });

  it('«Compra» finds the plain sales, which the backend calls «compra»', async () => {
    abrir([producto(1), producto(2, { modalidad: 'puntos', precio_puntos: 50 })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Compra' }));
    expect(screen.getByText('Producto 1')).toBeInTheDocument();
    expect(screen.queryByText('Producto 2')).not.toBeInTheDocument();
  });

  it('counts with the plus and minus buttons and sends that amount', async () => {
    abrir([producto(1)]);
    fireEvent.click(await screen.findByRole('button', { name: 'Uno más' }));
    fireEvent.click(screen.getByRole('button', { name: /^Agregar/ }));
    await waitFor(() => expect(addMarketItem).toHaveBeenCalledWith('tienda', expect.objectContaining({ cantidad: 2 })));
  });
});
