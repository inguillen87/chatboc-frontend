import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { ChevronRight, Target } from 'lucide-react';
import { panel } from './comunidadesApi';
import type { Area } from './areas';

interface Prioridad { peso: number; emoji: string; titulo: string; detalle: string; comunidad_id: number | null; comunidad: string | null; area: Area; color: string }

export const COLOR_PRIORIDAD: Record<string, string> = {
  rose: 'border-l-rose-500 bg-rose-500/5', amber: 'border-l-amber-500 bg-amber-500/5', sky: 'border-l-sky-500 bg-sky-500/5',
  violet: 'border-l-violet-500 bg-violet-500/5', emerald: 'border-l-emerald-500 bg-emerald-500/5',
};

/** «Prioridades de hoy»: the to-do list the data writes; one tap opens the place that solves each item. */
export default function Prioridades({ onAbrir, primera }: { onAbrir: (id: number, area?: Area) => void; primera?: number }) {
  const quieto = useMovimientoReducido();
  const [datos, setDatos] = useState<{ prioridades: Prioridad[]; total: number } | null>(null);
  useEffect(() => { panel<typeof datos>('/api/v1/comunidades/tablero/prioridades').then(setDatos).catch(() => setDatos(null)); }, []);
  if (!datos) return null;
  if (!datos.prioridades.length) return <section aria-label="Prioridades de hoy" className="mb-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm font-medium">
    ✅ Nada urgente hoy: todo en orden.</section>;
  return <section aria-labelledby="prioridades-t" className="mb-4 rounded-2xl border border-border bg-card p-5">
    <h2 id="prioridades-t" className="flex items-center gap-2 font-semibold"><Target className="h-5 w-5 text-rose-500" aria-hidden="true" />Prioridades de hoy
      <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{datos.total}</span></h2>
    <ul className="mt-3 grid gap-2 md:grid-cols-2">{datos.prioridades.map((p, i) => <motion.li key={`${p.titulo}-${i}`}
      initial={quieto ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}>
      <button type="button" disabled={!p.comunidad_id && !primera} onClick={() => { const id = p.comunidad_id ?? primera; if (id) onAbrir(id, p.area); }}
        className={`flex w-full items-center gap-3 rounded-xl border-l-4 p-3 text-left transition hover:shadow-md ${COLOR_PRIORIDAD[p.color] ?? COLOR_PRIORIDAD.sky}`}>
        <span className="text-2xl" aria-hidden="true">{p.emoji}</span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{p.titulo}</span>
          <span className="block text-xs text-muted-foreground">{p.comunidad ? `${p.comunidad} · ` : ''}{p.detalle}</span></span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button></motion.li>)}</ul>
  </section>;
}
