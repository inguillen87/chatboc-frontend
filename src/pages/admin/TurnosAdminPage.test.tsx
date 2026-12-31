import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), verified: true, profileVerified: true, currentSlug: 'comercio-demo', role: 'tenant_admin', sessionSlug: 'comercio-demo' }));
vi.mock('@/utils/api', () => ({ apiFetch: (...args: unknown[]) => mocks.fetch(...args) }));
vi.mock('@/context/TenantContext', () => ({ useTenant: () => ({ currentSlug: mocks.currentSlug }) }));
vi.mock('@/hooks/useUser', () => ({ useUser: () => ({ user: { id: 701, tenant_slug: mocks.sessionSlug, rol: mocks.role }, loading: false, hasVerifiedSession: mocks.verified, organizationProfileVerified: mocks.profileVerified }) }));
import { TurnosAdminPage } from './TurnosAdminPage';

beforeEach(() => { mocks.fetch.mockReset(); Object.assign(mocks, { verified: true, profileVerified: true, currentSlug: 'comercio-demo', sessionSlug: 'comercio-demo', role: 'tenant_admin' }); mocks.fetch.mockResolvedValue({ agendas: [], closed: [], counts: {} }); });
afterEach(cleanup);
const show = (path = '/admin/turnos') => render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/admin/turnos" element={<TurnosAdminPage />} /><Route path="/403" element={<div>Acceso denegado</div>} /></Routes></MemoryRouter>);

describe('appointments page for any organization', () => {
  it('opens the card at once for the organization of the verified session', async () => {
    show();
    expect(screen.getByRole('heading', { level: 1, name: 'Turnos' })).toBeInTheDocument();
    expect(await screen.findByText('Todavía no cargaste ningún tipo de turno.')).toBeInTheDocument();
    expect(mocks.fetch).toHaveBeenCalledOnce();
    expect(mocks.fetch.mock.calls[0][0]).toBe('/api/admin/tenants/comercio-demo/appointments');
    // On its own page the card is not folded: there is nothing to open first.
    expect(document.querySelector('details[data-testid=appointments]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Agregar tipo de turno' })).toBeInTheDocument();
  });

  it('asks nothing without a verified session or a verified organization', () => {
    mocks.verified = false; show(); expect(mocks.fetch).not.toHaveBeenCalled(); cleanup();
    mocks.verified = true; mocks.profileVerified = false; show(); expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('does not let an administrator name another organization, nor accept a malformed or repeated one', () => {
    show('/admin/turnos?tenant_slug=otra-organizacion'); expect(screen.getByText('Acceso denegado')).toBeInTheDocument(); cleanup();
    show('/admin/turnos?tenant_slug=../otra'); expect(screen.getByText('Acceso denegado')).toBeInTheDocument(); cleanup();
    show('/admin/turnos?tenant=a&tenant=b'); expect(screen.getByText('Acceso denegado')).toBeInTheDocument();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('uses the organization the platform chose explicitly', async () => {
    mocks.role = 'superadmin'; mocks.sessionSlug = 'plataforma'; mocks.currentSlug = 'ultima-publica';
    show('/admin/turnos?tenant_slug=colegio-demo');
    await screen.findByText('Todavía no cargaste ningún tipo de turno.');
    expect(mocks.fetch.mock.calls[0][0]).toBe('/api/admin/tenants/colegio-demo/appointments');
  });
});
