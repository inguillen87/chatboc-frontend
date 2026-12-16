import React from "react";
import { Camera, Check, Download, FileText, MapPin, ShoppingBag } from "lucide-react";

export type RichCardKind = "map" | "status" | "order" | "catalog" | "doc" | "human" | "expensas" | "reclamo";

type Props = { kind: RichCardKind; accent: string; accentText: string; soft: string };

const RICH_STYLES = `
@keyframes wl-drop { 0% { opacity: 0; transform: translate(-50%, -38px); } 60% { opacity: 1; transform: translate(-50%, 2px); } 80% { transform: translate(-50%, -4px); } 100% { opacity: 1; transform: translate(-50%, 0); } }
@keyframes wl-ring { 0% { transform: translate(-50%, -50%) scale(.4); opacity: .7; } 100% { transform: translate(-50%, -50%) scale(2.4); opacity: 0; } }
@keyframes wl-grow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes wl-slide { from { opacity: 0; transform: translateX(18px); } to { opacity: 1; transform: none; } }
@keyframes wl-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(3px); } }
.wl-drop { animation: wl-drop .7s cubic-bezier(.2,.8,.2,1) .15s both; }
.wl-ring { animation: wl-ring 1.8s ease-out .8s infinite; }
.wl-grow { transform-origin: left; animation: wl-grow .9s cubic-bezier(.2,.8,.2,1) both; }
.wl-slide { animation: wl-slide .45s cubic-bezier(.2,.8,.2,1) both; }
.wl-bob { animation: wl-bob 1.4s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .wl-drop, .wl-ring, .wl-grow, .wl-slide, .wl-bob { animation: none !important; } }
`;

const Frame = ({ children, label }: { children: React.ReactNode; label: string }) => (
  <div className="wl-rise overflow-hidden rounded-[14px] border border-border bg-card text-foreground shadow-sm" role="group" aria-label={label}>
    <style>{RICH_STYLES}</style>
    {children}
  </div>
);

const MapCard = ({ accent, soft }: Props) => (
  <Frame label="Ubicación compartida">
    <div
      className="relative h-28"
      style={{
        backgroundColor: `color-mix(in srgb, ${soft} 28%, hsl(var(--card)))`,
        backgroundImage:
          "linear-gradient(90deg, hsl(var(--background) / .9) 6px, transparent 6px), linear-gradient(0deg, hsl(var(--background) / .9) 6px, transparent 6px)",
        backgroundSize: "56px 44px",
        backgroundPosition: "18px 10px",
      }}
    >
      <span className="wl-ring absolute left-1/2 top-[62%] h-8 w-8 rounded-full" style={{ backgroundColor: accent }} />
      <MapPin className="wl-drop absolute left-1/2 top-[30%] h-9 w-9 drop-shadow" style={{ color: accent }} fill="currentColor" stroke="white" strokeWidth={1.5} />
    </div>
    <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
      <span className="font-semibold">San Martín 400</span>
      <span className="text-slate-500 dark:text-muted-foreground">precisión 8 m</span>
    </div>
  </Frame>
);

