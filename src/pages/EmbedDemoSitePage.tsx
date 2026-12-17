import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Accessibility, CalendarClock, FileText, Megaphone, MessageCircle, Moon, Search, Sun, Wallet } from 'lucide-react';
import { EMBED_HEIGHT_MESSAGE, EMBED_READY_MESSAGE } from './EmbeddedAssistantPage';
import { PAGE_A11Y_MESSAGE, PAGE_A11Y_OPEN_MESSAGE, isAccessibilityShortcut, type PageA11yState } from '@/components/tenant/TenantAccessibilityBar';
import './embedDemoSite.css';

export const DEMO_PATH = /^\/iframe\/ejemplo\/([a-z0-9][a-z0-9-]{0,79})\/?$/;

type Theme = 'light' | 'dark';
const THEME_KEY = 'chatboc-demo-site-theme';

function initialTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // storage blocked: follow the system
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const QUICK_ACCESS = [
  { icon: CalendarClock, title: 'Turnos', text: 'Pedí, cambiá o cancelá un turno.' },
  { icon: FileText, title: 'Trámites', text: 'Requisitos, formularios y dónde hacerlos.' },
  { icon: Megaphone, title: 'Reclamos', text: 'Contanos un problema en tu barrio.' },
  { icon: Wallet, title: 'Pagos', text: 'Tasas, vencimientos y medios de pago.' },
];

/** The floating chat bubble, exactly as a site adds it: one script with the organization's name. */
function mountBubble(origin: string, tenantSlug: string, theme: Theme) {
  document.getElementById('chatboc-widget-root')?.remove();
  document.querySelectorAll('script[data-demo-bubble]').forEach((node) => node.remove());
  const script = document.createElement('script');
  // Daily version in the address: the example always shows today's script.
  script.src = `${origin}/widget.js?v=${new Date().toISOString().slice(0, 10)}`;
  script.async = true;
  script.dataset.tenant = tenantSlug;
  script.dataset.tenantSlug = tenantSlug;
  script.dataset.theme = theme;
  script.dataset.demoBubble = 'true';
  script.dataset.domain = origin;
  document.body.appendChild(script);
  return script;
}

function openBubble(origin: string) {
  const frame = document.getElementById('chatboc-widget-root')?.shadowRoot?.querySelector('iframe');
  frame?.contentWindow?.postMessage({ type: 'OPEN_CHAT' }, origin);
}

/**
 * Generic example website (clearly labeled, no organization branding) showing
 * the two integrations together: the floating chat bubble (widget) and the
 * published assistant embedded inside a page. For demos and reviews.
 */
