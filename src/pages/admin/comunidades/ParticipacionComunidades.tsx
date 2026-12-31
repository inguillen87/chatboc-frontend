import React, { useEffect, useId, useState } from 'react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { HeartHandshake } from 'lucide-react';
import { panel } from './comunidadesApi';
import type { Area } from './areas';

interface Fila {
  comunidad_id: number; comunidad: string; tipo: string; unidades: number; participan: number; participacion_pct: number;
  votos: number; avisos_leidos: number; reclamos: number; recomendaciones: number; obras_en_curso: number; publicaciones: number;
}
interface Tablero { dias: number; comunidades: Fila[]; total: { unidades: number; participan: number; participacion_pct: number; oficios_en_red: number } }

/** Green when most of the community takes part, amber halfway, rose when few do. */
export const colorParticipacion = (pct: number) => (pct >= 50 ? 'bg-emerald-500' : pct >= 20 ? 'bg-amber-500' : 'bg-rose-500');

/** «Comunidades vivas»: which communities take part and which need a push, at a glance. */
export default function ParticipacionComunidades({ onAbrir }: { onAbrir: (id: number, area?: Area) => void }) {
  const id = useId();
  const reducir = useMovimientoReducido();
  const [datos, setDatos] = useState<Tablero | null>(null);
  useEffect(() => { panel<Tablero>('/api/v1/comunidades/tablero/participacion').then(setDatos).catch(() => setDatos(null)); }, []);
  if (!datos || !datos.comunidades.length) return null;

  return <section aria-labelledby={`${id}-t`} className="rounded-2xl border border-border bg-card p-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 id={`${id}-t`} className="flex items-center gap-2 font-semibold">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-orange-500 text-white"><HeartHandshake className="h-5 w-5" aria-hidden="true" /></span>
          Comunidades vivas</h2>
        <p className="mt-1 text-sm text-muted-foreground">Unidades que votaron, leyeron avisos, avisaron problemas o recomendaron oficios en los últimos {datos.dias} días.</p>
      </div>
      <p className="text-right"><span className="block text-3xl font-black tabular-nums">{datos.total.participacion_pct} %</span>
        <span className="text-xs text-muted-foreground">{datos.total.participan} de {datos.total.unidades} unidades · {datos.total.oficios_en_red} oficios en la red</span></p>
    </div>
    <ul className="mt-4 space-y-3">{datos.comunidades.map((f, i) => <li key={f.comunidad_id}>
      <button type="button" onClick={() => onAbrir(f.comunidad_id, 'vida')} className="w-full rounded-xl p-2 text-left hover:bg-muted/60"
        aria-label={`${f.comunidad}: participa el ${f.participacion_pct} %. Abrir Vida en común`}>
        <span className="flex items-center justify-between gap-3 text-sm"><span className="truncate font-medium">{f.comunidad}</span>
          <span className="shrink-0 font-bold tabular-nums">{f.participacion_pct} %</span></span>
        <span className="mt-1 block h-2.5 overflow-hidden rounded-full bg-muted">
          <motion.span className={`block h-full rounded-full ${colorParticipacion(f.participacion_pct)}`} initial={reducir ? false : { width: 0 }}
            animate={{ width: `${Math.max(f.participacion_pct, 2)}%` }} transition={{ duration: 0.7, delay: 0.06 * i }} /></span>
        <span className="mt-1.5 flex flex-wrap gap-1.5 text-xs text-foreground/80">
          {([[f.votos, 'voto', 'votos'], [f.avisos_leidos, 'aviso leído', 'avisos leídos'], [f.reclamos, 'reclamo', 'reclamos'],
            [f.obras_en_curso, 'obra en curso', 'obras en curso'], [f.publicaciones, 'en el mercado', 'en el mercado'],
            [f.recomendaciones, 'recomendación', 'recomendaciones']] as [number, string, string][]).filter(([n]) => n > 0)
            .map(([n, uno, varios]) => <span key={varios} className="rounded-full bg-muted px-2 py-0.5">{n} {n === 1 ? uno : varios}</span>)}
          {f.participacion_pct < 20 && <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-semibold text-rose-800 dark:text-rose-300">Mandales el portal</span>}
        </span>
      </button></li>)}</ul>
  </section>;
}
