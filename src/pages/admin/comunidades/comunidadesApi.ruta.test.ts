import { afterEach, describe, expect, it } from 'vitest';
import { ruta } from './comunidadesApi';

describe('ruta', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));
  it('adds the organization to a path that already has a query', () => {
    window.history.replaceState(null, '', '/admin/comunidades?tenant_slug=administracion-aurora-demo');
    expect(ruta('/api/v1/comunidades/1/visitas?fecha=2026-12-13')).toBe('/api/v1/comunidades/1/visitas?fecha=2026-12-13&tenant_slug=administracion-aurora-demo');
    expect(ruta('/api/v1/comunidades/1/vida')).toBe('/api/v1/comunidades/1/vida?tenant_slug=administracion-aurora-demo');
  });
});
