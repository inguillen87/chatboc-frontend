import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

const leer = vi.hoisted(() => vi.fn());
vi.mock('@/api/v2/tenantProvisioningReadiness', () => ({ fetchTenantProvisioningReadiness: leer }));
import { PrimerosPasos } from './PrimerosPasos';
import { leerEstados } from './EstadosCasos';

const checks = { branding_configuration_complete: false, service_content_configured: true, operator_configuration_complete: false, channel_verification_complete: false };
const montar = () => render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><PrimerosPasos tenantSlug="almacen" lectura={() => ({ isCurrent: () => true })} alcance={[]} /></QueryClientProvider></MemoryRouter>);
beforeEach(() => leer.mockReset());
afterEach(cleanup);

describe('PrimerosPasos', () => {
  it('ticks only what the service confirms and takes to each place', async () => {
    leer.mockResolvedValue({ checks }); montar();
    expect(await screen.findByText('1 de 4 listos')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Cargá lo que ofrecés \(listo\)/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Poné tu logo/ }).getAttribute('href')).toBe('/perfil?tenant_slug=almacen&tab=perfil&section=identity');
  });
  it('draws nothing when everything is done or when the service cannot tell', async () => {
    leer.mockResolvedValue({ checks: Object.fromEntries(Object.keys(checks).map((k) => [k, true])) });
    const { container } = montar(); await waitFor(() => expect(leer).toHaveBeenCalled());
    expect(container.textContent).toBe('');
    cleanup(); leer.mockResolvedValue(undefined); const otro = montar();
    await waitFor(() => expect(leer).toHaveBeenCalledTimes(2));
    expect(otro.container.textContent).toBe('');
  });
});

describe('leerEstados', () => {
  it('joins the states people read with the same name', () => {
    const estados = leerEstados([{ id: 'nuevo', count: 3 }, { id: 'esperando_agente', count: 6 }, { id: 'esperando_agente_en_vivo', count: 3 }]);
    expect(estados.map((e) => [e.id, e.cuantos])).toEqual([['nuevo', 3], ['esperando_agente_en_vivo', 9]]);
  });
});
