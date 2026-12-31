import React from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import { useMovimientoReducido } from "@/hooks/useMovimientoReducido";
import { X } from "lucide-react";
import { useLocation } from "react-router-dom";

import { CHATBOC_AGENT_AVATAR } from "@/utils/brandAssets";

type GuideSection = {
  id: string;
  title: string;
  copy: string;
  element: HTMLElement;
  index: number;
  total: number;
};

const SESSION_DISMISSED_KEY = "chatboc_scroll_guide_dismissed";

/** What the robot says before each section's title: short, warm and different every time. */
export const GUIDE_LEADS = [
  "¡Hola! Te acompaño en el recorrido 👋",
  "Mirá esto 👀",
  "Acá viene lo bueno ✨",
  "Esto te va a ahorrar tiempo ⏱️",
  "¿Viste qué fácil? 😉",
  "Mi parte favorita 💙",
  "Un dato que suma 💡",
  "Ya casi terminamos 🚀",
];
export const guideLead = (index: number) => GUIDE_LEADS[index % GUIDE_LEADS.length];

const GUIDE_HEADING_SELECTOR = [
  "main [data-guide-title]",
  "main section h1",
  "main section h2",
  "main section h3",
  "main h1",
  "main h2",
].join(", ");

const GUIDE_SECTION_SELECTOR =
  "[data-guide-section], section, article, [role='region'], .container";

const HERO_SECTION_SELECTOR = "[data-chatboc-hero]";

const PUBLIC_GUIDE_EXACT_PATHS = new Set([
  "/",
  "/educacion",
  "/chatpos",
  "/chatcrm",
  "/opinar",
  "/documentacion",
  "/faqs",
  "/encuestas",
]);

const PUBLIC_GUIDE_PREFIXES = ["/encuestas/"];

