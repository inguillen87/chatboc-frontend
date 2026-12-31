import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useMovimientoReducido } from "@/hooks/useMovimientoReducido";
import { BatteryFull, Mic, Pause, Play, Signal, Wifi } from "lucide-react";
import { DEMOS } from "./solutionsDemos";

/**
 * The landing's one demo: a phone where a conversation plays for each kind of
 * organization, and the card that reaches the organization's panel lands next to it.
 * It moves on by itself, stops when the person takes over, and can be paused.
 */
const HeroPhoneDemo = () => {
  const sinMovimiento = useMovimientoReducido();
  const zona = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(typeof IntersectionObserver === "undefined");
  const [activa, setActiva] = useState(0);
  const [paso, setPaso] = useState(0);
  const [pausa, setPausa] = useState(false);
  const [manual, setManual] = useState(false);
  const demo = DEMOS[activa];
  const total = demo.pasos.length;
  const mostrados = sinMovimiento ? total : paso;
  const terminada = mostrados >= total;
  const ficha = terminada ? demo.pasos[total - 1].ficha : undefined;

  // The latest message stays in view, like in a chat; the earlier ones remain a scroll away.
  useEffect(() => {
    const caja = lista.current;
    if (!caja) return undefined;
    caja.scrollTop = caja.scrollHeight;
    if (typeof window.requestAnimationFrame !== "function") return undefined;
    const cuadro = window.requestAnimationFrame(() => { caja.scrollTop = caja.scrollHeight; });
    return () => window.cancelAnimationFrame(cuadro);
  }, [activa, mostrados, terminada]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || !zona.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.4 });
    observer.observe(zona.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (sinMovimiento || pausa || !visible) return undefined;
    if (paso < total) {
      const espera = paso === 0 ? 600 : demo.pasos[paso].de === "agente" ? 1700 : 1300;
      const timer = window.setTimeout(() => setPaso((actual) => actual + 1), espera);
      return () => window.clearTimeout(timer);
    }
    if (manual) return undefined; // the person chose this one: stay on it
    const timer = window.setTimeout(() => { setActiva((actual) => (actual + 1) % DEMOS.length); setPaso(0); }, 4200);
    return () => window.clearTimeout(timer);
  }, [paso, pausa, visible, total, demo, sinMovimiento, manual]);

  const elegir = (index: number) => { setActiva((index + DEMOS.length) % DEMOS.length); setPaso(0); setManual(true); setPausa(false); };
  const escribiendo = !sinMovimiento && !pausa && visible && paso < total && demo.pasos[paso].de === "agente";

  return <section ref={zona} aria-label="Demostración por rubro" className="relative mx-auto w-full max-w-[22.5rem]" style={{ isolation: "isolate" }}>
    <div role="tablist" aria-label="Rubros" className="mb-3 flex justify-center gap-2">
      {DEMOS.map((item, index) => { const Icono = item.icono; const elegida = index === activa; return <button key={item.id} type="button" role="tab"
        aria-selected={elegida} aria-label={item.nombre} title={item.nombre} tabIndex={elegida ? 0 : -1} onClick={() => elegir(index)}
        onKeyDown={(event) => { if (event.key === "ArrowRight") elegir(activa + 1); if (event.key === "ArrowLeft") elegir(activa - 1); }}
        className={`flex h-10 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
          elegida ? "border-transparent text-white shadow-lg" : "border-border bg-card/70 text-muted-foreground hover:text-foreground"}`}
        style={elegida ? { backgroundColor: item.color } : undefined}>
        <Icono className="h-4 w-4" aria-hidden="true" />{elegida && <span>{item.nombre}</span>}</button>; })}
    </div>

    <motion.div data-testid="hero-phone" className="relative mx-auto w-[17.25rem] max-w-full"
      animate={sinMovimiento ? undefined : { y: [0, -6, 0] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}>
      {/* Glow in the colour of the organization on screen */}
      <div className="pointer-events-none absolute -inset-6 -z-10 rounded-[4rem] opacity-40 blur-3xl transition-colors duration-700" style={{ backgroundColor: demo.color }} aria-hidden="true" />
      {/* Side buttons */}
      <span className="absolute -left-[3px] top-28 h-8 w-[3px] rounded-l bg-zinc-600" aria-hidden="true" />
      <span className="absolute -left-[3px] top-40 h-14 w-[3px] rounded-l bg-zinc-600" aria-hidden="true" />
      <span className="absolute -right-[3px] top-36 h-20 w-[3px] rounded-r bg-zinc-600" aria-hidden="true" />
      {/* Metal frame, then the black bezel, then the screen */}
      <div className="rounded-[3.1rem] bg-gradient-to-b from-zinc-500 via-zinc-700 to-zinc-800 p-[3px] shadow-[0_30px_60px_-15px_rgba(0,0,0,0.7)]">
        <div className="rounded-[2.95rem] bg-black p-[9px]">
          <div className="relative flex aspect-[9/19] flex-col overflow-hidden rounded-[2.4rem] bg-background">
            <div className="relative flex h-9 shrink-0 items-center justify-between px-6 text-[11px] font-semibold text-white" style={{ backgroundColor: demo.color }} aria-hidden="true">
              <span className="tabular-nums">9:41</span>
              <span className="absolute left-1/2 top-2 h-[18px] w-[84px] -translate-x-1/2 rounded-full bg-black" />
              <span className="flex items-center gap-1"><Signal className="h-3 w-3" /><Wifi className="h-3 w-3" /><BatteryFull className="h-3.5 w-3.5" /></span>
            </div>
        <motion.div key={demo.id} initial={sinMovimiento ? false : { opacity: 0.6 }} animate={{ opacity: 1 }}
          className="flex shrink-0 items-center gap-3 px-4 pb-3 pt-1 text-white" style={{ backgroundColor: demo.color }}>
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20"><demo.icono className="h-5 w-5" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{demo.agente}</span><span className="block text-xs opacity-90">en línea · responde al instante</span></span>
          {!sinMovimiento && <button type="button" onClick={() => setPausa((valor) => !valor)} aria-label={pausa ? "Reproducir la demostración" : "Pausar la demostración"}
            className="-m-1.5 flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20">
            {pausa ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}</span></button>}
        </motion.div>
        {/* Like a real chat: the latest message stays in view and the earlier ones can be scrolled back to. With
            more space between lines (the «Lectura espaciada» aid, or a person's own text spacing) the conversation
            used to be cut at the top of the phone with no way to reach it (WCAG 1.4.12). The first child takes
            the spare room (mt-auto) so short conversations still sit at the bottom. */}
        <div ref={lista} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto bg-muted/40 p-3 [scrollbar-width:thin] [&>:first-child]:mt-auto">
          <AnimatePresence initial={false} mode="popLayout">
            {demo.pasos.slice(0, mostrados).map((item, index) => <motion.p key={`${demo.id}-${index}`} layout
              initial={sinMovimiento ? false : { opacity: 0, y: 14, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.3 }}
              className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-sm shadow-sm ${item.de === "persona" ? "ml-auto rounded-tr-sm text-white" : "rounded-tl-sm border border-border bg-card"}`}
              style={item.de === "persona" ? { backgroundColor: demo.color } : undefined}>
              <span className="sr-only">{item.de === "persona" ? "Persona: " : `${demo.agente}: `}</span>{item.texto}</motion.p>)}
          </AnimatePresence>
          {escribiendo && <p className="flex w-14 items-center justify-center gap-1 rounded-2xl rounded-tl-sm border border-border bg-card px-3 py-2.5" aria-label="Escribiendo">
            {[0, 1, 2].map((punto) => <motion.span key={punto} className="h-1.5 w-1.5 rounded-full bg-muted-foreground"
              animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 0.9, repeat: Infinity, delay: punto * 0.15 }} />)}</p>}
          {terminada && <motion.div initial={sinMovimiento ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="flex flex-wrap gap-1.5 pt-1">
            {DEMOS.filter((_, index) => index !== activa).map((item) => <button key={item.id} type="button" onClick={() => elegir(DEMOS.indexOf(item))}
              className="min-h-9 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
              Ver {item.nombre.toLowerCase()}</button>)}
          </motion.div>}
        </div>
            <div className="flex shrink-0 items-center gap-2 border-t border-border bg-background px-3 py-2" aria-hidden="true">
              <span className="flex-1 rounded-full border border-border bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground">Escribí un mensaje</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-full text-white" style={{ backgroundColor: demo.color }}><Mic className="h-4 w-4" /></span>
            </div>
            <div className="flex h-5 shrink-0 items-center justify-center bg-background" aria-hidden="true"><span className="h-1 w-28 rounded-full bg-foreground/40" /></div>
            {/* A soft reflection across the glass */}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.03] to-white/[0.09]" aria-hidden="true" />
          </div>
        </div>
      </div>
    </motion.div>

    <AnimatePresence>
      {ficha && <motion.div key={`${demo.id}-ficha`} initial={sinMovimiento ? false : { opacity: 0, y: 16, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={sinMovimiento ? undefined : { opacity: 0, y: 8 }} transition={{ type: "spring", stiffness: 240, damping: 22 }}
        className="mt-3 rounded-2xl border bg-card p-3 shadow-xl lg:absolute lg:-left-48 lg:bottom-28 lg:mt-0 lg:w-60" style={{ borderColor: demo.color }}>
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: demo.color }} aria-hidden="true" />Llegó al panel · {demo.panel}</p>
        <p className="mt-1 text-sm font-semibold">{ficha.titulo}</p>
        <p className="text-xs text-muted-foreground">{ficha.detalle}</p>
        <span className="mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium text-white" style={{ backgroundColor: demo.color }}>{ficha.estado}</span>
      </motion.div>}
    </AnimatePresence>
    <p className="mt-2 text-center text-xs text-slate-700 dark:text-slate-300">Ejemplos ilustrativos con datos inventados.</p>
  </section>;
};

export default HeroPhoneDemo;
