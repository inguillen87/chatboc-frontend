import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Activity,
  Camera,
  Check,
  Download,
  Headset,
  LayoutGrid,
  MapPin,
  Pause,
  Play,
  Receipt,
  Send,
  ShoppingCart,
  type LucideIcon,
} from "lucide-react";
import WhiteLabelRichCard, { type RichCardKind } from "./WhiteLabelRichCards";

import BrandBotAvatar, { type BrandBotState } from "@/components/chat/BrandBotAvatar";
import { useSitioPideMenosMovimiento } from "@/hooks/movimientoDelSitio";

type BubbleShape = "globa" | "capsule" | "editorial" | "card";

interface DemoBrandIdentity {
  id: string;
  name: string;
  sector: string;
  tagline: string;
  domain: string;
  assistantName: string;
  palette: [string, string, string, string];
  gradientStops: Array<{ color: string; x: number; y: number }>;
  accentBg: string;
  accentText: string;
  chipBorder: string;
  typography: {
    label: string;
    specimen: string;
    fontFamily: string;
    headingFamily: string;
    letterSpacing: string;
  };
  bubbleStyle: {
    kind: BubbleShape;
    label: string;
    detail: string;
  };
  conversation: {
    userMessage: string;
    botReply: string;
    options: Array<{ label: string; followUp: string; card: RichCardKind; icon: LucideIcon }>;
    statusLabel: string;
  };
  /** What really happens in the platform after the chat, in order. */
  behind: [string, string, string];
  channels: string[];
  /** Sector of the published demo that the main button opens. */
  demoSector: "gobierno" | "empresas" | "educacion" | "comunidades";
  cta: { label: string; href?: string; hrefLabel?: string };
}

