import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { Accessibility, BookOpenText, Check, ChevronDown, Eye, Focus, Link2, MousePointer2, PauseCircle, RectangleHorizontal, RotateCcw, Rows3, Ruler, Shapes, Type, Volume2 } from 'lucide-react';
import { PICTOGRAM_CREDIT } from '@/components/knowledge/pictograms';

import {
  ACCESSIBILITY_EVENT,
  ACCESSIBILITY_INTENT_EVENT,
  persistAccessibilityPrefs,
  readAccessibilityPrefs,
  type AccessibilityPreferenceIntent,
  type Prefs,
  readInstitutionalLargeText,
  rememberInstitutionalLargeText,
} from '@/components/chat/AccessibilityToggle';
import { cn } from '@/lib/utils';

type TenantAccessibilityValue = {
  largeText: boolean;
  setLargeText: (value: boolean) => void;
  readAloudAvailable: boolean;
  setReadAloudAvailable: (value: boolean) => void;
};

export const TENANT_READ_ALOUD_TARGET_ID = 'tenant-read-aloud-control';

/** Extra reading aids, remembered on this device: comfortable spacing (WCAG 1.4.12,
 * helpful with dyslexia), a reading guide that follows the pointer/focus, no motion,
 * a high-legibility typeface (Atkinson Hyperlegible Next, made by the Braille
 * Institute for low vision; OFL, served from this site) and a focus mode that hides
 * secondary content (attention: ADHD). */
type ReadingAid = 'spacing' | 'ruler' | 'still' | 'legible' | 'focus' | 'pictos' | 'links' | 'cursor' | 'targets';
const AIDS: ReadingAid[] = ['spacing', 'ruler', 'still', 'legible', 'focus', 'pictos', 'links', 'cursor', 'targets'];
const AID_CLASS: Record<ReadingAid, string> = {
  spacing: 'a11y-spacing', ruler: 'a11y-ruler', still: 'a11y-still', legible: 'a11y-legible', focus: 'a11y-focus', pictos: 'a11y-pictos',
  links: 'a11y-links', cursor: 'a11y-cursor', targets: 'a11y-targets',
};

/** The whole page, not only this block: when the assistant is embedded in an organization's
 * page, its choices are told to that page (and to the chat bubble) so they can follow them.
 * Only on/off values travel: no content, identity or conversation. */
export const PAGE_A11Y_MESSAGE = 'chatboc:a11y';
export const PAGE_A11Y_OPEN_MESSAGE = 'chatboc:a11y-open';
export type BubblePlace = 'right' | 'left' | 'hidden';
export type PageA11yState = { largeText: boolean; highContrast: boolean; bubble: BubblePlace } & Record<ReadingAid, boolean>;
const BUBBLE_KEY = 'chatboc.a11y.bubble';
const BUBBLE_CLASS: Record<BubblePlace, string | null> = { right: null, left: 'a11y-bubble-left', hidden: 'a11y-bubble-hidden' };
const readBubble = (): BubblePlace => {
  try {
    const saved = window.localStorage.getItem(BUBBLE_KEY);
    return saved === 'left' || saved === 'hidden' ? saved : 'right';
  } catch { return 'right'; }
};
/** Alt + Shift + A. Never Ctrl + U (it opens the page source) nor a bare Alt + letter (browser menus). */
export const isAccessibilityShortcut = (event: KeyboardEvent) =>
  event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey && event.code === 'KeyA';
const AID_EVENT = 'chatboc:a11y-aid';
const aidKey = (aid: ReadingAid) => `chatboc.a11y.${aid}`;
const readAid = (aid: ReadingAid) => {
  try { return window.localStorage.getItem(aidKey(aid)) === '1'; } catch { return false; }
};
const writeAid = (aid: ReadingAid, on: boolean) => {
  document.documentElement.classList.toggle(AID_CLASS[aid], on);
  try { window.localStorage.setItem(aidKey(aid), on ? '1' : '0'); } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent(AID_EVENT, { detail: { aid, on } }));
};

function useReadingAid(aid: ReadingAid) {
  const [on, setOn] = useState(() => (typeof window === 'undefined' ? false : readAid(aid)));
  useEffect(() => {
    document.documentElement.classList.toggle(AID_CLASS[aid], on);
  }, [aid, on]);
  useEffect(() => {
    const sync = (event: Event) => {
      const detail = (event as CustomEvent<{ aid: ReadingAid; on: boolean }>).detail;
      if (detail?.aid === aid) setOn(detail.on);
    };
    window.addEventListener(AID_EVENT, sync);
    return () => window.removeEventListener(AID_EVENT, sync);
  }, [aid]);
  const set = useCallback((value: boolean) => { setOn(value); writeAid(aid, value); }, [aid]);
  return [on, set] as const;
}

