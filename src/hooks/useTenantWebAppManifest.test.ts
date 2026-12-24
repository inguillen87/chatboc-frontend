import { describe, expect, it } from 'vitest';
import { buildTenantWebAppManifest, tenantShortName } from './useTenantWebAppManifest';

describe('organization app manifest', () => {
  it('installs with the organization name, start page, colour and logo', () => {
    const manifest = buildTenantWebAppManifest({ slug: 'tierra-del-fuego', name: 'Tierra del Fuego',
      logoUrl: 'https://cdn.example/logo.png', themeColor: '#ff5a1f', startPath: '/t/tierra-del-fuego' }, 'https://www.chatboc.ar');
    expect(manifest).toMatchObject({ name: 'Tierra del Fuego', short_name: 'Tierra del Fuego', display: 'standalone',
      start_url: 'https://www.chatboc.ar/t/tierra-del-fuego', scope: 'https://www.chatboc.ar/t/tierra-del-fuego/', theme_color: '#ff5a1f' });
    expect(manifest.icons[0].src).toBe('https://cdn.example/logo.png');
  });
  it('keeps short names whole words within 12 characters', () => {
    expect(tenantShortName('Municipalidad de Junín')).toBe('Junín');
    expect(tenantShortName('Junín')).toBe('Junín');
    expect(tenantShortName('Tierra del Fuego')).toBe('Tierra del Fuego');
    expect(tenantShortName('Asociación de Vecinos Unidos')).toBe('Asociación');
  });

  it('lets a neighbour portal install under its administration, starting where no personal link is written', () => {
    const manifest = buildTenantWebAppManifest({ slug: 'vecino', id: '/vecino', name: 'Administración Sintética', startPath: '/vecino',
      description: 'Tu portal en Administración Sintética.', themeColor: '#123456' }, 'https://app.example.test');
    expect(manifest).toMatchObject({ id: '/vecino', name: 'Administración Sintética', start_url: 'https://app.example.test/vecino',
      scope: 'https://app.example.test/vecino/', description: 'Tu portal en Administración Sintética.', theme_color: '#123456' });
    expect(JSON.stringify(manifest)).not.toMatch(/vecino\/[A-Za-z0-9_-]{8,}/);
  });

  it('names an administration by what people call it', () => {
    expect(tenantShortName('GESINT – Gestión Integral de Consorcios')).toBe('GESINT');
    expect(tenantShortName('Administración Aurora (demo)')).toBe('Aurora');
    expect(tenantShortName('Administración de Consorcios del Sur')).toBe('Consorcios');
  });
});