const DEMO_IDENTITIES: DemoBrandIdentity[] = [
  {
    id: "municipio-demo",
    name: "Municipio Demo",
    sector: "Gobiernos y municipios",
    tagline: "Atención ciudadana, trámites y reclamos con identidad institucional.",
    domain: "portal.municipio-demo.gob",
    assistantName: "Asistente ciudadano",
    palette: ["#0F766E", "#0369A1", "#10B981", "#38BDF8"],
    gradientStops: [
      { color: "#0F766E", x: 0.16, y: 0.18 },
      { color: "#0284C7", x: 0.86, y: 0.14 },
      { color: "#38BDF8", x: 0.18, y: 0.86 },
      { color: "#10B981", x: 0.84, y: 0.84 },
    ],
    accentBg: "#0F766E",
    accentText: "#FFFFFF",
    chipBorder: "rgba(15, 118, 110, 0.35)",
    typography: {
      label: "Geométrica institucional",
      specimen: "Interletra ajustada, Bold y Regular",
      fontFamily: '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif',
      headingFamily: '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif',
      letterSpacing: "-0.02em",
    },
    bubbleStyle: {
      kind: "globa",
      label: "Globa con colita",
      detail: "Puntas amplias y colita inferior izquierda",
    },
    conversation: {
      userMessage: "Hola, quiero reportar una luminaria apagada en mi cuadra.",
      botReply:
        "Recibido. Abrí el reclamo y lo asigné a Alumbrado Público. Podés seguir cada cambio desde el portal.",
      options: [
        {
          label: "Compartir ubicación",
          followUp: "Ubicación asociada al reclamo #4082. Te avisamos cuando la cuadrilla tome el caso.",
          card: "map",
          icon: MapPin,
        },
        {
          label: "Ver estado",
          followUp: "Estado actual: en evaluación. Área asignada: Servicios Urbanos.",
          card: "status",
          icon: Activity,
        },
      ],
      statusLabel: "Reclamo con seguimiento en portal público",
    },
    behind: ["Reclamo #4082 creado con ubicación y foto", "Asignado al área de Alumbrado Público", "El vecino recibe cada cambio por WhatsApp"],
    channels: ["WhatsApp", "Web", "Voz"],
    demoSector: "gobierno",
    cta: { label: "Probar la demo de municipios", href: "/municipios/probar", hrefLabel: "Mirá tu ciudad funcionando" },
  },
  {
    id: "comercio-demo",
    name: "Comercio Demo",
    sector: "Empresas y comercios",
    tagline: "Catálogo interactivo, consultas de stock y pedidos en un solo hilo.",
    domain: "tienda.comercio-demo.shop",
    assistantName: "Asistente de ventas",
    palette: ["#C2410C", "#E11D48", "#D97706", "#FB7185"],
    gradientStops: [
      { color: "#C2410C", x: 0.16, y: 0.16 },
      { color: "#E11D48", x: 0.86, y: 0.18 },
      { color: "#D97706", x: 0.18, y: 0.84 },
      { color: "#FB7185", x: 0.84, y: 0.86 },
    ],
    accentBg: "#C2410C",
    accentText: "#FFFFFF",
    chipBorder: "rgba(194, 65, 12, 0.35)",
    typography: {
      label: "Editorial comercial",
      specimen: "Titulares con serif, cuerpo limpio",
      fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
      headingFamily: 'Georgia, Cambria, "Times New Roman", serif',
      letterSpacing: "0em",
    },
    bubbleStyle: {
      kind: "editorial",
      label: "Bloque editorial",
      detail: "Esquinas firmes con filete lateral de marca",
    },
    conversation: {
      userMessage: "¿Tienen stock del pack mayorista con envío a domicilio?",
      botReply:
        "Sí, está disponible para despacho hoy. Te armé el resumen del pedido con medios de pago y envío.",
      options: [
        {
          label: "Confirmar pedido",
          followUp: "Pedido prearmado en el CRM comercial. Te compartimos el enlace de seguimiento.",
          card: "order",
          icon: ShoppingCart,
        },
        {
          label: "Ver catálogo",
          followUp: "Abrimos el catálogo filtrado por packs mayoristas con stock inmediato.",
          card: "catalog",
          icon: LayoutGrid,
        },
      ],
      statusLabel: "Catálogo y carrito en CRM comercial",
    },
    behind: ["Stock consultado en el catálogo", "Pedido prearmado en el CRM comercial", "Enlace de pago y seguimiento al cliente"],
    channels: ["WhatsApp", "Web", "Catálogo"],
    demoSector: "empresas",
    cta: { label: "Probar la demo de comercios", href: "/comercios/probar", hrefLabel: "Mirá tu comercio funcionando" },
  },
  {
    id: "instituto-demo",
    name: "Instituto Demo",
    sector: "Colegios e institutos",
    tagline: "Consultas de familias, certificados y comunicación escolar ordenada.",
    domain: "familias.instituto-demo.edu",
    assistantName: "Secretaría virtual",
    palette: ["#6D28D9", "#4F46E5", "#DB2777", "#8B5CF6"],
    gradientStops: [
      { color: "#6D28D9", x: 0.18, y: 0.16 },
      { color: "#4F46E5", x: 0.86, y: 0.2 },
      { color: "#8B5CF6", x: 0.16, y: 0.85 },
      { color: "#DB2777", x: 0.82, y: 0.84 },
    ],
    accentBg: "#6D28D9",
    accentText: "#FFFFFF",
    chipBorder: "rgba(109, 40, 217, 0.35)",
    typography: {
      label: "Académica estructurada",
      specimen: "Metadatos técnicos, títulos nítidos",
      fontFamily: '"Inter", system-ui, -apple-system, sans-serif',
      headingFamily: 'ui-monospace, "Cascadia Code", "SFMono-Regular", Menlo, monospace',
      letterSpacing: "-0.015em",
    },
    bubbleStyle: {
      kind: "card",
      label: "Ficha definida",
      detail: "Contorno fino y jerarquía clara",
    },
    conversation: {
      userMessage: "Necesito el certificado de alumno regular para presentar mañana.",
      botReply:
        "Validé la solicitud y dejé la gestión lista con Secretaría. Elegí cómo querés recibirlo.",
      options: [
        {
          label: "Descargar constancia",
          followUp: "Constancia generada y archivada en el historial familiar con fecha de emisión.",
          card: "doc",
          icon: Download,
        },
        {
          label: "Hablar con secretaría",
          followUp: "Derivamos el hilo al equipo escolar conservando todo el contexto.",
          card: "human",
          icon: Headset,
        },
      ],
      statusLabel: "Gestión escolar con derivación humana",
    },
    behind: ["Solicitud validada con los datos del alumno", "Constancia generada y archivada", "Si hace falta, pasa a Secretaría con todo el contexto"],
    channels: ["WhatsApp", "Web", "Portal de familias"],
    demoSector: "educacion",
    cta: { label: "Probar la demo de colegios", href: "/colegios/probar", hrefLabel: "Mirá tu colegio funcionando" },
  },
  {
    id: "consorcio-demo",
    name: "Consorcio Demo",
    sector: "Consorcios y barrios",
    tagline: "Expensas, reclamos, reservas y votaciones del edificio, todo por WhatsApp.",
    domain: "vecinos.consorcio-demo.ar",
    assistantName: "Asistente del edificio",
    palette: ["#1D4ED8", "#0E7490", "#6366F1", "#14B8A6"],
    gradientStops: [
      { color: "#1D4ED8", x: 0.14, y: 0.2 },
      { color: "#06B6D4", x: 0.88, y: 0.18 },
      { color: "#14B8A6", x: 0.2, y: 0.86 },
      { color: "#6366F1", x: 0.84, y: 0.82 },
    ],
    accentBg: "#1D4ED8",
    accentText: "#FFFFFF",
    chipBorder: "rgba(29, 78, 216, 0.35)",
    typography: {
      label: "Neo-grotesk serena",
      specimen: "Lectura clara, escala serena",
      fontFamily: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
      headingFamily: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
      letterSpacing: "-0.008em",
    },
    bubbleStyle: {
      kind: "capsule",
      label: "Cápsula orgánica",
      detail: "Bordes redondeados y lectura aireada",
    },
    conversation: {
      userMessage: "Hola, ¿cuánto debo de expensas este mes?",
      botReply:
        "Tu unidad 4.º B tiene $ 155.595 para pagar, con vencimiento el día 10. ¿Querés ver en qué se gastó o hacer un reclamo?",
      options: [
        {
          label: "Ver el detalle",
          followUp: "Este mes lo que más pesó fueron los sueldos del personal y el abono de ascensores. Subió 8 % por el arreglo del ascensor.",
          card: "expensas",
          icon: Receipt,
        },
        {
          label: "Hacer un reclamo",
          followUp: "Contame qué pasa y mandame una foto si tenés. Te doy un número de seguimiento al instante.",
          card: "reclamo",
          icon: Camera,
        },
      ],
      statusLabel: "Cuenta de la unidad al día en el chat",
    },
    behind: ["Saldo de la unidad leído de la liquidación", "Gastos del mes explicados con comprobantes", "Reclamo con foto y número de seguimiento"],
    channels: ["WhatsApp", "Portal del vecino", "Panel"],
    demoSector: "comunidades",
    cta: { label: "Probar la demo de consorcios", href: "/comunidades" },
  },
];