function normalizeText(value: string | null | undefined) {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function truncateText(value: string, maxLength = 136) {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 3).trim()}...`;
}

type Caja = { left: number; right: number; top: number; bottom: number; width: number; height: number };

/** Two boxes on screen touch each other (a box with no size touches nothing). */
export function seSuperponen(a: Caja, b: Caja) {
  if (a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) return false;
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

export function shouldShowGuideForPath(pathname: string) {
  const normalizedPath = pathname.toLowerCase();
  if (PUBLIC_GUIDE_EXACT_PATHS.has(normalizedPath)) return true;
  return PUBLIC_GUIDE_PREFIXES.some((prefix) => normalizedPath.startsWith(prefix));
}

function getSectionCopy(scope: HTMLElement, heading: HTMLElement) {
  const explicitCopy = scope.querySelector<HTMLElement>("[data-guide-copy]");
  if (explicitCopy) {
    return truncateText(
      normalizeText(explicitCopy.getAttribute("data-guide-copy") || explicitCopy.textContent)
    );
  }

  const paragraphs = Array.from(scope.querySelectorAll<HTMLElement>("p"));
  const headingText = normalizeText(heading.textContent);
  const paragraph = paragraphs.find((node) => {
    const text = normalizeText(node.textContent);
    // Live status lines and demo screens are not the section's explanation.
    if (node.closest('[role="status"], [aria-live], [aria-hidden="true"], [data-hero-phone], .chatboc-phone-demo')) return false;
    if (/conexi[oó]n disponible|cargando|se intentar[aá]/i.test(text)) return false;
    return text.length > 32 && text !== headingText && !text.includes(headingText);
  });

  return truncateText(normalizeText(paragraph?.textContent));
}

function collectGuideSections(): GuideSection[] {
  if (typeof document === "undefined") return [];

  const headings = Array.from(
    document.querySelectorAll<HTMLElement>(GUIDE_HEADING_SELECTOR)
  );
  const seenScopes = new Set<HTMLElement>();
  const collected: Omit<GuideSection, "index" | "total">[] = [];

  headings.forEach((heading, headingIndex) => {
    const title = normalizeText(
      heading.getAttribute("data-guide-title") || heading.textContent
    );
    if (title.length < 3) return;

    const scope =
      heading.closest<HTMLElement>(GUIDE_SECTION_SELECTOR) ||
      heading.parentElement ||
      heading;
    if (seenScopes.has(scope)) return;
    seenScopes.add(scope);

    collected.push({
      id: heading.id || `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${headingIndex}`,
      title: truncateText(title, 72),
      copy: getSectionCopy(scope, heading),
      element: scope,
    });
  });

  const visible = collected.filter((section) => {
    const rect = section.element.getBoundingClientRect();
    const styles = window.getComputedStyle(section.element);
    return rect.height > 80 && styles.display !== "none" && styles.visibility !== "hidden";
  });

  const limited = visible.slice(0, 12);
  return limited.map((section, index) => ({
    ...section,
    index,
    total: limited.length,
  }));
}

export default function ScrollMascotGuide() {
  const location = useLocation();
  const prefersReducedMotion = useMovimientoReducido();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const springX = useSpring(pointerX, { stiffness: 170, damping: 18, mass: 0.42 });
  const springY = useSpring(pointerY, { stiffness: 170, damping: 18, mass: 0.42 });
  const rotateY = useTransform(springX, [-1, 1], [10, -10]);
  const rotateX = useTransform(springY, [-1, 1], [-8, 8]);
  const [sections, setSections] = React.useState<GuideSection[]>([]);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [guideTop, setGuideTop] = React.useState(150);
  const [expanded, setExpanded] = React.useState(false);
  const [isWinking, setIsWinking] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(() => {
    if (typeof sessionStorage === "undefined") return false;
    return sessionStorage.getItem(SESSION_DISMISSED_KEY) === "1";
  });
  const [isPastHero, setIsPastHero] = React.useState(false);
  const [walking, setWalking] = React.useState<"up" | "down" | null>(null);
  const [hello, setHello] = React.useState(false);
  const [aside, setAside] = React.useState(false);
  const rootRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (prefersReducedMotion) return undefined;
    let lastY = window.scrollY;
    let stopTimer = 0;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - lastY) < 2) return;
      setWalking(y > lastY ? "down" : "up");
      lastY = y;
      window.clearTimeout(stopTimer);
      stopTimer = window.setTimeout(() => setWalking(null), 360);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.clearTimeout(stopTimer); window.removeEventListener("scroll", onScroll); };
  }, [prefersReducedMotion]);

  const routeAllowsGuide = shouldShowGuideForPath(location.pathname);

  React.useEffect(() => {
    setDismissed(sessionStorage.getItem(SESSION_DISMISSED_KEY) === "1");
  }, [location.pathname]);

  React.useEffect(() => {
    if (!routeAllowsGuide || dismissed) {
      setIsPastHero(false);
      setExpanded(false);
      return;
    }

    let animationFrame = 0;

    const updateVisibility = () => {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(() => {
        const hero = document.querySelector<HTMLElement>(HERO_SECTION_SELECTOR);
        const isVisible = hero
          ? hero.getBoundingClientRect().bottom < window.innerHeight * 0.22
          : window.scrollY > Math.max(560, window.innerHeight * 0.86);

        setIsPastHero(isVisible);
        if (!isVisible) {
          setExpanded(false);
        }
      });
    };

    updateVisibility();
    window.addEventListener("scroll", updateVisibility, { passive: true });
    window.addEventListener("resize", updateVisibility);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("scroll", updateVisibility);
      window.removeEventListener("resize", updateVisibility);
    };
  }, [dismissed, location.pathname, routeAllowsGuide]);

  React.useEffect(() => {
    if (!routeAllowsGuide || dismissed) {
      setSections([]);
      return;
    }

    let refreshTimer = window.setTimeout(() => {
      setSections(collectGuideSections());
    }, 80);

    const refresh = () => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        setSections(collectGuideSections());
      }, 120);
    };

    refresh();
    const main = document.querySelector("main");
    const observer = main ? new MutationObserver(refresh) : null;
    observer?.observe(main as HTMLElement, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    window.addEventListener("load", refresh);
    window.addEventListener("resize", refresh);

    return () => {
      window.clearTimeout(refreshTimer);
      observer?.disconnect();
      window.removeEventListener("load", refresh);
      window.removeEventListener("resize", refresh);
    };
  }, [dismissed, location.pathname, routeAllowsGuide]);

  React.useEffect(() => {
    if (!sections.length) return;

    let animationFrame = 0;

    const updatePosition = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      const minTop = Math.min(
        Math.max(250, window.innerHeight * 0.34),
        window.innerHeight - 210
      );
      const maxTop = Math.max(minTop, window.innerHeight - 190);
      setGuideTop(Math.round(minTop + (maxTop - minTop) * scrollProgress));

      const anchorY = window.innerHeight * 0.38;
      let nextIndex = activeIndex;
      let bestDistance = Number.POSITIVE_INFINITY;

      sections.forEach((section, index) => {
        const rect = section.element.getBoundingClientRect();
        const isVisible = rect.bottom > 80 && rect.top < window.innerHeight - 80;
        if (!isVisible) return;

        const distance = Math.abs(rect.top - anchorY);
        if (distance < bestDistance) {
          bestDistance = distance;
          nextIndex = index;
        }
      });

      if (bestDistance === Number.POSITIVE_INFINITY) {
        const firstBelow = sections.findIndex(
          (section) => section.element.getBoundingClientRect().top > anchorY
        );
        nextIndex = firstBelow === -1 ? sections.length - 1 : Math.max(0, firstBelow - 1);
      }

      setActiveIndex((current) => (current === nextIndex ? current : nextIndex));
    };

    const onScrollOrResize = () => {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(updatePosition);
    };

    updatePosition();
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [activeIndex, sections]);

  React.useEffect(() => {
    if (!sections.length || !isPastHero) return;

    const isMobileViewport = window.matchMedia("(max-width: 768px)").matches;
    // The bubble opens for a moment on each new section and folds back, so it never covers the page for long
    // (a bit longer on wide screens, where there is room to read it).
    setExpanded(true);
    setIsWinking(true);
    setHello(true);
    const winkTimer = window.setTimeout(() => setIsWinking(false), 720);
    const helloTimer = window.setTimeout(() => setHello(false), 950);
    const foldTimer = window.setTimeout(() => setExpanded(false), isMobileViewport ? 4200 : 7000);

    return () => {
      window.clearTimeout(winkTimer);
      window.clearTimeout(helloTimer);
      window.clearTimeout(foldTimer);
    };
  }, [activeIndex, isPastHero, sections.length]);

  // Using the page (a click or a tap outside the guide) folds the bubble so it never sits on top of what the person is doing.
  React.useEffect(() => {
    if (!expanded) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest?.(".chatboc-scroll-guide")) return;
      setExpanded(false);
    };
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [expanded]);

  // Using the page with the keyboard: when focus lands outside the guide the bubble folds, and if the mascot
  // itself sits on top of that element it steps aside until focus moves on. Nothing a person tabs to stays
  // hidden behind the guide (WCAG 2.4.11).
  React.useEffect(() => {
    const revisar = () => {
      const root = rootRef.current;
      const foco = document.activeElement as HTMLElement | null;
      if (!root || !foco || foco === document.body || root.contains(foco)) { setAside(false); return; }
      let conTeclado = true;
      try { conTeclado = foco.matches(":focus-visible"); } catch { conTeclado = true; }
      if (!conTeclado) { setAside(false); return; }
      const avatar = root.querySelector(".chatboc-scroll-guide__avatar-button");
      setAside(Boolean(avatar && seSuperponen(foco.getBoundingClientRect(), avatar.getBoundingClientRect())));
    };
    let pendiente = 0;
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as Element | null;
      if (target?.closest?.(".chatboc-scroll-guide")) { setAside(false); return; }
      setExpanded(false);
      revisar();
      // the page scrolls the new stop into view and the guide follows the scroll: look again once both settle
      window.clearTimeout(pendiente);
      pendiente = window.setTimeout(revisar, 650);
    };
    document.addEventListener("focusin", onFocusIn);
    window.addEventListener("scroll", revisar, { passive: true });
    window.addEventListener("resize", revisar);
    return () => {
      window.clearTimeout(pendiente);
      document.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("scroll", revisar);
      window.removeEventListener("resize", revisar);
    };
  }, []);

  if (!routeAllowsGuide || dismissed || sections.length < 1 || !isPastHero) return null;

  const current = sections[Math.min(activeIndex, sections.length - 1)];
  const rootClassName = [
    "chatboc-scroll-guide",
    expanded ? "chatboc-scroll-guide--expanded" : "chatboc-scroll-guide--compact",
    isWinking ? "chatboc-scroll-guide--wink" : "",
    walking ? `chatboc-scroll-guide--walking chatboc-scroll-guide--${walking}` : "",
    hello ? "chatboc-scroll-guide--hello" : "",
    aside ? "chatboc-scroll-guide--aside" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const handleDismiss = () => {
    sessionStorage.setItem(SESSION_DISMISSED_KEY, "1");
    setDismissed(true);
  };

  const resetPointerDepth = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const handleAvatarPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (prefersReducedMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const nextX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    const nextY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    pointerX.set(Math.max(-1, Math.min(1, nextX)));
    pointerY.set(Math.max(-1, Math.min(1, nextY)));
  };

  return (
    <aside
      ref={rootRef}
      className={rootClassName}
      style={{ "--chatboc-guide-top": `${guideTop}px` } as React.CSSProperties}
      aria-label="Chatboc, guía del recorrido"
    >
      <div className="chatboc-scroll-guide__stage">
        <motion.button
          className="chatboc-scroll-guide__avatar-button"
          type="button"
          style={prefersReducedMotion ? undefined : { rotateX, rotateY }}
          onClick={() => setExpanded((value) => !value)}
          onPointerMove={handleAvatarPointerMove}
          onPointerLeave={resetPointerDepth}
          onBlur={resetPointerDepth}
          aria-expanded={expanded}
          aria-label={expanded ? "Ocultar la guía" : "Mostrar la guía"}
        >
          <span className="chatboc-scroll-guide__back-glow" aria-hidden="true" />
          <span className="chatboc-scroll-guide__rim-light" aria-hidden="true" />
          <span
            className="chatboc-scroll-guide__spark chatboc-scroll-guide__spark--one"
            aria-hidden="true"
          />
          <span
            className="chatboc-scroll-guide__spark chatboc-scroll-guide__spark--two"
            aria-hidden="true"
          />
          <span className="chatboc-scroll-guide__shine" aria-hidden="true" />
          <img
            className="chatboc-scroll-guide__avatar"
            src={CHATBOC_AGENT_AVATAR}
            alt=""
            loading="lazy"
          />
          <span className="chatboc-scroll-guide__wink" aria-hidden="true" />
          <span className="chatboc-scroll-guide__feet" aria-hidden="true">
            <span />
            <span />
          </span>
        </motion.button>

        <div className="chatboc-scroll-guide__bubble" aria-live="polite">
          <button
            className="chatboc-scroll-guide__dismiss"
            type="button"
            onClick={handleDismiss}
            aria-label="Cerrar la guía"
          >
            <X aria-hidden="true" size={14} />
          </button>
          <span className="chatboc-scroll-guide__lead">{guideLead(current.index)}</span>
          <strong className="chatboc-scroll-guide__title">{current.title}</strong>
          {current.copy ? (
            <p className="chatboc-scroll-guide__copy">{current.copy}</p>
          ) : null}
          <span className="chatboc-scroll-guide__footer">
            <span className="chatboc-scroll-guide__dots" aria-label={`Sección ${current.index + 1} de ${current.total}`}>
              {sections.map((section) => (
                <span key={section.id} className={section.index === current.index ? "is-active" : section.index < current.index ? "is-done" : ""} />
              ))}
            </span>
            {current.index + 1 < current.total ? (
              <button
                type="button"
                className="chatboc-scroll-guide__next"
                onClick={() => sections[current.index + 1]?.element.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" })}
              >
                Siguiente ›
              </button>
            ) : null}
          </span>
        </div>
      </div>
    </aside>
  );
}
