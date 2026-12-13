import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { safeLocalStorage } from '@/utils/safeLocalStorage';
import { usePanelSessionStore, useWidgetSessionStore, useTenantStore } from '@/stores';
import { resetBackendBootstrapGateForTests } from '@/utils/backendBootstrapGate';

vi.mock('@/config', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/config')>()),
  API_BASE_CANDIDATES: ['/api'], BASE_API_URL: '/api', SAME_ORIGIN_PROXY_BASE: '/api',
}));

describe("the platform's own widget never speaks for an organization left in storage", () => {
  let apiFetch: typeof import('@/utils/api').apiFetch;
  const originalFetch = global.fetch;
  beforeAll(async () => { apiFetch = (await vi.importActual<typeof import('@/utils/api')>('@/utils/api')).apiFetch; });
  beforeEach(() => {
    safeLocalStorage.clear();
    usePanelSessionStore.setState({ authToken: null, user: null });
    useWidgetSessionStore.setState({ chatAuthToken: null, entityToken: null });
    useTenantStore.getState().clearTenant();
    resetBackendBootstrapGateForTests?.();
    window.history.replaceState({}, '', '/');
    delete (window as any).CHATBOC_CONFIG;
    // Left behind by an earlier visit to an organization's page in the same browser.
    safeLocalStorage.setItem('tenantSlug', 'organizacion-visitada-antes');
    global.fetch = vi.fn().mockImplementation(async () => new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } }));
  });
  afterEach(() => { global.fetch = originalFetch; });

  const requested = () => {
    const [url, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    return `${String(url)} ${JSON.stringify(init?.headers ?? {})} ${typeof init?.body === 'string' ? init.body : ''}`;
  };

  it.each([[null], [undefined]])('sends no organization when the widget names none (%s)', async (tenantSlug) => {
    await apiFetch('/ask/pyme', { method: 'POST', body: { pregunta: 'hola' }, isWidgetRequest: true, skipAuth: true, tenantSlug });
    expect(requested()).not.toContain('organizacion-visitada-antes');
  });

  it('still sends the organization the widget names explicitly', async () => {
    await apiFetch('/ask/municipio', { method: 'POST', body: { pregunta: 'hola' }, isWidgetRequest: true, skipAuth: true, tenantSlug: 'organizacion-elegida' });
    expect(requested()).toContain('organizacion-elegida');
    expect(requested()).not.toContain('organizacion-visitada-antes');
  });
});
