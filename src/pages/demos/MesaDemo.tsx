import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Columns2, MessageCircle, type LucideIcon } from 'lucide-react';

import { idSolapa, SolapasPanel } from '@/components/ui/solapas-panel';
import { useAncho } from '@/hooks/useAncho';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { cn } from '@/lib/utils';

export interface LadoDemo {
  id: string; label: string; titulo: string; icon: LucideIcon; nodo: React.ReactNode;
  /** Grows each time something new happens on this side. */
  novedades: number;
  /** What to tell whoever is looking at the other side when that happens. */
  alLlegar: string;
}
interface Props {
  nombre: string; bajada: React.ReactNode; tituloRef: React.Ref<HTMLHeadingElement>; acciones: React.ReactNode;
  lados: [LadoDemo, LadoDemo];
  extras?: Array<{ id: string; label: string; icon: LucideIcon; nodo: React.ReactNode }>;
  cierre: { pregunta: string; whatsapp: string; asistente: string };
  /** Width of each side on a wide screen. */
  columnas?: string;
  /** Brings a side to the front on a phone each time `vez` changes. */
  mostrar?: { lado: string; vez: number };
}

/**
 * The table every public demo shares: who asks and who answers, in one screen.
 * With room, both sides are in view. On a phone they take turns, and each one says when the other has news.
 */
export default function MesaDemo({ nombre, bajada, tituloRef, acciones, lados, extras = [], cierre, columnas = 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]', mostrar }: Props) {
  const ancho = useAncho(), quieto = useMovimientoReducido();
  const [activa, setActiva] = useState(lados[0].id);
  const [vistos, setVistos] = useState<Record<string, number>>(() => Object.fromEntries(lados.map((l) => [l.id, l.novedades])));
  const enLados = lados.some((l) => l.id === activa) || !extras.some((e) => e.id === activa);
  const [a, b] = lados, alFrente = lados.some((l) => l.id === activa) ? activa : a.id;
  useEffect(() => { if (mostrar?.vez) setActiva(mostrar.lado); }, [mostrar?.vez]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setVistos((antes) => {
      const ahora = { ...antes };
      for (const [id, n] of [[a.id, a.novedades], [b.id, b.novedades]] as const) if (enLados && (ancho || id === alFrente)) ahora[id] = n;
      return Object.keys(ahora).every((k) => ahora[k] === antes[k]) ? antes : ahora;
    });
  }, [alFrente, ancho, enLados, a.id, a.novedades, b.id, b.novedades]);

  const otro = enLados && !ancho ? lados.find((l) => l.id !== alFrente && l.novedades > (vistos[l.id] ?? 0)) : undefined;
  const ir = (id: string) => { setActiva(id); if (!ancho) window.scrollTo({ top: 0, behavior: quieto ? 'auto' : 'smooth' }); };
  const solapas = [
    ...(ancho ? [{ id: 'lados', label: 'Los dos lados', icon: Columns2 }] : lados.map((l) => ({ id: l.id, label: l.label, icon: l.icon, aviso: l === otro ? 'Nuevo' : null }))),
    ...extras.map(({ id, label, icon }) => ({ id, label, icon })),
  ];
  const elegida = ancho && enLados ? 'lados' : activa, extra = extras.find((e) => e.id === activa);

  return (
    <div className="min-h-screen bg-[#F1F5F9] px-4 py-5 text-[#0B1B3A] dark:bg-[#0B1220] dark:text-slate-100 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="min-w-0"><h1 ref={tituloRef} tabIndex={-1} className="text-balance text-2xl font-black outline-none sm:text-4xl">{nombre}</h1><p className="text-sm text-slate-600 dark:text-slate-300 sm:text-base">{bajada}</p></div>
          <div className="flex flex-wrap items-start gap-2">{acciones}</div>
        </div>
        {solapas.length > 1 ? <SolapasPanel nombre="Partes de la demostración" panelId="mesa-demo" activa={elegida} onCambiar={(id) => ir(id === 'lados' ? a.id : id)} solapas={solapas} className="mt-3" /> : null}

        <div id="mesa-demo" role={solapas.length > 1 ? 'tabpanel' : undefined} aria-labelledby={solapas.length > 1 ? idSolapa('mesa-demo', elegida) : undefined} className="mt-2 lg:mt-4">
          {/* Takes the place of the title, so it covers nothing and nothing jumps. */}
          <div role="status" className={cn('sticky top-[4.5rem] z-20', otro && 'mb-3')}>
            <AnimatePresence>{otro ? <motion.button key={otro.id} type="button" onClick={() => ir(otro.id)} initial={quieto ? false : { opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 26 }}
              className="group flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#FFB547] px-4 font-bold text-[#0B1B3A] shadow-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-sky-600">
              {otro.alLlegar}<ArrowRight aria-hidden="true" className="h-5 w-5 transition-transform group-hover:translate-x-1 motion-reduce:transform-none" /></motion.button> : null}</AnimatePresence>
          </div>
          {/* Both sides stay mounted, so the conversation goes on while the other one is in view. */}
          <div className={cn('grid gap-5', columnas, !enLados && 'hidden')}>
            {lados.map((l) => <section key={l.id} aria-label={l.titulo} className={cn('min-w-0', !ancho && l.id !== alFrente && 'hidden')}>
              <h2 className={otro ? 'sr-only' : 'mb-3 flex min-h-12 items-center text-lg font-bold lg:min-h-0'}>{l.titulo}</h2>{l.nodo}</section>)}
          </div>
          {extra ? <div key={extra.id} className="rounded-3xl bg-white p-4 text-foreground shadow-sm dark:bg-slate-900 sm:p-6">{extra.nodo}</div> : null}
        </div>

        <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#0B1B3A] p-5 text-white sm:px-8">
          <h2 className="text-balance text-xl font-black sm:text-2xl">{cierre.pregunta}</h2>
          <div className="flex flex-wrap gap-3">
            <a href={cierre.whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#25D366] px-5 font-bold text-[#0B1B3A] transition-transform hover:-translate-y-0.5 motion-reduce:transform-none"><MessageCircle className="h-5 w-5" aria-hidden="true" />Escribinos por WhatsApp</a>
            <a href={cierre.asistente} className="inline-flex min-h-12 items-center rounded-2xl border-2 border-white/40 px-5 font-bold hover:bg-white/10">Probar el asistente completo</a>
          </div>
        </section>
      </div>
    </div>
  );
}
