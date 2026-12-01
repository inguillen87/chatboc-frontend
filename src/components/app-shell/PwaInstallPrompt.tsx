import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, X } from "lucide-react";
import { useLocation } from "react-router-dom";

import {
  getMobileNavigationServerSnapshot,
  getMobileNavigationSnapshot,
  subscribeToMobileNavigation,
} from "@/components/app-shell/mobileNavigationOverlay";
import { Button } from "@/components/ui/button";
import { safeLocalStorage } from "@/utils/safeLocalStorage";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

const DISMISSED_KEY = "chatboc_pwa_install_dismissed_at";
const DISMISS_DAYS = 14;

function recentlyDismissed() {
  const raw = safeLocalStorage.getItem(DISMISSED_KEY);
  const dismissedAt = raw ? Number(raw) : 0;
  if (!Number.isFinite(dismissedAt) || dismissedAt <= 0) return false;
  return Date.now() - dismissedAt < DISMISS_DAYS * 24 * 60 * 60 * 1000;
}

function isStandaloneDisplay() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /iP(hone|ad|od)/.test(ua) && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

/** The organization's own app name when installing from its pages (white label). */
function installTitle() {
  if (typeof document === "undefined") return "Chatboc";
  const name = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')?.content?.trim();
  return name || "Chatboc";
}

export function PwaInstallPrompt() {
  const { pathname } = useLocation();
  const suppressOnPresentationRoute = pathname === "/demo" || pathname.startsWith("/demo/");
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(isStandaloneDisplay);
  const [dismissed, setDismissed] = useState(recentlyDismissed);
  const mobileNavigationOpen = useSyncExternalStore(
    subscribeToMobileNavigation,
    getMobileNavigationSnapshot,
    getMobileNavigationServerSnapshot,
  );

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      if (suppressOnPresentationRoute || recentlyDismissed() || isStandaloneDisplay()) return;
      setInstallEvent(event as BeforeInstallPromptEvent);
      setDismissed(false);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setInstallEvent(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, [suppressOnPresentationRoute]);

  const organizationPage = pathname.startsWith("/t/");
  const iosGuide = organizationPage && !installEvent && isIosSafari();
  if (
    suppressOnPresentationRoute ||
    (!installEvent && !iosGuide) ||
    dismissed ||
    isInstalled ||
    mobileNavigationOpen
  ) {
    return null;
  }

  const dismiss = () => {
    safeLocalStorage.setItem(DISMISSED_KEY, String(Date.now()));
    setDismissed(true);
  };

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === "accepted") {
      setIsInstalled(true);
      setInstallEvent(null);
      return;
    }
    dismiss();
  };

  return (
    <aside className="chatboc-pwa-install" aria-labelledby="chatboc-pwa-install-title">
      <div className="min-w-0">
        <p id="chatboc-pwa-install-title" className="text-base font-semibold text-foreground">
          Instalar {installTitle()} en tu celular
        </p>
        <p className="text-sm leading-5 text-muted-foreground">
          {iosGuide
            ? "Tocá Compartir y después «Agregar a inicio». Queda como una app, en pantalla completa."
            : "Acceso rápido desde la pantalla de inicio, en pantalla completa."}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {!iosGuide ? (
          <Button size="sm" className="h-11 rounded-[8px] gap-2 text-base" onClick={() => void install()}>
            <Download className="h-5 w-5" aria-hidden="true" />
            Instalar
          </Button>
        ) : null}
        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] border border-border/70 text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          onClick={dismiss}
          aria-label="Cerrar aviso de instalación"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
