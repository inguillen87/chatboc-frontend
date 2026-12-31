import React from 'react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { BadgeCheck, Clock, PiggyBank, ShieldCheck } from 'lucide-react';
import { traducir } from './idioma';
import type { Clave, Idioma } from './idioma';

export interface Presupuesto {
  id: number; proveedor: string; importe: string; plazo_dias: number | null; garantia_meses: number | null; detalle: string | null;
  elegido: boolean; mas_barato: boolean; mas_rapido: boolean; mas_garantia: boolean; sobre_el_menor_pct: number;
}

const plata = (valor: string, moneda: string) => {
  const n = Number(valor);
  try { return n.toLocaleString('es-AR', { style: 'currency', currency: moneda, maximumFractionDigits: 0 }); }
  catch { return `${moneda} ${n.toLocaleString('es-AR', { maximumFractionDigits: 0 })}`; }
};

/** Quotes for one work, side by side: a bar per provider scaled to the highest, and what each one wins at. */
export default function ComparadorPresupuestos({ presupuestos, moneda, idioma = 'es', acciones }: {
  presupuestos: Presupuesto[]; moneda: string; idioma?: Idioma; acciones?: (p: Presupuesto) => React.ReactNode;
}) {
  const quieto = useMovimientoReducido();
  const t = (clave: Clave, vars?: Record<string, string | number>) => traducir(idioma, clave, vars);
  if (!presupuestos.length) return null;
  const mayor = Math.max(...presupuestos.map((p) => Number(p.importe)), 1);
  const hayElegido = presupuestos.some((p) => p.elegido);

  return <div className="mt-3 rounded-2xl border border-border bg-background p-3">
    <p className="text-sm font-bold">{t('presupuestosComparados')}</p>
    <ul className="mt-2 space-y-3">{presupuestos.map((p, i) => {
      const apagado = hayElegido && !p.elegido;
      return <motion.li key={p.id} initial={quieto ? false : { opacity: 0, x: -12 }} animate={{ opacity: apagado ? 0.55 : 1, x: 0 }} transition={{ delay: i * 0.08 }}
        className={`rounded-xl p-3 ${p.elegido ? 'bg-emerald-50 ring-2 ring-emerald-500 dark:bg-emerald-950/30' : 'bg-muted/50'}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="font-bold">{p.proveedor}</p>
          <p className="text-lg font-black tabular-nums">{plata(p.importe, moneda)}
            {p.sobre_el_menor_pct > 0 && <span className="ml-1.5 text-xs font-semibold text-muted-foreground">{t('sobreElMenor', { p: p.sobre_el_menor_pct })}</span>}</p>
        </div>
        <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <motion.div className={`h-full rounded-full ${p.elegido ? 'bg-emerald-500' : p.mas_barato ? 'bg-gradient-to-r from-emerald-400 to-teal-500' : 'bg-gradient-to-r from-amber-400 to-orange-500'}`}
            initial={quieto ? false : { width: 0 }} animate={{ width: `${Math.max(6, (Number(p.importe) * 100) / mayor)}%` }}
            transition={{ type: 'spring', stiffness: 90, damping: 18, delay: 0.1 + i * 0.08 }} />
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold">
          {p.elegido && <span className="flex items-center gap-1 rounded-full bg-emerald-700 px-2 py-0.5 text-white"><BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />{t('elegido')}</span>}
          {p.mas_barato && <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"><PiggyBank className="h-3.5 w-3.5" aria-hidden="true" />{t('masBarato')}</span>}
          {p.mas_rapido && <span className="flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200"><Clock className="h-3.5 w-3.5" aria-hidden="true" />{t('masRapido')}</span>}
          {p.mas_garantia && <span className="flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />{t('masGarantia')}</span>}
          {p.plazo_dias && <span className="rounded-full bg-background px-2 py-0.5 text-muted-foreground">{t('plazoDias', { n: p.plazo_dias })}</span>}
          {p.garantia_meses && <span className="rounded-full bg-background px-2 py-0.5 text-muted-foreground">{t('garantiaMeses', { n: p.garantia_meses })}</span>}
        </div>
        {p.detalle && <p className="mt-1.5 text-xs text-muted-foreground">{p.detalle}</p>}
        {acciones?.(p)}
      </motion.li>;
    })}</ul>
  </div>;
}
