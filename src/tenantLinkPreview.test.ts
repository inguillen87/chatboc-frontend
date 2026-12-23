import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { tenantPreviewHtml, tenantPreviewResponse, wantsTenantPreview } from './tenantLinkPreview';

const html = readFileSync('index.html', 'utf-8');
const host = 'accesible.example.gob.ar';
const identity = { host, tenant: { nombre: 'Provincia "Demo" <x>', logo_url: 'https://archivos.example/logo.png' } };

describe('tenant link preview', () => {
  it('only answers preview readers on an own domain', () => {
    expect(wantsTenantPreview(host, 'WhatsApp/2.23')).toBe(true);
    expect(wantsTenantPreview('tdf.chatboc.ar', 'facebookexternalhit/1.1')).toBe(true);
    expect(wantsTenantPreview(host, 'Mozilla/5.0 Chrome/140')).toBe(false);
    expect(wantsTenantPreview(host, null)).toBe(false);
    for (const platform of ['chatboc.ar', 'www.chatboc.ar', 'x.vercel.app']) expect(wantsTenantPreview(platform, 'WhatsApp/2')).toBe(false);
  });

  it('shows the organization and no Chatboc card', () => {
    const out = tenantPreviewHtml(html, host, identity)!;
    expect(out).toContain('<meta property="og:title" content="Provincia &quot;Demo&quot; &lt;x&gt;" />');
    expect(out).toContain('content="https://archivos.example/logo.png"');
    expect(out).not.toMatch(/og-chatboc|Agentes IA/);
    expect(out.match(/<title>/g)).toHaveLength(1);
    expect(out).toContain('<div id="root">');
    expect(tenantPreviewHtml(html, host, { ...identity, host: 'otro.example' })).toBeNull();
  });

  it('falls back to the normal page when anything fails', async () => {
    const request = new Request(`https://${host}/`, { headers: { 'user-agent': 'WhatsApp/2' } });
    const down = vi.fn(async (url: unknown) => new Response(String(url).includes('api.') ? '{}' : html, { status: String(url).includes('api.') ? 404 : 200 }));
    expect(await tenantPreviewResponse(request, down as typeof fetch)).toBeNull();
    expect(await tenantPreviewResponse(request, vi.fn(async () => { throw new Error('x'); }) as unknown as typeof fetch)).toBeNull();
    const up = vi.fn(async (url: unknown) => String(url).includes('api.') ? Response.json(identity) : new Response(html));
    expect((await tenantPreviewResponse(request, up as typeof fetch))!.headers.get('content-type')).toContain('text/html');
  });
});
