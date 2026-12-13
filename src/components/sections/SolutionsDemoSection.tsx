import React, { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Building2, GraduationCap, Landmark, Pause, Play, RotateCcw, Store } from "lucide-react";

interface Paso { de: "persona" | "agente"; texto: string; ficha?: { titulo: string; detalle: string; estado: string } }
interface Demo {
  id: string; nombre: string; resumen: string; icono: React.ComponentType<{ className?: string }>; color: string;
  agente: string; panel: string; cifras: [string, string][]; pasos: Paso[];
}

/** Invented examples only: no real organization, person or figure appears here. */
const DEMOS: Demo[] = [
  { id: "gobierno", nombre: "Gobiernos y municipios", icono: Landmark, color: "#0d9488", agente: "Atención al vecino", panel: "Centro de reclamos",
    resumen: "El vecino reclama con una foto y sigue su caso; el área correcta lo recibe con la ubicación.",
    cifras: [["Reclamos de hoy", "128"], ["Resueltos a tiempo", "91 %"]],
    pasos: [
      { de: "persona", texto: "Hay una luminaria apagada en la esquina de mi casa 📷" },
      { de: "agente", texto: "Gracias por avisar. ¿Me compartís la ubicación?" },
      { de: "persona", texto: "📍 Ubicación enviada" },
      { de: "agente", texto: "Listo: reclamo n.º 4821, derivado a Alumbrado. Te aviso acá cuando lo resuelvan.",
        ficha: { titulo: "Luminaria apagada", detalle: "Alumbrado público · con foto y ubicación", estado: "Nuevo" } },
    ] },
  { id: "empresas", nombre: "Empresas", icono: Store, color: "#ea580c", agente: "Asesor de ventas", panel: "Pedidos y clientes",
    resumen: "El cliente consulta el catálogo, arma el pedido y paga sin salir del chat.",
    cifras: [["Pedidos de hoy", "46"], ["Ticket promedio", "$ 38.500"]],
    pasos: [
      { de: "persona", texto: "¿Tienen la campera térmica en talle M?" },
      { de: "agente", texto: "Sí, en negro y azul. ¿Te la sumo al carrito con envío a domicilio?" },
      { de: "persona", texto: "Dale, la negra" },
      { de: "agente", texto: "Pedido armado. Te dejo el link de pago y el comprobante llega a este chat.",
        ficha: { titulo: "Pedido n.º 2310", detalle: "1 campera térmica M · envío a domicilio", estado: "Esperando pago" } },
    ] },
  { id: "colegios", nombre: "Colegios", icono: GraduationCap, color: "#7c3aed", agente: "Secretaría virtual", panel: "Secretaría",
    resumen: "Las familias piden constancias, consultan cuotas y reciben avisos sin llamar a secretaría.",
    cifras: [["Trámites de la semana", "73"], ["Sin intervención", "84 %"]],
    pasos: [
      { de: "persona", texto: "Necesito el certificado de alumno regular para mañana" },
      { de: "agente", texto: "Lo preparo ahora. ¿Es para el alumno de 3.º B?" },
      { de: "persona", texto: "Sí" },
      { de: "agente", texto: "Listo, te lo envío en PDF por acá. Secretaría ya tiene el registro.",
        ficha: { titulo: "Constancia de alumno regular", detalle: "3.º B · entregada por el chat", estado: "Resuelto" } },
    ] },
  { id: "consorcios", nombre: "Consorcios", icono: Building2, color: "#2563eb", agente: "Asistente del edificio", panel: "Administración",
    resumen: "El vecino ve sus expensas, reclama con una foto, reserva el SUM y vota. La administración lo ve al instante.",
    cifras: [["Cobranza del mes", "82 %"], ["Reclamos abiertos", "3"]],
    pasos: [
      { de: "persona", texto: "¿Cuánto debo de expensas?" },
      { de: "agente", texto: "Hola, Marta. Tu unidad 4.º B tiene $ 155.595 para pagar, vence el 10. Subió 8 % por el arreglo del ascensor." },
      { de: "persona", texto: "Hay una pérdida en la cochera 📷" },
      { de: "agente", texto: "Registrado con tu foto en Filtraciones. Seguimiento 7f3a91c2. La administración ya lo tiene.",
        ficha: { titulo: "Pérdida en la cochera", detalle: "Unidad 4.º B · Filtraciones · con foto", estado: "Nuevo" } },
    ] },
];

/**
 * One demo per kind of organization: a conversation playing on a phone and, next to it,
 * the organization's panel receiving the result. Plays while visible; can be paused.
 */