const StatusCard = ({ accent, accentText }: Props) => {
  const steps = ["Recibido", "Asignado", "En la calle"];
  return (
    <Frame label="Estado del reclamo">
      <div className="px-3 pt-3 text-xs font-semibold">Reclamo #4082</div>
      <div className="relative mx-3 mt-3 h-1.5 rounded-full bg-muted">
        <div className="wl-grow absolute inset-y-0 left-0 w-2/3 rounded-full" style={{ backgroundColor: accent }} />
      </div>
      <ol className="grid grid-cols-3 gap-1 px-3 pb-3 pt-2 text-[11px]">
        {steps.map((step, index) => (
          <li key={step} className="wl-slide flex items-center gap-1" style={{ animationDelay: `${0.25 * index}s` }}>
            <span
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${index === 2 ? "animate-pulse motion-reduce:animate-none" : ""}`}
              style={{ backgroundColor: index < 2 ? accent : "transparent", color: accentText, border: `2px solid ${accent}` }}
            >
              {index < 2 ? <Check className="h-2.5 w-2.5" strokeWidth={4} /> : null}
            </span>
            <span className={index < 2 ? "font-semibold" : "text-slate-500 dark:text-muted-foreground"}>{step}</span>
          </li>
        ))}
      </ol>
    </Frame>
  );
};

const OrderCard = ({ accent, accentText }: Props) => (
  <Frame label="Pedido prearmado">
    <div className="space-y-1.5 px-3 pt-3 text-xs">
      {[
        ["Pack mayorista × 3", "$ 84.900"],
        ["Envío a domicilio", "Sin cargo"],
      ].map(([item, price], index) => (
        <div key={item} className="wl-slide flex justify-between gap-2" style={{ animationDelay: `${0.15 * index}s` }}>
          <span>{item}</span>
          <span className="font-semibold">{price}</span>
        </div>
      ))}
      <div className="flex justify-between border-t border-border pt-1.5 font-bold">
        <span>Total</span>
        <span>$ 84.900</span>
      </div>
    </div>
    <div className="p-3">
      <span className="flex h-9 items-center justify-center gap-1.5 rounded-full text-xs font-bold" style={{ backgroundColor: accent, color: accentText }}>
        <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" /> Pagar con enlace
      </span>
    </div>
  </Frame>
);

const CatalogCard = ({ accent, soft }: Props) => (
  <Frame label="Catálogo filtrado">
    <div className="grid grid-cols-3 gap-2 p-3">
      {["Pack × 6", "Pack × 12", "Pack × 24"].map((name, index) => (
        <div key={name} className="wl-slide rounded-[10px] border border-border p-1.5 text-center" style={{ animationDelay: `${0.12 * index}s` }}>
          <div className="mx-auto mb-1.5 h-10 rounded-[8px]" style={{ background: `linear-gradient(135deg, ${soft}, ${accent})` }} />
          <p className="text-[11px] font-semibold leading-tight">{name}</p>
          <p className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">En stock</p>
        </div>
      ))}
    </div>
  </Frame>
);

const DocCard = ({ accent }: Props) => (
  <Frame label="Constancia">
    <div className="flex items-center gap-3 p-3">
      <span className="flex h-11 w-9 shrink-0 items-center justify-center rounded-[6px] text-white" style={{ backgroundColor: accent }}>
        <FileText className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 text-xs">
        <p className="truncate font-semibold">Constancia_alumno_regular.pdf</p>
        <p className="text-slate-500 dark:text-muted-foreground">84 KB · firmada digitalmente</p>
      </div>
      <Download className="wl-bob h-5 w-5 shrink-0" style={{ color: accent }} aria-hidden="true" />
    </div>
  </Frame>
);

const HumanCard = ({ accent, accentText }: Props) => (
  <Frame label="Se suma una persona">
    <div className="flex items-center gap-3 p-3">
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold" style={{ backgroundColor: accent, color: accentText }}>
        LS
        <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card bg-emerald-400" />
      </span>
      <div className="text-xs">
        <p className="font-semibold">Laura, de Secretaría, se sumó</p>
        <p className="text-slate-500 dark:text-muted-foreground">Ya ve todo lo que hablaste con el asistente.</p>
      </div>
    </div>
  </Frame>
);

const ExpensasCard = ({ accent }: Props) => {
  const rows: Array<[string, number]> = [
    ["Sueldos del personal", 46],
    ["Ascensores", 22],
    ["Limpieza", 14],
    ["Otros", 18],
  ];
  return (
    <Frame label="Detalle de expensas">
      <div className="space-y-2 p-3 text-[11px]">
        {rows.map(([name, pct], index) => (
          <div key={name}>
            <div className="mb-0.5 flex justify-between">
              <span>{name}</span>
              <span className="font-semibold">{pct} %</span>
            </div>
            <div className="h-1.5 rounded-full bg-muted">
              <div
                className="wl-grow h-full rounded-full"
                style={{ width: `${pct * 2}%`, maxWidth: "100%", backgroundColor: accent, opacity: 1 - index * 0.18, animationDelay: `${0.12 * index}s` }}
              />
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
};

const ReclamoCard = ({ accent, soft }: Props) => (
  <Frame label="Nuevo reclamo">
    <div className="flex items-center gap-3 p-3">
      <span className="wl-bob flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px]" style={{ backgroundColor: `color-mix(in srgb, ${soft} 25%, transparent)`, color: accent }}>
        <Camera className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="text-xs">
        <p className="font-semibold">Reclamo #R-128 abierto</p>
        <p className="text-slate-500 dark:text-muted-foreground">Mandá la foto y la administración la ve al instante.</p>
      </div>
    </div>
  </Frame>
);

const CARDS: Record<RichCardKind, (props: Props) => JSX.Element> = {
  map: MapCard,
  status: StatusCard,
  order: OrderCard,
  catalog: CatalogCard,
  doc: DocCard,
  human: HumanCard,
  expensas: ExpensasCard,
  reclamo: ReclamoCard,
};

const WhiteLabelRichCard = (props: Props) => {
  const Card = CARDS[props.kind];
  return <Card {...props} />;
};

export default WhiteLabelRichCard;
