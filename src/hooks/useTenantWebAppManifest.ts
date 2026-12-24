import { useEffect } from 'react';

type TenantAppIdentity = {
  slug: string;
  name: string;
  logoUrl?: string | null;
  themeColor?: string | null;
  startPath: string;
  /** For an app that is not an organization's public site (a neighbour's portal): its own identity and one-line description. */
  id?: string;
  description?: string;
};

const HEX = /^#[0-9a-f]{6}$/i;

/** Short name for the home-screen label: the organization's first words, about 12 chars. */
export function tenantShortName(name: string): string {
  const whole = name.replace(/\s+/g, ' ').trim();
  if (whole.length <= 12) return whole;
  // «GESINT – Gestión Integral de Consorcios» is «GESINT»; «Administración Aurora (demo)» is «Aurora».
  const lead = whole.split(/\s[–—-]\s|\s\(/)[0].trim();
  const full = lead.length >= 3 ? lead : whole;
  if (full.length <= 12) return full;
  // «Municipalidad de Junín» reads best as «Junín» under the icon.
  const clean = full.replace(/^(municipalidad|municipio|gobierno|provincia|ciudad|administraci[oó]n|consorcio)( de( la)?)? /i, '') || full;
  // Launchers trim a slightly long label better than a cut name reads: «Tierra del Fuego», never «Tierra del».
  if (clean.length <= 16) return clean;
  const words = clean.split(' ');
  let out = '';
  for (const word of words) {
    if ((out ? `${out} ${word}` : word).length > 12) break;
    out = out ? `${out} ${word}` : word;
  }
  return out.replace(/( (de|del|la|las|los|el|y|e))+$/i, '') || clean.slice(0, 12);
}

export function buildTenantWebAppManifest(identity: TenantAppIdentity, origin: string) {
  const start = new URL(identity.startPath, origin).toString();
  const scope = new URL(identity.startPath.endsWith('/') ? identity.startPath : `${identity.startPath}/`, origin).toString();
  const theme = identity.themeColor && HEX.test(identity.themeColor) ? identity.themeColor : '#0f62fe';
  const fallbackIcons = [
    { src: new URL('/favicon/favicon-192x192.png', origin).toString(), sizes: '192x192', type: 'image/png' },
    { src: new URL('/favicon/favicon-512x512.png', origin).toString(), sizes: '512x512', type: 'image/png' },
  ];
  const logo = identity.logoUrl && /^(https:\/\/|\/)/.test(identity.logoUrl)
    ? [{ src: new URL(identity.logoUrl, origin).toString(), sizes: 'any', purpose: 'any' }]
    : [];
  return {
    id: identity.id ?? `/t/${identity.slug}`,
    name: identity.name,
    short_name: tenantShortName(identity.name),
    description: identity.description ?? `Información, trámites y reclamos de ${identity.name}.`,
    lang: 'es-AR',
    start_url: start,
    scope,
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#ffffff',
    theme_color: theme,
    icons: [...logo, ...fallbackIcons],
  };
}

/**
 * The organization's pages install as the organization's own app (name, icon,
 * colour and start page), not as the platform. Restores the platform manifest
 * when leaving.
 */
export function useTenantWebAppManifest(identity: TenantAppIdentity | null) {
  useEffect(() => {
    if (!identity || typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return;
    const head = document.head;
    const link = head.querySelector<HTMLLinkElement>('link[rel="manifest"]') ?? Object.assign(document.createElement('link'), { rel: 'manifest' });
    if (!link.isConnected) head.appendChild(link);
    const previous = link.getAttribute('href');
    const blob = new Blob([JSON.stringify(buildTenantWebAppManifest(identity, window.location.origin))], { type: 'application/manifest+json' });
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);

    const meta = (name: string, content: string) => {
      let element = head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
      const created = !element;
      if (!element) { element = document.createElement('meta'); element.name = name; head.appendChild(element); }
      const old = element.content;
      element.content = content;
      return () => { if (created) element!.remove(); else element!.content = old; };
    };
    const restoreTitle = meta('apple-mobile-web-app-title', tenantShortName(identity.name));
    const restoreCapable = meta('apple-mobile-web-app-capable', 'yes');
    const touch = head.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    const previousTouch = touch?.getAttribute('href') ?? null;
    if (touch && identity.logoUrl && /^(https:\/\/|\/)/.test(identity.logoUrl)) touch.setAttribute('href', identity.logoUrl);

    return () => {
      if (previous) link.setAttribute('href', previous); else link.removeAttribute('href');
      URL.revokeObjectURL(url);
      restoreTitle();
      restoreCapable();
      if (touch && previousTouch) touch.setAttribute('href', previousTouch);
    };
  }, [identity?.slug, identity?.name, identity?.logoUrl, identity?.themeColor, identity?.startPath]); // eslint-disable-line react-hooks/exhaustive-deps
}