const BOT_STATES: Array<{ value: BrandBotState; label: string; emoji: string }> = [
  { value: "idle", label: "Reposo", emoji: "😌" },
  { value: "listening", label: "Escuchando", emoji: "👂" },
  { value: "thinking", label: "Pensando", emoji: "🤔" },
  { value: "speaking", label: "Hablando", emoji: "💬" },
];

const usePrefersReducedMotion = () => {
  const [reducedByDevice, setReduced] = useState(false);
  const reduced = useSitioPideMenosMovimiento() || reducedByDevice;

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  return reduced;
};

const getBotBubbleClasses = (kind: BubbleShape) => {
  switch (kind) {
    case "globa":
      return "rounded-[12px] rounded-bl-[4px] border border-border bg-background";
    case "capsule":
      return "rounded-[20px] border border-border bg-muted/40";
    case "editorial":
      return "rounded-[8px] border border-border border-l-[3px] bg-background";
    case "card":
      return "rounded-[12px] rounded-tl-[4px] border border-border bg-card";
  }
};

const getUserBubbleClasses = (kind: BubbleShape) => {
  switch (kind) {
    case "globa":
      return "rounded-[12px] rounded-br-[4px]";
    case "capsule":
      return "rounded-[20px]";
    case "editorial":
      return "rounded-[8px]";
    case "card":
      return "rounded-[12px] rounded-tr-[4px]";
  }
};

/** When each step of the demo conversation appears, in ms from the brand change. */
const PHASE_TIMES = [350, 1050, 2250, 2750, 3350, 3950, 4550];
const LAST_PHASE = PHASE_TIMES.length;
const ROTATE_MS = 10000;
const TICK_MS = 100;

const moodForPhase = (phase: number): BrandBotState => {
  if (phase === 1) return "listening";
  if (phase === 2) return "thinking";
  if (phase === 3) return "speaking";
  return "idle";
};

