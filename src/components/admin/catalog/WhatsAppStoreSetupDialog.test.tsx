import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const apiFetch = vi.fn();
vi.mock('@/utils/api', async () => {
  const actual = await vi.importActual<typeof import('@/utils/api')>('@/utils/api');
  return { ...actual, apiFetch: (...args: unknown[]) => apiFetch(...args) };
});

import WhatsAppStoreSetupDialog from './WhatsAppStoreSetupDialog';

const steps = (done: boolean[]) => [
  { key: 'catalog', done: done[0], detail: '9 opciones en 4 categorías' },
  { key: 'whatsapp', done: done[1], detail: done[1] ? 'Número conectado' : 'Conectá el número de WhatsApp de tu organización.' },
  { key: 'payments', done: false, detail: 'Opcional', optional: true },
  { key: 'store', done: done[3], detail: done[3] ? 'Tienda publicada en WhatsApp' : 'Publicá la tienda en tu WhatsApp.' },
];

beforeEach(() => apiFetch.mockReset());

const open = () => {
  render(<MemoryRouter><WhatsAppStoreSetupDialog tenantSlug="ciudad-demo" /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /Tienda en WhatsApp/ }));
};

describe('WhatsAppStoreSetupDialog', () => {
  it('shows the steps and sends to Integraciones while WhatsApp is not connected', async () => {
    apiFetch.mockResolvedValueOnce({ steps: steps([true, false, false, false]), can_publish: false, published: false,
      paused: false, outdated: false, test_url: null });
    open();
    expect(await screen.findByText('Tu número de WhatsApp')).toBeTruthy();
    // Integraciones opens for this organization, on the right tab (never the account's default organization).
    const links = screen.getAllByRole('link', { name: /Ir a Integraciones/ }).map((link) => link.getAttribute('href'));
    expect(links).toEqual(['/integracion?tenant=ciudad-demo&channel=whatsapp']);
    // Mercado Pago is connected right here, with the organization's own credential.
    expect(screen.getByLabelText(/Access Token de producción/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Publicar tienda' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('asks before publishing and then offers to try it in WhatsApp', async () => {
    apiFetch.mockResolvedValueOnce({ steps: steps([true, true, false, false]), can_publish: true, published: false,
      paused: false, outdated: false, test_url: null });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Publicar tienda' }));
    expect(screen.getByText(/no se puede editar/)).toBeTruthy();
    apiFetch.mockResolvedValueOnce({ steps: steps([true, true, false, true]), can_publish: true, published: true,
      paused: false, outdated: false, test_url: 'https://wa.me/5492604550000?text=TIENDA' });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar en WhatsApp' }));
    expect(await screen.findByRole('link', { name: 'Probar en WhatsApp' })).toBeTruthy();
    expect(apiFetch).toHaveBeenLastCalledWith('/api/admin/tenants/ciudad-demo/whatsapp-store/publish',
      { method: 'POST', body: { confirm: true } });
  });

  it('connects Mercado Pago and checks it in one step', async () => {
    const setup = { steps: steps([true, true, false, false]), can_publish: true, published: false,
      paused: false, outdated: false, test_url: null };
    apiFetch.mockResolvedValueOnce(setup);
    open();
    fireEvent.change(await screen.findByLabelText(/Access Token de producción/), { target: { value: ' APP_USR-123 ' } });
    apiFetch.mockResolvedValueOnce({ configured: true }).mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce(setup);
    fireEvent.click(screen.getByRole('button', { name: 'Conectar y probar' }));
    await screen.findByLabelText(/Access Token de producción/);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(apiFetch).toHaveBeenCalledWith('/api/admin/tenants/ciudad-demo/integrations/mercadopago',
      { method: 'POST', body: { access_token: 'APP_USR-123' } });
    expect(apiFetch).toHaveBeenCalledWith('/api/admin/tenants/ciudad-demo/integrations/mercadopago/test',
      { method: 'POST', body: {} });
  });
});
