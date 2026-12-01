import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Eye, PauseCircle, Rows3, Ruler, Type, Volume2 } from 'lucide-react';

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
 * helpful with dyslexia), a reading guide that follows the pointer/focus, and no motion. */
type ReadingAid = 'spacing' | 'ruler' | 'still';
const AID_CLASS: Record<ReadingAid, string> = { spacing: 'a11y-spacing', ruler: 'a11y-ruler', still: 'a11y-still' };
const aidKey = (aid: ReadingAid) => `chatboc.a11y.${aid}`;
const readAid = (aid: ReadingAid) => {
  try { return window.localStorage.getItem(aidKey(aid)) === '1'; } catch { return false; }
};

function useReadingAid(aid: ReadingAid) {
  const [on, setOn] = useState(() => (typeof window === 'undefined' ? false : readAid(aid)));
  useEffect(() => {
    document.documentElement.classList.toggle(AID_CLASS[aid], on);
    try { window.localStorage.setItem(aidKey(aid), on ? '1' : '0'); } catch { /* private mode */ }
  }, [aid, on]);
  return [on, setOn] as const;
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

const AID_BUTTON_CLASS = 'inline-flex min-h-11 w-full flex-col items-center justify-center gap-1 rounded-lg border border-border bg-background px-2 py-2 text-center text-xs font-semibold leading-tight min-[641px]:flex-row min-[641px]:gap-2 min-[641px]:px-4 min-[641px]:text-sm text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 min-[641px]:w-auto';

function AidButton({ aid, icon: Icon, label }: { aid: ReadingAid; icon: typeof Eye; label: string }) {
  const [on, setOn] = useReadingAid(aid);
  return (
    <>
      <button type="button" className={AID_BUTTON_CLASS} aria-pressed={on} onClick={() => setOn(!on)}>
        <Icon className="h-5 w-5" aria-hidden="true" />
        {label}
      </button>
      {aid === 'ruler' && on ? <ReadingRuler /> : null}
    </>
  );
}

export function TenantAccessibilityBar({ className }: { className?: string }) {
  const tenantAccessibility = useTenantAccessibility();
  const [preferences, setPreferences] = useState<Prefs>(readAccessibilityPrefs);

  useEffect(() => {
    const synchronize = (event: Event) => {
      const next = (event as CustomEvent<Prefs>).detail;
      if (next) setPreferences(next);
    };
    window.addEventListener(ACCESSIBILITY_EVENT, synchronize as EventListener);
    return () => window.removeEventListener(ACCESSIBILITY_EVENT, synchronize as EventListener);
  }, []);

  if (!tenantAccessibility) return null;

  const toggleHighContrast = () => {
    const value = !preferences.highContrast;
    const next = { ...preferences, highContrast: value };
    setPreferences(next);
    persistAccessibilityPrefs(next);
    window.dispatchEvent(new CustomEvent<AccessibilityPreferenceIntent>(ACCESSIBILITY_INTENT_EVENT, {
      detail: { key: 'highContrast', value },
    }));
  };

  const startReading = () => {
    const target = document.getElementById(TENANT_READ_ALOUD_TARGET_ID);
    const control = target?.querySelector<HTMLButtonElement>('button');
    if (!control) return;
    target.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
    control.click();
    control.focus({ preventScroll: true });
  };

  return (
    <section
      className={cn(
        'tenant-accessibility-bar flex flex-col gap-2 border-y border-border/80 py-3 min-[641px]:flex-row min-[641px]:items-center min-[641px]:gap-3',
        className,
      )}
      aria-label="Accesibilidad"
    >
      <p className="shrink-0 text-sm font-semibold text-foreground">Accesibilidad</p>
      <div className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fit,minmax(0,1fr))] gap-2 min-[641px]:flex min-[641px]:flex-wrap">
        <button
          type="button"
          className="inline-flex min-h-11 w-full flex-col items-center justify-center gap-1 rounded-lg border border-border bg-background px-2 py-2 text-center text-xs font-semibold leading-tight min-[641px]:flex-row min-[641px]:gap-2 min-[641px]:px-4 min-[641px]:text-sm text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 min-[641px]:w-auto"
          aria-pressed={tenantAccessibility.largeText}
          onClick={() => tenantAccessibility.setLargeText(!tenantAccessibility.largeText)}
        >
          <Type className="h-5 w-5" aria-hidden="true" />
          Letra grande
        </button>
        <button
          type="button"
          className="inline-flex min-h-11 w-full flex-col items-center justify-center gap-1 rounded-lg border border-border bg-background px-2 py-2 text-center text-xs font-semibold leading-tight min-[641px]:flex-row min-[641px]:gap-2 min-[641px]:px-4 min-[641px]:text-sm text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 min-[641px]:w-auto"
          aria-pressed={preferences.highContrast}
          onClick={toggleHighContrast}
        >
          <Eye className="h-5 w-5" aria-hidden="true" />
          Alto contraste
        </button>
        <AidButton aid="spacing" icon={Rows3} label="Espaciado cómodo" />
        <AidButton aid="ruler" icon={Ruler} label="Guía de lectura" />
        <AidButton aid="still" icon={PauseCircle} label="Sin animaciones" />
        {tenantAccessibility.readAloudAvailable ? (
          <button
            type="button"
            className="inline-flex min-h-11 w-full flex-col items-center justify-center gap-1 rounded-lg border border-border bg-background px-2 py-2 text-center text-xs font-semibold leading-tight min-[641px]:flex-row min-[641px]:gap-2 min-[641px]:px-4 min-[641px]:text-sm text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 min-[641px]:w-auto"
            aria-controls={TENANT_READ_ALOUD_TARGET_ID}
            onClick={startReading}
          >
            <Volume2 className="h-5 w-5" aria-hidden="true" />
            Leer en voz alta
          </button>
        ) : null}
      </div>
    </section>
  );
}