export default function EmbedDemoSitePage({ tenantSlug }: { tenantSlug: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const origin = window.location.origin;
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [query, setQuery] = useState('');
  // What the visitor chose in the assistant's accessibility panel applies to this whole page.
  const [a11y, setA11y] = useState<Partial<PageA11yState>>({});

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
    const script = mountBubble(origin, tenantSlug, theme);
    return () => {
      script.remove();
      document.getElementById('chatboc-widget-root')?.remove();
    };
  }, [origin, tenantSlug, theme]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; height?: number; name?: string; state?: Partial<PageA11yState> } | null;
      if (event.origin !== origin || event.source !== frame.current?.contentWindow || !data) return;
      if (data.type === EMBED_HEIGHT_MESSAGE && typeof data.height === 'number' && frame.current) {
        frame.current.style.height = `${Math.min(Math.max(data.height, 480), 6000)}px`;
      }
      if (data.type === PAGE_A11Y_MESSAGE && data.state && typeof data.state === 'object') setA11y(data.state);
      if (data.type === EMBED_READY_MESSAGE && typeof data.name === 'string' && data.name.trim()) {
        document.title = `${data.name.trim().slice(0, 80)} · Atención ciudadana`;
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [origin]);

  useEffect(() => {
    document.title = 'Atención ciudadana · Portal de ejemplo';
  }, []);

  // A fixed way into the accessibility options: the button and Alt + Shift + A.
  const openAccessibility = useCallback(() => {
    frame.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
    frame.current?.contentWindow?.postMessage({ type: PAGE_A11Y_OPEN_MESSAGE }, origin);
    frame.current?.focus();
  }, [origin]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isAccessibilityShortcut(event)) { event.preventDefault(); openAccessibility(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openAccessibility]);
  const flag = (value: unknown) => (value ? 'true' : undefined);

  const toggleTheme = useCallback(() => setTheme((current) => (current === 'dark' ? 'light' : 'dark')), []);

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    openBubble(origin);
  };

  const embedSrc = `${origin}/iframe/asistente/${tenantSlug}?tema=${theme === 'dark' ? 'oscuro' : 'claro'}`;

  return (
    <div
      className="demo-site"
      data-theme={theme}
      data-a11y-large={flag(a11y.largeText)}
      data-a11y-contrast={flag(a11y.highContrast)}
      data-a11y-spacing={flag(a11y.spacing)}
      data-a11y-legible={flag(a11y.legible)}
      data-a11y-still={flag(a11y.still)}
      data-a11y-links={flag(a11y.links)}
      data-a11y-cursor={flag(a11y.cursor)}
      data-a11y-targets={flag(a11y.targets)}
      data-a11y-focus={flag(a11y.focus)}
      data-a11y-bubble={a11y.bubble === 'left' ? 'left' : undefined}
    >
      <a className="demo-skip" href="#demo-main">Saltar al contenido principal</a>
      <div role="note" className="demo-note">
        Sitio de ejemplo para mostrar cómo se integra el asistente. No es un sitio oficial.
      </div>

      <header className="demo-header">
        <div className="demo-wrap demo-header-row">
          <span className="demo-brand">
            <span className="demo-mark" aria-hidden="true" />
            Portal de ejemplo
          </span>
          <nav aria-label="Secciones de ejemplo" className="demo-nav">
            <span>Inicio</span>
            <span>Trámites</span>
            <span aria-current="page">Atención ciudadana</span>
            <span>Noticias</span>
          </nav>
          <button
            type="button"
            className="demo-theme"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Usar modo claro' : 'Usar modo oscuro'}
            title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
          >
            {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </button>
        </div>
      </header>

      <main id="demo-main" tabIndex={-1}>
        <section className="demo-hero">
          <div className="demo-wrap">
            <h1>Atención ciudadana</h1>
            <p className="demo-lead">
              Consultas, trámites y reclamos en un solo lugar. Preguntá como le preguntarías a una persona:
              el asistente te orienta con información oficial y sus fuentes.
            </p>
            <form className="demo-search" onSubmit={onSearch} role="search">
              <Search aria-hidden="true" />
              <label htmlFor="demo-search-input" className="demo-sr">¿Qué necesitás?</label>
              <input
                id="demo-search-input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Ej.: ¿cómo saco el certificado de discapacidad?"
                autoComplete="off"
              />
              <button type="submit">
                <MessageCircle aria-hidden="true" />
                Preguntar
              </button>
            </form>
            <p className="demo-hint">Se abre el asistente abajo a la derecha: escribí o dictá tu consulta ahí.</p>

            <ul className="demo-tiles" aria-label="Accesos frecuentes">
              {QUICK_ACCESS.map(({ icon: Icon, title, text }) => (
                <li key={title}>
                  <button type="button" onClick={() => openBubble(origin)}>
                    <span className="demo-tile-icon"><Icon aria-hidden="true" /></span>
                    <span className="demo-tile-title">{title}</span>
                    <span className="demo-tile-text">{text}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="demo-wrap demo-embed" aria-labelledby="demo-embed-title">
          <div className="demo-embed-head">
            {/* The assistant brings its own «Información y orientación» heading: this one does not repeat it. */}
            <h2 id="demo-embed-title">Consultá con el asistente</h2>
            <p>
              Este bloque es el asistente <b>insertado dentro de una página</b>. La burbuja de abajo a la derecha es el
              mismo asistente como <b>widget</b>, disponible en todas las páginas.
            </p>
          </div>
          <div className="demo-embed-card">
            <iframe ref={frame} key={embedSrc} src={embedSrc} title="Asistente de atención ciudadana" allow="microphone; clipboard-write" />
          </div>
        </section>
      </main>

      <button type="button" className="demo-a11y-fab" onClick={openAccessibility} aria-keyshortcuts="Alt+Shift+A">
        <Accessibility aria-hidden="true" />
        <span>Accesibilidad</span>
      </button>

      <footer className="demo-footer">
        <div className="demo-wrap">
          <span>Portal de ejemplo · Sitio de demostración</span>
          <span>Asistente integrado con Chatboc</span>
        </div>
      </footer>
    </div>
  );
}
