import React from 'react';
import { motion } from 'framer-motion';

import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { cn } from '@/lib/utils';
import { ETAPAS, nombreEtapa } from './etapas';

interface Props { cuentas: Record<string, number>; activa: string | null; onElegir: (etapa: string | null) => void }

/** The road of every deal, as columns that answer to the pointer. Each one filters the list below. */
export default function EmbudoEtapas({ cuentas, activa, onElegir }: Props) {
  const quieto = useMovimientoReducido();
  const extras = Object.keys(cuentas).filter((id) => !ETAPAS.some((e) => e.id === id) && cuentas[id] > 0).map((id) => ({ id, nombre: nombreEtapa(id) }));
  const columnas = [...ETAPAS, ...extras], total = columnas.reduce((n, c) => n + (cuentas[c.id] ?? 0), 0), mayor = Math.max(1, ...columnas.map((c) => cuentas[c.id] ?? 0));
  return (
    <div role="group" aria-label="Etapas" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
      {columnas.map(({ id, nombre }) => {
        const n = cuentas[id] ?? 0, elegida = activa === id, parte = total ? Math.round((n / total) * 100) : 0;
        return (
          <button key={id} type="button" aria-pressed={elegida} disabled={!n && !elegida} onClick={() => onElegir(elegida ? null : id)} title={`${parte} % del total`}
            className={cn('group relative flex h-20 min-w-[5.9rem] flex-1 flex-col justify-end overflow-hidden rounded-xl border px-2.5 pb-2 text-left transition-[border-color,transform] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary motion-reduce:transform-none',
              elegida ? 'border-primary' : 'border-border', n ? 'hover:-translate-y-0.5 hover:border-primary/60' : 'cursor-default')}>
            <motion.span aria-hidden="true" initial={quieto ? false : { scaleY: 0 }} animate={{ scaleY: n / mayor }} transition={{ duration: quieto ? 0 : 0.45, ease: 'easeOut' }}
              className={cn('absolute inset-0 origin-bottom transition-colors', id === 'ganado' ? 'bg-emerald-500/20 group-hover:bg-emerald-500/30' : id === 'perdido' ? 'bg-muted group-hover:bg-muted/80' : elegida ? 'bg-primary/20' : 'bg-primary/10 group-hover:bg-primary/20')} />
            <strong className="relative text-xl font-bold leading-none tabular-nums text-foreground">{n}</strong>
            <span className="relative mt-1 text-xs font-medium leading-tight text-foreground">{nombre}</span>
          </button>
        );
      })}
    </div>
  );
}
