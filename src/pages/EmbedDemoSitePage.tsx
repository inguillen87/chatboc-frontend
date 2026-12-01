import { useEffect, useRef } from 'react';
import { EMBED_HEIGHT_MESSAGE } from './EmbeddedAssistantPage';

export const DEMO_PATH = /^\/iframe\/ejemplo\/([a-z0-9][a-z0-9-]{0,79})\/?$/;

/**
 * Generic example website (clearly labeled, no organization branding) showing
 * the two integrations together: the floating chat bubble (widget) and the
 * published assistant embedded inside a page. For demos and reviews.
 */
export default function EmbedDemoSitePage({ tenantSlug }: { tenantSlug: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const origin = window.location.origin;
  useEffect(() => {
    document.documentElement.classList.remove('dark');
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; height?: number } | null;
      if (event.origin === origin && data?.type === EMBED_HEIGHT_MESSAGE && typeof data.height === 'number' && frame.current) {
        frame.current.style.height = `${Math.min(Math.max(data.height, 480), 6000)}px`;
      }
    };
    window.addEventListener('message', onMessage);
    // The real chat bubble, exactly as a site adds it: one script with the organization's name.
    const script = document.createElement('script');
    // Daily version in the address: the example always shows today's script.
    script.src = `${origin}/widget.js?v=${new Date().toISOString().slice(0, 10)}`;
    script.async = true;
    script.dataset.tenant = tenantSlug;
    script.dataset.tenantSlug = tenantSlug;
    document.body.appendChild(script);
    return () => { window.removeEventListener('message', onMessage); script.remove(); };
  }, [origin]);
  return (
    <div style={{ background: '#f4f6f8', color: '#1f2933', minHeight: '100vh', fontFamily: 'system-ui, sans-serif' }}>
      <div role="note" style={{ background: '#fff4d6', color: '#5c4400', padding: '8px 16px', fontSize: 14, textAlign: 'center' }}>
        Sitio de ejemplo para mostrar cómo se integra el asistente. No es un sitio oficial.
      </div>
      <header style={{ background: '#24333f', color: '#fff', padding: '18px 24px' }}>
        <div style={{ maxWidth: 1080, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 20 }}>Portal de ejemplo</strong>
          <nav aria-label="Secciones de ejemplo" style={{ display: 'flex', gap: 20, fontSize: 15, opacity: 0.9 }}>
            <span>Inicio</span><span>Trámites</span><span aria-current="page" style={{ textDecoration: 'underline' }}>Atención ciudadana</span><span>Noticias</span>
          </nav>
        </div>
      </header>
      <main style={{ maxWidth: 1080, margin: '0 auto', padding: '32px 16px 120px' }}>
        <h1 style={{ fontSize: 30, margin: '0 0 8px' }}>Atención ciudadana</h1>
        <p style={{ fontSize: 17, lineHeight: 1.6, maxWidth: 680, margin: '0 0 24px' }}>
          Así se ve el asistente <b>insertado dentro de una página</b> del sitio. Abajo a la derecha está además
          la <b>burbuja de chat</b> (widget), que puede aparecer en todas las páginas.
        </p>
        <section aria-label="Asistente insertado" style={{ background: '#fff', borderRadius: 16, boxShadow: '0 1px 3px rgba(0,0,0,.08)', overflow: 'hidden' }}>
          <iframe ref={frame} src={`${origin}/iframe/asistente/${tenantSlug}?tema=claro`} title="Asistente insertado"
            style={{ width: '100%', minHeight: 720, border: 0, display: 'block' }} allow="microphone; clipboard-write" />
        </section>
      </main>
    </div>
  );
}