function ReadingRuler() {
  const [y, setY] = useState<number | null>(null);
  useEffect(() => {
    const move = (event: PointerEvent) => setY(event.clientY);
    const focus = (event: FocusEvent) => {
      const rect = (event.target as HTMLElement | null)?.getBoundingClientRect?.();
      if (rect) setY(rect.top + rect.height / 2);
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('focusin', focus);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('focusin', focus); };
  }, []);
  if (y === null) return null;
  return <div aria-hidden="true" className="a11y-reading-ruler" style={{ top: Math.max(0, y - 24) }} />;
}

const TenantAccessibilityContext = createContext<TenantAccessibilityValue | null>(null);

export function TenantAccessibilityProvider({ children }: { children: ReactNode }) {
  const [largeText, setLargeTextState] = useState(readInstitutionalLargeText);
  const [readAloudAvailable, setReadAloudAvailable] = useState(false);
  const setLargeText = useCallback((value: boolean) => {
    rememberInstitutionalLargeText(value);
    setLargeTextState(value);
  }, []);
  const value = useMemo(
    () => ({ largeText, setLargeText, readAloudAvailable, setReadAloudAvailable }),
    [largeText, readAloudAvailable, setLargeText],
  );
  return (
    <TenantAccessibilityContext.Provider value={value}>
      {children}
    </TenantAccessibilityContext.Provider>
  );
}

export const useTenantAccessibility = () => useContext(TenantAccessibilityContext);

const AID_BUTTON_CLASS = 'inline-flex min-h-11 w-full flex-col items-center justify-center gap-1 rounded-lg border border-border bg-background px-2 py-2 text-center text-xs font-semibold leading-tight min-[641px]:flex-row min-[641px]:gap-2 min-[641px]:px-4 min-[641px]:text-sm text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 aria-pressed:border-2 aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-bold';

function AidButton({ state, icon: Icon, label }: { state: ReturnType<typeof useReadingAid>; icon: typeof Eye; label: string }) {
  const [on, setOn] = state;
  return (
    <button type="button" className={AID_BUTTON_CLASS} aria-pressed={on} onClick={() => setOn(!on)}>
      {on ? <Check className="h-5 w-5" aria-hidden="true" /> : <Icon className="h-5 w-5" aria-hidden="true" />}
      {label}
    </button>
  );
}

type Profile = { id: string; label: string; hint: string; largeText?: boolean; highContrast?: boolean; aids: ReadingAid[] };
/** Quick starting points; each one only turns aids on, and every aid can still be changed. */
const PROFILES: Profile[] = [
  { id: 'low-vision', label: 'Baja visión', hint: 'Letra grande, alto contraste y letra clara', largeText: true, highContrast: true, aids: ['legible'] },
  { id: 'screen-reader', label: 'Lector de pantalla', hint: 'Sin animaciones ni contenido secundario', aids: ['still', 'focus'] },
  { id: 'dyslexia', label: 'Dislexia', hint: 'Letra clara, espaciado y guía de lectura', aids: ['legible', 'spacing', 'ruler'] },
  { id: 'attention', label: 'Concentración (TDAH)', hint: 'Solo lo importante y sin animaciones', aids: ['focus', 'still'] },
  { id: 'understanding', label: 'Comprensión', hint: 'Pictogramas en las opciones, letra clara y espaciado', aids: ['pictos', 'legible', 'spacing'] },
  { id: 'deaf', label: 'Persona sorda o hipoacúsica', hint: 'Todo por escrito y con pictogramas; nada depende del audio', aids: ['pictos', 'legible'] },
  { id: 'autism', label: 'Autismo (TEA)', hint: 'Sin animaciones, solo lo importante y con pictogramas', aids: ['still', 'focus', 'pictos'] },
  { id: 'motor', label: 'Movilidad reducida', hint: 'Letra y botones más grandes, sin animaciones; dictá y se envía solo', largeText: true, aids: ['still', 'targets'] },
];
const PANEL_KEY = 'chatboc.a11y.panel';

