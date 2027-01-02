import React, { useState } from 'react';
import { motion } from 'framer-motion';

import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { cn } from '@/lib/utils';
import { formatTicketStatusLabel } from '@/utils/ticketStatus';

interface Tramo { id: string; nombre: string; cuantos: number; color: string }
const COLOR: Array<[RegExp, string]> = [
  [/nuevo|abierto|recibido|open/, 'bg-blue-600 dark:bg-blue-400'], [/proceso|curso|asignado|contactado/, 'bg-violet-600 dark:bg-violet-400'],
  [/pendiente|espera|revision/, 'bg-amber-500'], [/resuelto|cerrado|completado|finalizado|closed/, 'bg-emerald-600 dark:bg-emerald-500'],
];

/** The states that arrived, with their count; anything that is not a state with a number is left out. */
export function leerEstados(filas: unknown): Tramo[] {
  if (!Array.isArray(filas)) return [];
  const tramos = filas.flatMap((fila): Tramo[] => {
    const f = fila as { id?: unknown; label?: unknown; count?: unknown } | null, id = typeof f?.id === 'string' ? f.id.trim() : '', cuantos = f?.count;
    if (!id || typeof cuantos !== 'number' || !Number.isSafeInteger(cuantos) || cuantos <= 0) return [];
    return [{ id, nombre: formatTicketStatusLabel(id), cuantos, color: COLOR.find(([patron]) => patron.test(id.toLowerCase()))?.[1] ?? 'bg-slate-500 dark:bg-slate-400' }];
  });
  // Two internal states that people read with the same name are one state for them.
  return tramos.reduce<Tramo[]>((juntos, tramo) => {
    const igual = juntos.find((otro) => otro.nombre === tramo.nombre);
    if (!igual) return [...juntos, { ...tramo }];
    igual.cuantos += tramo.cuantos;
    if (tramo.id.length > igual.id.length) igual.id = tramo.id;
    return juntos;
  }, []);
}

/** All the cases in one bar. Pointing at a state lights it up; pressing it opens those cases. */
export default function EstadosCasos({ estados, onAbrir }: { estados: Tramo[]; onAbrir?: (estado: string) => void }) {
  const quieto = useMovimientoReducido();
  const [foco, setFoco] = useState<string | null>(null);
  const total = estados.reduce((suma, e) => suma + e.cuantos, 0);
  if (!total) return null;
  const marcar = (id: string | null) => ({ onMouseEnter: () => setFoco(id), onMouseLeave: () => setFoco(null) });
  return (
    <section aria-label="Cómo están los casos" className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
      <h3 className="flex items-baseline justify-between gap-2 text-base font-semibold text-foreground">Cómo están los casos<span className="text-sm font-normal tabular-nums text-muted-foreground">{total} en total</span></h3>
      <div aria-hidden="true" className="mt-3 flex h-5 gap-0.5 overflow-hidden rounded-full">
        {estados.map((e) => <motion.span key={e.id} {...marcar(e.id)} initial={quieto ? false : { width: 0 }} animate={{ width: `${(e.cuantos / total) * 100}%` }} transition={{ duration: quieto ? 0 : 0.5, ease: 'easeOut' }}
          className={cn('min-w-1 transition-opacity', e.color, foco && foco !== e.id && 'opacity-30')} />)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-1">
        {estados.map((e) => {
          const parte = Math.round((e.cuantos / total) * 100), contenido = <><span aria-hidden="true" className={cn('h-2.5 w-2.5 shrink-0 rounded-full', e.color)} />{e.nombre}<strong className="tabular-nums">{e.cuantos}</strong></>;
          const clase = 'inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1.5 text-sm text-foreground sm:min-h-9';
          return <li key={e.id} {...marcar(e.id)}>{onAbrir ? <button type="button" title={`${parte} % de los casos`} aria-label={`${e.nombre}: ${e.cuantos}. Ver esos casos`} onFocus={() => setFoco(e.id)} onBlur={() => setFoco(null)} onClick={() => onAbrir(e.id)}
            className={cn(clase, 'transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary')}>{contenido}</button> : <span className={clase}>{contenido}</span>}</li>;
        })}
      </ul>
    </section>
  );
}