const SHOWCASE_STYLES = `
@keyframes wl-rise { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: none; } }
@keyframes wl-pop { 0% { opacity: 0; transform: scale(.4); } 70% { transform: scale(1.12); } 100% { opacity: 1; transform: scale(1); } }
@keyframes wl-dot { 0%, 80%, 100% { transform: translateY(0); opacity: .45; } 40% { transform: translateY(-4px); opacity: 1; } }
@keyframes wl-glow { 0%, 100% { transform: translate(0, 0) scale(1); } 50% { transform: translate(24px, -18px) scale(1.08); } }
.wl-rise { animation: wl-rise .42s cubic-bezier(.2,.8,.2,1) both; }
.wl-pop { animation: wl-pop .5s cubic-bezier(.2,.8,.2,1) both; }
.wl-dot { animation: wl-dot 1.1s ease-in-out infinite; }
.wl-glow { animation: wl-glow 14s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .wl-rise, .wl-pop, .wl-dot, .wl-glow { animation: none !important; }
}
`;

const TypingDots = ({ color }: { color: string }) => (
  <span className="inline-flex items-center gap-1 px-1 py-1" aria-label="Escribiendo">
    {[0, 1, 2].map((i) => (
      <span
        key={i}
        className="wl-dot h-2 w-2 rounded-full"
        style={{ backgroundColor: color, animationDelay: `${i * 0.15}s` }}
      />
    ))}
  </span>
);