const SolutionsDemoSection = () => {
  const titulo = useId();
  const sinMovimiento = useReducedMotion();
  const zona = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    // Plays only while on screen; where the browser cannot tell, it simply plays.
    if (typeof IntersectionObserver === "undefined" || !zona.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.35 });
    observer.observe(zona.current);
    return () => observer.disconnect();
  }, []);
  const [activa, setActiva] = useState(0);
  const [paso, setPaso] = useState(0);
  const [pausa, setPausa] = useState(false);
  const demo = DEMOS[activa];
  const total = demo.pasos.length;
  const mostrados = sinMovimiento ? total : paso;

  useEffect(() => { setPaso(0); }, [activa]);
  useEffect(() => {
    if (sinMovimiento || pausa || !visible || paso >= total) return undefined;
    const espera = paso === 0 ? 500 : demo.pasos[paso].de === "agente" ? 1700 : 1300;
    const timer = window.setTimeout(() => setPaso((actual) => actual + 1), espera);
    return () => window.clearTimeout(timer);
  }, [paso, pausa, visible, total, demo, sinMovimiento]);

  const escribiendo = !sinMovimiento && !pausa && visible && paso < total && demo.pasos[paso].de === "agente";
  const fichas = demo.pasos.slice(0, mostrados).filter((item) => item.ficha).map((item) => item.ficha!);
  const mover = (delta: number) => setActiva((actual) => (actual + delta + DEMOS.length) % DEMOS.length);

  return <section aria-labelledby={titulo} className="mx-auto w-full max-w-6xl px-4 py-16 sm:py-24">
    <h2 id={titulo} className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">Mirá cómo trabaja en tu rubro</h2>
    <p className="mt-3 max-w-2xl text-lg text-muted-foreground">Una conversación real de punta a punta: lo que escribe la persona y lo que llega, en el acto, al panel de tu organización.</p>

    <div role="tablist" aria-label="Rubros" className="mt-8 flex gap-2 overflow-x-auto pb-1">
      {DEMOS.map((item, index) => { const Icono = item.icono; const elegida = index === activa; return <button key={item.id} role="tab" type="button"
        id={`${titulo}-tab-${item.id}`} aria-selected={elegida} aria-controls={`${titulo}-panel`} tabIndex={elegida ? 0 : -1}
        onClick={() => setActiva(index)} onKeyDown={(event) => { if (event.key === "ArrowRight") mover(1); if (event.key === "ArrowLeft") mover(-1); }}
        className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
          elegida ? "border-transparent text-white" : "border-border text-muted-foreground hover:text-foreground"}`}
        style={elegida ? { backgroundColor: item.color } : undefined}>
        <Icono className="h-4 w-4" aria-hidden="true" />{item.nombre}</button>; })}
    </div>

    <div ref={zona} id={`${titulo}-panel`} role="tabpanel" aria-labelledby={`${titulo}-tab-${demo.id}`} className="mt-8 grid items-center gap-8 lg:grid-cols-[320px_1fr]">
      <div className="mx-auto w-full max-w-[320px] rounded-[2.2rem] border border-border bg-card p-3 shadow-xl" data-testid="solutions-demo-phone">
        <div className="flex items-center gap-3 rounded-t-[1.6rem] px-4 py-3 text-white" style={{ backgroundColor: demo.color }}>
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20"><demo.icono className="h-5 w-5" aria-hidden="true" /></span>
          <span><span className="block text-sm font-semibold">{demo.agente}</span><span className="block text-xs opacity-90">en línea</span></span>
        </div>
        <div className="flex h-[360px] flex-col justify-end gap-2 overflow-hidden rounded-b-[1.6rem] bg-muted/40 p-3" aria-live="off">
          <AnimatePresence initial={false}>
            {demo.pasos.slice(0, mostrados).map((item, index) => <motion.p key={`${demo.id}-${index}`}
              initial={sinMovimiento ? false : { opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.28 }}
              className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-sm shadow-sm ${item.de === "persona" ? "ml-auto rounded-tr-sm text-white" : "rounded-tl-sm border border-border bg-card"}`}
              style={item.de === "persona" ? { backgroundColor: demo.color } : undefined}>
              <span className="sr-only">{item.de === "persona" ? "Persona: " : `${demo.agente}: `}</span>{item.texto}</motion.p>)}
          </AnimatePresence>
          {escribiendo && <p className="flex w-14 items-center justify-center gap-1 rounded-2xl rounded-tl-sm border border-border bg-card px-3 py-2.5" aria-label="Escribiendo">
            {[0, 1, 2].map((punto) => <motion.span key={punto} className="h-1.5 w-1.5 rounded-full bg-muted-foreground"
              animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 0.9, repeat: Infinity, delay: punto * 0.15 }} />)}</p>}
        </div>
      </div>

      <div>
        <p className="text-lg">{demo.resumen}</p>
        <div className="mt-5 rounded-2xl border border-border bg-card p-5" data-testid="solutions-demo-crm">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold">{demo.panel}</p>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: demo.color }} aria-hidden="true" />En vivo</span>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3">{demo.cifras.map(([label, value]) => <div key={label} className="rounded-xl border border-border p-3">
            <dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-0.5 text-xl font-semibold tabular-nums">{value}</dd></div>)}</dl>
          <div className="mt-3 min-h-[84px]">
            <AnimatePresence mode="popLayout">
              {fichas.length ? fichas.map((ficha) => <motion.div key={`${demo.id}-${ficha.titulo}`} layout
                initial={sinMovimiento ? false : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ type: "spring", stiffness: 260, damping: 24 }}
                className="flex items-center justify-between gap-3 rounded-xl border p-3" style={{ borderColor: demo.color }}>
                <span><span className="block text-sm font-medium">{ficha.titulo}</span><span className="block text-xs text-muted-foreground">{ficha.detalle}</span></span>
                <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-medium text-white" style={{ backgroundColor: demo.color }}>{ficha.estado}</span>
              </motion.div>) : <p className="rounded-xl border border-dashed border-border p-3 text-sm text-muted-foreground">Acá aparece lo que entra por el chat.</p>}
            </AnimatePresence>
          </div>
        </div>
        {!sinMovimiento && <div className="mt-4 flex gap-2">
          <button type="button" onClick={() => setPausa((valor) => !valor)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            {pausa ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}{pausa ? "Reproducir" : "Pausar"}</button>
          <button type="button" onClick={() => { setPaso(0); setPausa(false); }}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />Ver de nuevo</button>
        </div>}
        <p className="mt-3 text-xs text-muted-foreground">Ejemplo ilustrativo con datos inventados.</p>
      </div>
    </div>
  </section>;
};

export default SolutionsDemoSection;
