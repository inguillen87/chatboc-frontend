/**
 * Link previews on an organization's own domain.
 *
 * WhatsApp, Facebook, etc. read the page without running it, so they only ever saw the static
 * Chatboc card. For those readers — never for people — the home of a verified own domain is
 * answered with that organization's name and logo. Anything unexpected falls back to the normal page.
 */
const PREVIEW_READERS = /whatsapp|facebookexternalhit|facebot|twitterbot|linkedinbot|slackbot|telegrambot|discordbot|skypeuripreview|pinterest/i;
const PLATFORM = /(^|\.)vercel\.app$|^(www\.|app\.|panel\.|api\.|preview\.|api-preview\.)?chatboc\.ar$|^localhost$/i;

export function wantsTenantPreview(hostname: string, userAgent: string | null): boolean {
  return PREVIEW_READERS.test(userAgent ?? '') && !PLATFORM.test(hostname);
}

const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

interface Resolution { host?: unknown; tenant?: { nombre?: unknown; logo_url?: unknown } | null }

export function tenantPreviewHtml(html: string, host: string, resolution: Resolution): string | null {
  const name = typeof resolution?.tenant?.nombre === 'string' ? resolution.tenant.nombre.trim() : '';
  if (resolution?.host !== host || !name || name.length > 200) return null;
  const logo = typeof resolution.tenant?.logo_url === 'string' && /^https:\/\//.test(resolution.tenant.logo_url) ? resolution.tenant.logo_url : null;
  const title = escape(name);
  const description = escape(`Información, trámites y consultas de ${name}.`);
  const clean = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+(?:name|property)="(?:description|author|og:[^"]*|twitter:[^"]*)"[^>]*>/gi, '');
  const head = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    '<meta property="og:locale" content="es_AR" />', '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${title}" />`, `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`, `<meta property="og:url" content="https://${escape(host)}/" />`,
    ...(logo ? [`<meta property="og:image" content="${escape(logo)}" />`, `<meta property="og:image:alt" content="${title}" />`] : []),
    '<meta name="twitter:card" content="summary" />', `<meta name="twitter:title" content="${title}" />`,
  ].join('\n    ');
  const result = clean.replace(/<\/head>/i, () => `    ${head}\n  </head>`);
  return result === clean ? null : result;
}

export async function tenantPreviewResponse(request: Request, load: typeof fetch = fetch): Promise<Response | null> {
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();
  if (request.method !== 'GET' || !wantsTenantPreview(host, request.headers.get('user-agent'))) return null;
  try {
    const signal = AbortSignal.timeout(4000);
    const [page, identity] = await Promise.all([
      load(new URL('/index.html', url), { signal }),
      load(`https://api.chatboc.ar/api/public/host-resolution?host=${encodeURIComponent(host)}`, { signal, headers: { accept: 'application/json' } }),
    ]);
    if (!page.ok || !identity.ok) return null;
    const html = tenantPreviewHtml(await page.text(), host, await identity.json());
    return html ? new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }) : null;
  } catch { return null; }
}