const WhiteLabelShowcaseSection = () => {
  const reduceMotion = usePrefersReducedMotion();
  const tabBaseId = useId().replace(/:/g, "");
  const [selectedId, setSelectedId] = useState<string>(DEMO_IDENTITIES[0].id);
  const [phase, setPhase] = useState(0);
  const [manualMood, setManualMood] = useState<BrandBotState | null>(null);
  const [pickedLabel, setPickedLabel] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);
  const chatBodyRef = useRef<HTMLDivElement | null>(null);
  const [followUpPending, setFollowUpPending] = useState(false);
  const [rotating, setRotating] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const followTimer = useRef<number | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [inView, setInView] = useState(typeof window === "undefined" || typeof window.IntersectionObserver !== "function");

  // Nothing plays until the visitor reaches the section.
  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof window.IntersectionObserver !== "function") return undefined;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.25 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const active = DEMO_IDENTITIES.find((item) => item.id === selectedId) ?? DEMO_IDENTITIES[0];
  const activeIndex = DEMO_IDENTITIES.findIndex((item) => item.id === active.id);
  const panelId = `${tabBaseId}-panel`;
  const autoPlaying = rotating && !reduceMotion;
  const shownPhase = reduceMotion ? LAST_PHASE : phase;
  const botState: BrandBotState = followUpPending ? "thinking" : manualMood ?? moodForPhase(shownPhase);

  // Play the conversation for the brand on screen.
  useEffect(() => {
    if (reduceMotion || !inView) return undefined;
    setPhase(0);
    const timers = PHASE_TIMES.map((ms, index) => window.setTimeout(() => setPhase(index + 1), ms));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [active.id, reduceMotion, inView]);

  // Tour through the organizations until the visitor takes over; hovering or focusing pauses it.
  useEffect(() => {
    setElapsed(0);
  }, [active.id]);
  useEffect(() => {
    if (!autoPlaying || hovered || !inView) return undefined;
    const interval = window.setInterval(() => setElapsed((value) => value + TICK_MS), TICK_MS);
    return () => window.clearInterval(interval);
  }, [autoPlaying, hovered, inView, active.id]);
  useEffect(() => {
    if (!autoPlaying || elapsed < ROTATE_MS) return;
    const next = DEMO_IDENTITIES[(activeIndex + 1) % DEMO_IDENTITIES.length];
    setSelectedId(next.id);
    setPickedLabel(null);
    setAnswered(false);
    setManualMood(null);
  }, [autoPlaying, elapsed, activeIndex]);

  useEffect(() => () => {
    if (followTimer.current) window.clearTimeout(followTimer.current);
  }, []);

  const selectBrand = (nextId: string, focusIndex?: number) => {
    setRotating(false);
    setSelectedId(nextId);
    setPickedLabel(null);
    setAnswered(false);
    setFollowUpPending(false);
    setManualMood(null);
    if (typeof focusIndex === "number") {
      document.getElementById(`${tabBaseId}-tab-${focusIndex}`)?.focus();
    }
  };

  const pickOption = useCallback(
    (label: string) => {
      setRotating(false);
      setManualMood(null);
      setPickedLabel(label);
      if (followTimer.current) window.clearTimeout(followTimer.current);
      if (reduceMotion) {
        setAnswered(true);
        return;
      }
      setAnswered(false);
      setFollowUpPending(true);
      followTimer.current = window.setTimeout(() => {
        setFollowUpPending(false);
        setAnswered(true);
      }, 900);
    },
    [reduceMotion],
  );

  // Keep the newest message in sight, like a real chat.
  useEffect(() => {
    const body = chatBodyRef.current;
    if (!body || typeof body.scrollTo !== "function") return;
    body.scrollTo({ top: body.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" });
  }, [shownPhase, pickedLabel, answered, followUpPending, reduceMotion]);

  const picked = active.conversation.options.find((opt) => opt.label === pickedLabel) ?? null;

  const openDemo = () => {
    setRotating(false);
    const detail = { sector: active.demoSector, handled: false };
    window.dispatchEvent(new CustomEvent("chatboc:probar-demo", { detail }));
    if (!detail.handled) window.location.assign(`/#demos`);
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % DEMO_IDENTITIES.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + DEMO_IDENTITIES.length) % DEMO_IDENTITIES.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = DEMO_IDENTITIES.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    selectBrand(DEMO_IDENTITIES[nextIndex].id, nextIndex);
  };

  const editorialBorder = active.bubbleStyle.kind === "editorial" ? { borderLeftColor: active.accentBg } : undefined;

  return (
    <section
      ref={sectionRef}
      id="marca-blanca"
      aria-labelledby="whitelabel-title"
      className="relative overflow-hidden border-y border-border bg-muted/20 py-20 text-foreground dark:bg-muted/10 md:py-28"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHovered(false);
      }}
    >
      <style>{SHOWCASE_STYLES}</style>
      {/* The section takes the colors of the organization on screen. */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div
          className="wl-glow absolute -left-24 top-10 h-80 w-80 rounded-full opacity-[0.16] blur-3xl transition-colors duration-1000 dark:opacity-25"
          style={{ backgroundColor: active.palette[0] }}
        />
        <div
          className="wl-glow absolute -right-24 bottom-0 h-96 w-96 rounded-full opacity-[0.14] blur-3xl transition-colors duration-1000 dark:opacity-20"
          style={{ backgroundColor: active.palette[1], animationDelay: "-7s" }}
        />
      </div>

      <div className="container relative mx-auto px-4">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-3xl">
              <div className="chatboc-section-kicker mb-4 text-slate-700 dark:text-slate-300">Marca blanca</div>
              <h2
                id="whitelabel-title"
                className="chatboc-section-heading text-balance"
                data-guide-title="Tocá cada organización"
              >
                Un mismo motor, la identidad exacta de cada organización
              </h2>
              <p
                className="chatboc-section-copy mt-4 max-w-2xl"
                data-guide-copy="El chat cambia de colores, letra y mascota. Tocá una respuesta del chat para ver qué hace después."
              >
                Cada organización tiene su asistente, con sus colores, su letra y su mascota. Y del otro lado de cada
                conversación, el trabajo queda hecho.
              </p>
            </div>
            {!reduceMotion ? (
              <button
                type="button"
                onClick={() => {
                  setRotating((value) => !value);
                  setElapsed(0);
                }}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card/80 px-4 text-sm font-semibold text-foreground backdrop-blur transition-colors hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {rotating ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                {rotating ? "Pausar recorrido" : "Recorrer solo"}
              </button>
            ) : null}
          </div>

          <div
            className="mt-10 grid grid-cols-2 gap-2 sm:grid-cols-4"
            role="tablist"
            aria-label="Identidades marca blanca de demostración"
          >
            {DEMO_IDENTITIES.map((brand, index) => {
              const isSelected = brand.id === active.id;
              const progress = isSelected && autoPlaying ? Math.min(1, elapsed / ROTATE_MS) : isSelected ? 1 : 0;
              return (
                <button
                  key={brand.id}
                  id={`${tabBaseId}-tab-${index}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={panelId}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => selectBrand(brand.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={`relative flex flex-col items-start overflow-hidden rounded-[12px] border px-3 py-3.5 text-left transition-all duration-300 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-4 ${
                    isSelected
                      ? "border-transparent bg-card shadow-lg"
                      : "border-border/70 bg-card/40 text-slate-600 hover:-translate-y-0.5 hover:bg-card/80 hover:text-foreground dark:text-muted-foreground"
                  }`}
                  style={isSelected ? { boxShadow: `0 10px 30px -12px ${brand.accentBg}`, borderColor: brand.chipBorder } : undefined}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${isSelected ? "wl-pop" : ""}`}
                      style={{ backgroundColor: brand.accentBg }}
                      aria-hidden="true"
                    />
                    <span className="truncate text-sm font-semibold text-foreground">{brand.name}</span>
                  </span>
                  <span className="mt-1 truncate pl-4 text-xs text-slate-600 dark:text-muted-foreground">
                    {brand.sector}
                  </span>
                  <span
                    className="absolute bottom-0 left-0 h-[3px] transition-[width] duration-100 ease-linear"
                    style={{ width: `${progress * 100}%`, backgroundColor: brand.accentBg }}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>

          <div
            id={panelId}
            role="tabpanel"
            aria-labelledby={`${tabBaseId}-tab-${activeIndex}`}
            className="mt-10 grid items-start gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:gap-14"
          >
            {/* Left column: what the organization gets */}
            <div key={`info-${active.id}`} className="wl-rise order-2 lg:order-1">
              <h3
                className="chatboc-display text-2xl font-semibold text-foreground"
                style={{ fontFamily: active.typography.headingFamily, letterSpacing: active.typography.letterSpacing }}
              >
                {active.name}
              </h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-muted-foreground">{active.domain}</p>
              <p className="mt-3 max-w-lg text-base leading-7 text-slate-600 dark:text-muted-foreground">
                {active.tagline}
              </p>
              <ul className="mt-4 flex flex-wrap gap-2" aria-label="Canales">
                {active.channels.map((channel, index) => (
                  <li
                    key={channel}
                    className="wl-pop rounded-full border px-3 py-1 text-xs font-semibold text-foreground"
                    style={{ borderColor: active.chipBorder, animationDelay: `${0.08 * index}s` }}
                  >
                    {channel}
                  </li>
                ))}
              </ul>

              <div className="mt-8 rounded-[16px] border border-border bg-card/70 p-5 backdrop-blur">
                <h4 className="text-sm font-semibold text-foreground">Del otro lado del chat</h4>
                <ol className="mt-4 space-y-3">
                  {active.behind.map((step, index) => {
                    const done = shownPhase >= 5 + index;
                    return (
                      <li key={step} className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-300 ${done ? "wl-pop" : ""}`}
                          style={
                            done
                              ? { backgroundColor: active.accentBg, borderColor: active.accentBg, color: active.accentText }
                              : { borderColor: "hsl(var(--border))" }
                          }
                          aria-hidden="true"
                        >
                          {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
                        </span>
                        <span
                          className={`text-sm leading-6 transition-colors duration-300 ${done ? "font-medium text-foreground" : "text-slate-500 dark:text-muted-foreground"}`}
                        >
                          {step}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3">
                <div className="rounded-[12px] border border-border bg-card/70 p-3">
                  <p className="text-xs text-slate-600 dark:text-muted-foreground">Colores</p>
                  <div className="mt-2 flex -space-x-1.5" aria-label={`Paleta de ${active.name}`} role="img">
                    {active.palette.map((color, index) => (
                      <span
                        key={color}
                        className="wl-pop h-6 w-6 rounded-full border-2 border-card"
                        style={{ backgroundColor: color, animationDelay: `${0.07 * index}s` }}
                        title={color}
                      />
                    ))}
                  </div>
                </div>
                <div className="rounded-[12px] border border-border bg-card/70 p-3">
                  <p className="text-xs text-slate-600 dark:text-muted-foreground">Letra</p>
                  <p
                    className="mt-1 text-2xl font-bold leading-none text-foreground"
                    style={{ fontFamily: active.typography.headingFamily, letterSpacing: active.typography.letterSpacing }}
                    title={active.typography.label}
                  >
                    Aa
                  </p>
                </div>
                <div className="rounded-[12px] border border-border bg-card/70 p-3">
                  <p className="text-xs text-slate-600 dark:text-muted-foreground">Burbuja</p>
                  <span
                    className={`mt-2 block h-6 w-14 ${getUserBubbleClasses(active.bubbleStyle.kind)}`}
                    style={{ backgroundColor: active.accentBg }}
                    title={active.bubbleStyle.label}
                    aria-label={active.bubbleStyle.label}
                    role="img"
                  />
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={openDemo}
                  className="group/cta inline-flex min-h-12 items-center gap-2 rounded-full px-6 text-sm font-bold shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
                  style={{ backgroundColor: active.accentBg, color: active.accentText, boxShadow: `0 12px 28px -12px ${active.accentBg}` }}
                >
                  <Play className="h-4 w-4 fill-current transition-transform duration-200 group-hover/cta:scale-125 motion-reduce:transition-none" aria-hidden="true" />
                  {active.cta.label}
                </button>
                {active.cta.href ? (
                  <a
                    href={active.cta.href}
                    className="inline-flex min-h-12 items-center rounded-full border border-border px-5 text-sm font-semibold text-foreground transition-colors hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {active.cta.hrefLabel ?? "Conocer Comunidades"}
                  </a>
                ) : null}
              </div>
            </div>

            {/* Right column: the assistant, live */}
            <div className="relative order-1 mx-auto w-full max-w-[460px] lg:order-2 lg:max-w-none">
              <div
                key={active.id}
                data-testid="whitelabel-widget-preview"
                data-brand-id={active.id}
                data-bubble-style={active.bubbleStyle.kind}
                className="wl-rise overflow-hidden rounded-[16px] border border-border bg-card shadow-[0_14px_36px_rgba(15,23,42,0.10)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.42)]"
                style={{
                  fontFamily: active.typography.fontFamily,
                  letterSpacing: active.typography.letterSpacing,
                }}
              >
                <div
                  className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5"
                  style={{ background: `linear-gradient(120deg, ${active.palette[0]}, ${active.palette[1]})`, color: active.accentText }}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-black/20">
                      <BrandBotAvatar
                        palette={active.palette}
                        gradientStops={active.gradientStops}
                        state={botState}
                        size={36}
                        title={`Mascota de ${active.name}`}
                        reducedMotion={reduceMotion}
                      />
                    </div>
                    <div className="min-w-0">
                      <p
                        className="truncate text-base font-bold leading-snug text-white"
                        style={{ fontFamily: active.typography.headingFamily }}
                      >
                        {active.assistantName}
                      </p>
                      <p className="flex items-center gap-1.5 truncate text-xs font-medium text-white/90">
                        <span className="h-2 w-2 rounded-full bg-emerald-300" aria-hidden="true" />
                        {botState === "thinking" ? "escribiendo…" : `${active.name}, en línea`}
                      </p>
                    </div>
                  </div>
                  <span className="hidden shrink-0 text-xs font-medium text-white/90 sm:inline">{active.sector}</span>
                </div>

                <div ref={chatBodyRef} className="h-[360px] space-y-4 overflow-y-auto overscroll-contain bg-background/70 p-4 [scrollbar-width:thin] sm:p-5" aria-live="polite">
                  {shownPhase >= 1 ? (
                    <div className="wl-rise flex justify-end">
                      <div
                        className={`max-w-[84%] px-4 py-2.5 text-sm font-medium leading-6 ${getUserBubbleClasses(active.bubbleStyle.kind)}`}
                        style={{ backgroundColor: active.accentBg, color: active.accentText }}
                      >
                        {active.conversation.userMessage}
                      </div>
                    </div>
                  ) : null}

                  {shownPhase >= 2 ? (
                    <div className="flex items-end gap-2.5">
                      <div className="shrink-0 pb-0.5">
                        <BrandBotAvatar
                          palette={active.palette}
                          gradientStops={active.gradientStops}
                          state={botState}
                          size={30}
                          reducedMotion={reduceMotion}
                          still
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div
                          className={`wl-rise relative px-4 py-3 text-sm leading-6 text-foreground ${getBotBubbleClasses(active.bubbleStyle.kind)}`}
                          style={editorialBorder}
                        >
                          {shownPhase >= 3 ? active.conversation.botReply : <TypingDots color={active.accentBg} />}
                        </div>

                        {shownPhase >= 4 ? (
                          <div className="flex flex-wrap gap-2">
                            {active.conversation.options.map((opt, index) => {
                              const isPicked = pickedLabel === opt.label;
                              const invite = !pickedLabel && index === 0 && shownPhase >= LAST_PHASE;
                              const Icon = opt.icon;
                              return (
                                <button
                                  key={opt.label}
                                  type="button"
                                  onClick={() => pickOption(opt.label)}
                                  className="wl-pop group/opt relative inline-flex min-h-10 items-center gap-1.5 rounded-full border-2 px-4 py-2 text-xs font-bold transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-95 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                                  style={{
                                    animationDelay: `${0.1 * index}s`,
                                    ...(isPicked
                                      ? { backgroundColor: active.accentBg, color: active.accentText, borderColor: active.accentBg }
                                      : {
                                          borderColor: active.chipBorder,
                                          color: "hsl(var(--foreground))",
                                          backgroundColor: "hsl(var(--card))",
                                          boxShadow: `0 6px 18px -12px ${active.accentBg}`,
                                        }),
                                  }}
                                >
                                  {invite ? (
                                    <span
                                      className="pointer-events-none absolute inset-0 animate-ping rounded-full border-2 opacity-40 motion-reduce:hidden"
                                      style={{ borderColor: active.accentBg, animationDuration: "1.8s" }}
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                  <Icon
                                    className="h-3.5 w-3.5 transition-transform duration-200 group-hover/opt:scale-125 motion-reduce:transition-none"
                                    style={isPicked ? undefined : { color: active.accentBg }}
                                    aria-hidden="true"
                                  />
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  {picked ? (
                    <div key={`pick-${picked.label}`} className="wl-rise flex justify-end">
                      <div
                        className={`max-w-[84%] px-4 py-2.5 text-sm font-medium leading-6 ${getUserBubbleClasses(active.bubbleStyle.kind)}`}
                        style={{ backgroundColor: active.accentBg, color: active.accentText }}
                      >
                        {picked.label}
                      </div>
                    </div>
                  ) : null}

                  {picked && (followUpPending || answered) ? (
                    <div className="flex items-end gap-2.5">
                      <div className="shrink-0 pb-0.5">
                        <BrandBotAvatar
                          palette={active.palette}
                          gradientStops={active.gradientStops}
                          state={botState}
                          size={30}
                          reducedMotion={reduceMotion}
                          still
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div
                          className={`wl-rise px-4 py-3 text-sm leading-6 text-foreground ${getBotBubbleClasses(active.bubbleStyle.kind)}`}
                          style={editorialBorder}
                          role={answered ? "status" : undefined}
                        >
                          {answered ? picked.followUp : <TypingDots color={active.accentBg} />}
                        </div>
                        {answered ? (
                          <WhiteLabelRichCard
                            kind={picked.card}
                            accent={active.accentBg}
                            accentText={active.accentText}
                            soft={active.palette[3]}
                          />
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-border bg-card px-4 py-3 sm:px-5">
                  <span className="truncate text-xs text-slate-600 dark:text-muted-foreground">
                    {active.conversation.statusLabel}
                  </span>
                  <span
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white"
                    style={{ backgroundColor: active.accentBg }}
                    aria-hidden="true"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Probar estados de la mascota animada">
                  <span className="mr-1 text-xs text-slate-600 dark:text-muted-foreground">La mascota:</span>
                  {BOT_STATES.map((item) => {
                    const pressed = botState === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        aria-pressed={pressed}
                        onClick={() => {
                          setRotating(false);
                          setManualMood(item.value);
                        }}
                        className={`min-h-11 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-all hover:-translate-y-0.5 active:scale-95 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                          pressed ? "border-transparent" : "border-border bg-card text-foreground hover:border-foreground/40"
                        }`}
                        style={pressed ? { backgroundColor: active.accentBg, color: active.accentText } : undefined}
                      >
                        <span aria-hidden="true" className="mr-1">{item.emoji}</span>
                        {item.label}
                      </button>
                    );
                  })}
                </div>
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-card shadow-md"
                  title={`Botón flotante de ${active.name}`}
                  aria-hidden="true"
                >
                  <BrandBotAvatar
                    palette={active.palette}
                    gradientStops={active.gradientStops}
                    state={botState}
                    size={36}
                    reducedMotion={reduceMotion}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default WhiteLabelShowcaseSection;
