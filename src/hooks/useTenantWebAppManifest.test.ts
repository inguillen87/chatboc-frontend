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
});
