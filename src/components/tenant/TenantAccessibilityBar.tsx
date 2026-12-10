import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Accessibility, BookOpenText, Check, ChevronDown, Eye, Focus, PauseCircle, RotateCcw, Rows3, Ruler, Shapes, Type, Volume2 } from 'lucide-react';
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
type ReadingAid = 'spacing' | 'ruler' | 'still' | 'legible' | 'focus' | 'pictos';
const AIDS: ReadingAid[] = ['spacing', 'ruler', 'still', 'legible', 'focus', 'pictos'];
const AID_CLASS: Record<ReadingAid, string> = {
  spacing: 'a11y-spacing', ruler: 'a11y-ruler', still: 'a11y-still', legible: 'a11y-legible', focus: 'a11y-focus', pictos: 'a11y-pictos',
};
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
  { id: 'motor', label: 'Movilidad reducida', hint: 'Letra más grande y sin animaciones; dictá y se envía solo', largeText: true, aids: ['still'] },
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
  const aids: Record<ReadingAid, ReturnType<typeof useReadingAid>> = { spacing, ruler, still, legible, focus, pictos };
  const panelId = 'tenant-accessibility-panel';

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
    setNotice(message);
  }

  const startReading = () => {
    const target = document.getElementById(TENANT_READ_ALOUD_TARGET_ID);
    const control = target?.querySelector<HTMLButtonElement>('button');
    if (!control) return;
    target.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
    control.click();
    control.focus({ preventScroll: true });
  };

  const active = [tenantAccessibility.largeText, preferences.highContrast, ...AIDS.map((aid) => aids[aid][0])].filter(Boolean).length;

  return (
    <section
      className={cn('tenant-accessibility-bar border-y border-border/80 py-3', className)}
      aria-label="Accesibilidad"
    >
      {/* One control before the content (screen-reader review, TDF): the aids open on demand. */}
      <button
        type="button"
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggleOpen}
      >
        <Accessibility className="h-5 w-5" aria-hidden="true" />
        <span>Accesibilidad</span>
        <span className="font-normal text-muted-foreground">
          {active > 0 ? `· ${active} ${active === 1 ? 'ayuda activa' : 'ayudas activas'}` : '· letra, contraste, lectura y perfiles'}
        </span>
        <ChevronDown className={cn('h-4 w-4 transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden="true" />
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
    </section>
  );
}