export function TenantAccessibilityBar({ className }: { className?: string }) {
  const tenantAccessibility = useTenantAccessibility();
  const [preferences, setPreferences] = useState<Prefs>(readAccessibilityPrefs);
  const [open, setOpen] = useState(() => {
    try { return window.localStorage.getItem(PANEL_KEY) === '1'; } catch { return false; }
  });
  const [notice, setNotice] = useState('');
  const spacing = useReadingAid('spacing');
  const ruler = useReadingAid('ruler');
  const still = useReadingAid('still');
  const legible = useReadingAid('legible');
  const focus = useReadingAid('focus');
  const pictos = useReadingAid('pictos');
  const links = useReadingAid('links');
  const cursor = useReadingAid('cursor');
  const targets = useReadingAid('targets');
  const aids: Record<ReadingAid, ReturnType<typeof useReadingAid>> = { spacing, ruler, still, legible, focus, pictos, links, cursor, targets };
  const panelId = 'tenant-accessibility-panel';
  const toggleRef = useRef<HTMLButtonElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const [bubble, setBubbleState] = useState<BubblePlace>(() => (typeof window === 'undefined' ? 'right' : readBubble()));
  const [outOfView, setOutOfView] = useState(false);
  const embedded = typeof window !== 'undefined' && window.parent !== window;
  const largeTextOn = Boolean(tenantAccessibility?.largeText);
  const aidValues = AIDS.map((aid) => aids[aid][0]);

  // The whole page follows: a class on the document here, and a message to the page that embeds this one.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('a11y-large-text', largeTextOn);
    for (const place of ['left', 'hidden'] as const) root.classList.toggle(BUBBLE_CLASS[place]!, bubble === place);
    if (!embedded) return;
    const state = { largeText: largeTextOn, highContrast: preferences.highContrast, bubble } as PageA11yState;
    AIDS.forEach((aid, index) => { state[aid] = aidValues[index]; });
    window.parent.postMessage({ type: PAGE_A11Y_MESSAGE, state }, '*');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [largeTextOn, preferences.highContrast, bubble, embedded, ...aidValues]);

  const openPanel = useCallback(() => {
    setOpen(true);
    try { window.localStorage.setItem(PANEL_KEY, '1'); } catch { /* private mode */ }
    sectionRef.current?.scrollIntoView?.({ block: 'start', behavior: 'auto' });
    window.setTimeout(() => toggleRef.current?.focus(), 0);
  }, []);

  // A fixed way in: the keyboard shortcut anywhere on the page, and a request from the page that embeds this one.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isAccessibilityShortcut(event)) { event.preventDefault(); openPanel(); }
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source === window.parent && (event.data as { type?: string } | null)?.type === PAGE_A11Y_OPEN_MESSAGE) openPanel();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('message', onMessage);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('message', onMessage); };
  }, [openPanel]);

  // The floating button appears only when this block has scrolled out of sight.
  useEffect(() => {
    const element = sectionRef.current;
    if (!element || embedded || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(([entry]) => setOutOfView(!entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, [embedded]);

  // The bubble options only make sense where there is a bubble: a page that embeds this assistant
  // next to the chat widget, or a page of the platform that shows the floating chat.
  const [bubbleHere, setBubbleHere] = useState(embedded);
  useEffect(() => {
    if (embedded) return undefined;
    const look = () => setBubbleHere(Boolean(document.querySelector('.chatboc-container.fixed, #chatboc-widget-root')));
    look();
    const timer = window.setTimeout(look, 2500);
    return () => window.clearTimeout(timer);
  }, [embedded, open]);

  const setBubble = (place: BubblePlace) => {
    setBubbleState(place);
    try { window.localStorage.setItem(BUBBLE_KEY, place); } catch { /* private mode */ }
    setNotice(place === 'hidden' ? 'Se ocultó la burbuja del chat. Podés volver a mostrarla desde acá.'
      : `La burbuja del chat queda a la ${place === 'left' ? 'izquierda' : 'derecha'}.`);
  };

  useEffect(() => {
    const synchronize = (event: Event) => {
      const next = (event as CustomEvent<Prefs>).detail;
      if (next) setPreferences(next);
    };
    window.addEventListener(ACCESSIBILITY_EVENT, synchronize as EventListener);
    return () => window.removeEventListener(ACCESSIBILITY_EVENT, synchronize as EventListener);
  }, []);

  if (!tenantAccessibility) return null;

  const setHighContrast = (value: boolean) => {
    const next = { ...preferences, highContrast: value };
    setPreferences(next);
    persistAccessibilityPrefs(next);
    window.dispatchEvent(new CustomEvent<AccessibilityPreferenceIntent>(ACCESSIBILITY_INTENT_EVENT, {
      detail: { key: 'highContrast', value },
    }));
  };

  const toggleOpen = () => {
    const value = !open;
    setOpen(value);
    try { window.localStorage.setItem(PANEL_KEY, value ? '1' : '0'); } catch { /* private mode */ }
  };

  // A profile is a switch: it sets exactly its aids (others off), and pressing it
  // again turns everything off. Profiles used to add up and never turn off (TDF, 9/12).
  const profileActive = (profile: Profile) =>
    tenantAccessibility.largeText === Boolean(profile.largeText)
    && preferences.highContrast === Boolean(profile.highContrast)
    && AIDS.every((aid) => aids[aid][0] === profile.aids.includes(aid));

  const applyProfile = (profile: Profile) => {
    if (profileActive(profile)) {
      reset(`Perfil ${profile.label} desactivado. Se quitaron sus ayudas.`);
      return;
    }
    tenantAccessibility.setLargeText(Boolean(profile.largeText));
    if (preferences.highContrast !== Boolean(profile.highContrast)) setHighContrast(Boolean(profile.highContrast));
    for (const aid of AIDS) aids[aid][1](profile.aids.includes(aid));
    setNotice(`Perfil ${profile.label} activado: ${profile.hint.toLowerCase()}. Tocalo de nuevo para desactivarlo.`);
  };

  function reset(message = 'Se quitaron todas las ayudas de lectura.') {
    tenantAccessibility.setLargeText(false);
    if (preferences.highContrast) setHighContrast(false);
    for (const aid of AIDS) aids[aid][1](false);
    if (bubble !== 'right') setBubble('right');
    setNotice(message);
  }

  // Esc closes the panel and gives the focus back to its button.
  const onPanelKey = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    setOpen(false);
    try { window.localStorage.setItem(PANEL_KEY, '0'); } catch { /* private mode */ }
    toggleRef.current?.focus();
  };

  const startReading = () => {
    const target = document.getElementById(TENANT_READ_ALOUD_TARGET_ID);
    const control = target?.querySelector<HTMLButtonElement>('button');
    if (!control) return;
    target.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
    control.click();
    control.focus({ preventScroll: true });
  };

  const active = [tenantAccessibility.largeText, preferences.highContrast, bubble !== 'right', ...AIDS.map((aid) => aids[aid][0])].filter(Boolean).length;

  return (
    <section
      ref={sectionRef}
      className={cn('tenant-accessibility-bar scroll-mt-4 border-y border-border/80 py-3', className)}
      aria-label="Accesibilidad"
      onKeyDown={onPanelKey}
    >
      {/* One control before the content (screen-reader review, TDF): the aids open on demand. */}
      <button
        type="button"
        className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-left text-sm font-semibold text-foreground [overflow-wrap:normal] hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:inline-flex sm:w-auto"
        ref={toggleRef}
        aria-expanded={open}
        aria-controls={panelId}
        aria-keyshortcuts="Alt+Shift+A"
        onClick={toggleOpen}
      >
        <Accessibility className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="shrink-0">Accesibilidad</span>
        <span className="min-w-0 flex-1 font-normal text-muted-foreground">
          {active > 0 ? `· ${active} ${active === 1 ? 'ayuda activa' : 'ayudas activas'}` : '· letra, contraste, lectura y perfiles'}
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden="true" />
      </button>
      <div id={panelId} hidden={!open} className="mt-3 space-y-4">
        <div role="group" aria-labelledby={`${panelId}-profiles`}>
          <p id={`${panelId}-profiles`} className="mb-2 text-sm font-semibold text-foreground">Perfiles rápidos</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {PROFILES.map((profile) => (
              <button
                key={profile.id}
                type="button"
                className="flex min-h-11 flex-col items-start rounded-lg border border-border bg-background px-3 py-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 aria-pressed:border-2 aria-pressed:border-primary aria-pressed:bg-primary/10"
                aria-describedby={`${panelId}-${profile.id}`}
                aria-pressed={profileActive(profile)}
                onClick={() => applyProfile(profile)}
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  {profileActive(profile) ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
                  {profile.label}
                  {profileActive(profile) ? <span className="font-normal text-muted-foreground">· activo</span> : null}
                </span>
                <span id={`${panelId}-${profile.id}`} className="text-xs text-muted-foreground">{profile.hint}</span>
              </button>
            ))}
          </div>
        </div>
        <div role="group" aria-labelledby={`${panelId}-aids`}>
          <p id={`${panelId}-aids`} className="mb-2 text-sm font-semibold text-foreground">Ajustes</p>
          <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-2">
            <button type="button" className={AID_BUTTON_CLASS} aria-pressed={tenantAccessibility.largeText}
              onClick={() => tenantAccessibility.setLargeText(!tenantAccessibility.largeText)}>
              {tenantAccessibility.largeText ? <Check className="h-5 w-5" aria-hidden="true" /> : <Type className="h-5 w-5" aria-hidden="true" />}
              Letra grande
            </button>
            <button type="button" className={AID_BUTTON_CLASS} aria-pressed={preferences.highContrast}
              onClick={() => setHighContrast(!preferences.highContrast)}>
              {preferences.highContrast ? <Check className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
              Alto contraste
            </button>
            <AidButton state={aids.legible} icon={BookOpenText} label="Letra clara" />
            <AidButton state={aids.spacing} icon={Rows3} label="Espaciado cómodo" />
            <AidButton state={aids.ruler} icon={Ruler} label="Guía de lectura" />
            <AidButton state={aids.focus} icon={Focus} label="Modo concentración" />
            <AidButton state={aids.pictos} icon={Shapes} label="Pictogramas" />
            <AidButton state={aids.still} icon={PauseCircle} label="Sin animaciones" />
            <AidButton state={aids.links} icon={Link2} label="Resaltar enlaces" />
            <AidButton state={aids.cursor} icon={MousePointer2} label="Cursor grande" />
            <AidButton state={aids.targets} icon={RectangleHorizontal} label="Botones grandes" />
            {tenantAccessibility.readAloudAvailable ? (
              <button type="button" className={AID_BUTTON_CLASS} aria-controls={TENANT_READ_ALOUD_TARGET_ID} onClick={startReading}>
                <Volume2 className="h-5 w-5" aria-hidden="true" />
                Leer en voz alta
              </button>
            ) : null}
            {active > 0 ? (
              <button type="button" className={AID_BUTTON_CLASS} onClick={() => reset()}>
                <RotateCcw className="h-5 w-5" aria-hidden="true" />
                Restablecer
              </button>
            ) : null}
          </div>
        </div>
        <div role="group" aria-labelledby={`${panelId}-bubble`} hidden={!bubbleHere && bubble === 'right'}>
          <p id={`${panelId}-bubble`} className="mb-2 text-sm font-semibold text-foreground">Burbuja del chat</p>
          <div className="grid grid-cols-3 gap-2 sm:max-w-md">
            {([['right', 'A la derecha'], ['left', 'A la izquierda'], ['hidden', 'Oculta']] as const).map(([place, label]) => (
              <button key={place} type="button" className={AID_BUTTON_CLASS} aria-pressed={bubble === place} onClick={() => setBubble(place)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Atajo de teclado: <kbd className="rounded border border-border px-1">Alt</kbd> + <kbd className="rounded border border-border px-1">Mayús</kbd> + <kbd className="rounded border border-border px-1">A</kbd> abre este panel desde cualquier parte. <kbd className="rounded border border-border px-1">Esc</kbd> lo cierra.
        </p>
        <details className="rounded-lg border border-border bg-background px-3 py-2 text-sm">
          <summary className="cursor-pointer font-semibold text-foreground">Accesibilidad de este sitio</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            <li>Se usa completo con teclado: Tab para avanzar, Enter para elegir y Esc para cerrar.</li>
            <li>Funciona con lectores de pantalla (TalkBack, VoiceOver, NVDA) y con el zoom del navegador.</li>
            <li>Podés escribir o dictar la consulta, y leer o escuchar cada respuesta.</li>
            <li>Los ajustes quedan guardados solo en este dispositivo.</li>
          </ul>
          <p className="mt-2 text-muted-foreground">Si algo no te resulta accesible, contalo por el canal de contacto de esta organización: se corrige.</p>
        </details>
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{notice}</p>
        {pictos[0] ? (
          <p className="text-xs text-muted-foreground">
            <a href={PICTOGRAM_CREDIT.href} target="_blank" rel="noopener noreferrer" className="underline">
              {PICTOGRAM_CREDIT.text}<span className="sr-only"> (se abre en una pestaña nueva)</span>
            </a>
          </p>
        ) : null}
      </div>
      {aids.ruler[0] ? <ReadingRuler /> : null}
      {outOfView && !embedded ? (
        <button type="button" className="tenant-accessibility-fab" onClick={openPanel} aria-keyshortcuts="Alt+Shift+A">
          <Accessibility className="h-5 w-5" aria-hidden="true" />
          <span>Accesibilidad</span>
        </button>
      ) : null}
    </section>
  );
}
