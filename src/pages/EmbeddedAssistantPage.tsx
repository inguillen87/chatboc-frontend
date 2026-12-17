import { useEffect, useRef } from 'react';
import InstitutionalAssistant from '@/components/knowledge/InstitutionalAssistant';
import PublicNightVoice from '@/components/knowledge/PublicNightVoice';
import { TenantAccessibilityBar, TenantAccessibilityProvider } from '@/components/tenant/TenantAccessibilityBar';

export const EMBED_PATH = /^\/iframe\/asistente\/([a-z0-9][a-z0-9-]{0,79})\/?$/;
export const EMBED_HEIGHT_MESSAGE = 'chatboc:embed-height';
export const EMBED_READY_MESSAGE = 'chatboc:embed-ready';

/**
 * The organization's published assistant, alone, to embed inside a page of its
 * own website (iframe). No Chatboc header or navigation: accessibility options,
 * the assistant with its sources, and the optional after-hours voice offer.
 * Reports its height to the host page so the iframe can grow without inner scroll.
 */
export default function EmbeddedAssistantPage({ tenantSlug }: { tenantSlug: string }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const theme = new URLSearchParams(window.location.search).get('tema');
    if (theme === 'claro') document.documentElement.classList.remove('dark');
    if (theme === 'oscuro') document.documentElement.classList.add('dark');
  }, []);
  useEffect(() => {
    const element = root.current;
    if (!element || window.parent === window || typeof ResizeObserver === 'undefined') return undefined;
    let last: number | null = null;
    const report = () => {
      const height = Math.ceil(element.getBoundingClientRect().height);
      if (last !== null && Math.abs(height - last) < 2) return;
      last = height;
      // Height only: no content, identity or state ever leaves the frame.
      window.parent.postMessage({ type: EMBED_HEIGHT_MESSAGE, tenant: tenantSlug, height }, '*');
    };
    const observer = new ResizeObserver(report);
    observer.observe(element);
    report();
    return () => observer.disconnect();
  }, [tenantSlug]);
  useEffect(() => {
    // The tab names the service, not the technology (UX review, 16/12: «Widget de chat · Chatboc»).
    document.title = 'Atención ciudadana';
    const onReady = (event: Event) => {
      const name = String((event as CustomEvent<{ name?: string }>).detail?.name || '').trim().slice(0, 80);
      if (!name) return;
      document.title = `${name} · Atención ciudadana`;
      if (window.parent !== window) window.parent.postMessage({ type: EMBED_READY_MESSAGE, tenant: tenantSlug, name }, '*');
    };
    window.addEventListener('chatboc:assistant-ready', onReady);
    return () => window.removeEventListener('chatboc:assistant-ready', onReady);
  }, [tenantSlug]);
  return (
    <TenantAccessibilityProvider>
      <div ref={root} className="bg-background p-3 text-foreground sm:p-4">
        <TenantAccessibilityBar />
        <div className="mt-3 grid gap-6">
          <InstitutionalAssistant tenantSlug={tenantSlug} mode="public" publicLayout="services" />
          <PublicNightVoice tenantSlug={tenantSlug} />
        </div>
      </div>
    </TenantAccessibilityProvider>
  );
}
