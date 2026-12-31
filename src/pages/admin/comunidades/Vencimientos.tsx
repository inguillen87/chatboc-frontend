import React, { useCallback, useEffect, useId, useState } from 'react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { AlarmClock, CheckCircle2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { mensaje, panel } from './comunidadesApi';
import type { Area } from './areas';

export interface Vencimiento {
  id: number; comunidad_id: number; comunidad: string | null; tipo: string; tipo_texto: string; emoji: string; titulo: string; vence: string;
  dias: number; semaforo: 'vencido' | 'pronto' | 'al_dia'; cada_meses: number | null; proveedor: string | null;
  ultimo: { fecha: string; nota: string | null } | null; veces: number;
}

export const COLOR_SEMAFORO: Record<Vencimiento['semaforo'], string> = { vencido: 'bg-rose-500', pronto: 'bg-amber-500', al_dia: 'bg-emerald-500' };

/** «Venció hace 5 días», «Vence hoy», «Vence en 12 días». */
export const cuandoVence = (dias: number) =>
  dias < 0 ? `Venció hace ${-dias} ${dias === -1 ? 'día' : 'días'}` : dias === 0 ? 'Vence hoy' : `Vence en ${dias} ${dias === 1 ? 'día' : 'días'}`;
const fecha = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

/** The building's recurring duties with a traffic light, for one community. */
export default function Vencimientos({ comunidadId }: { comunidadId: number }) {
  const id = useId();
  const quieto = useMovimientoReducido();
  const base = `/api/v1/comunidades/${comunidadId}/vencimientos`;
  const [datos, setDatos] = useState<{ vencimientos: Vencimiento[]; sugeridos: { tipo: string; texto: string; emoji: string; cada_meses: number | null }[] } | null>(null);
  const [nuevo, setNuevo] = useState<{ tipo: string; texto: string; vence: string; proveedor: string } | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => { try { setDatos(await panel(base)); } catch (e) { setEstado(mensaje(e)); } }, [base]);
  useEffect(() => { void cargar(); }, [cargar]);
  const accion = async (fn: () => Promise<unknown>, listo: string) => {
    setOcupado(true); setEstado(null);
    try { await fn(); setEstado(listo); await cargar(); } catch (e) { setEstado(mensaje(e)); } finally { setOcupado(false); }
  };

  if (!datos) return null;
  const vencidos = datos.vencimientos.filter((v) => v.semaforo === 'vencido').length;
  return <section aria-labelledby={`${id}-t`} className="mt-4 rounded-2xl border border-border bg-card p-5">
    <h3 id={`${id}-t`} className="flex items-center gap-2 font-semibold">
      <span className={`flex h-9 w-9 items-center justify-center rounded-xl text-white ${vencidos ? 'bg-rose-600' : 'bg-emerald-700'}`}><AlarmClock className="h-5 w-5" aria-hidden="true" /></span>
      Vencimientos{vencidos ? <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs text-white">{vencidos} vencido{vencidos === 1 ? '' : 's'}</span> : null}</h3>
    {estado && <p role="status" className="mt-2 rounded-md bg-muted p-2 text-sm">{estado}</p>}
    {!datos.vencimientos.length ? <p className="mt-2 text-sm text-muted-foreground">Cargá los vencimientos del edificio y te avisamos antes de que se pasen.</p>
      : <ul className="mt-3 space-y-2">{datos.vencimientos.map((v, i) => <motion.li key={v.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-muted/50 p-3"
        initial={quieto ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * i }}>
        <span className={`h-3 w-3 shrink-0 rounded-full ${COLOR_SEMAFORO[v.semaforo]} ${v.semaforo === 'vencido' && !quieto ? 'animate-pulse' : ''}`} aria-hidden="true" />
        <span className="min-w-0 flex-1 text-sm"><span className="block font-medium">{v.emoji} {v.titulo}</span>
          <span className="text-xs text-muted-foreground">{cuandoVence(v.dias)} ({fecha(v.vence)}){v.cada_meses ? ` · cada ${v.cada_meses} ${v.cada_meses === 1 ? 'mes' : 'meses'}` : ''}{v.proveedor ? ` · ${v.proveedor}` : ''}
            {v.ultimo ? ` · último: ${fecha(v.ultimo.fecha)}` : ''}</span></span>
        <Button type="button" size="sm" variant={v.semaforo === 'al_dia' ? 'outline' : 'default'} disabled={ocupado} className="gap-1"
          onClick={() => void accion(() => panel(`${base}/${v.id}/hecho`, { method: 'POST', body: {} }), `✅ ${v.titulo}: anotado y reprogramado.`)}>
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />Hecho</Button>
      </motion.li>)}</ul>}
    {datos.sugeridos.length > 0 && !nuevo && <div className="mt-4">
      <p className="text-xs font-semibold text-muted-foreground">Sumá los de siempre:</p>
      <div className="mt-2 flex flex-wrap gap-2">{datos.sugeridos.map((s) => <button key={s.tipo} type="button"
        onClick={() => setNuevo({ tipo: s.tipo, texto: s.texto, vence: '', proveedor: '' })}
        className="flex min-h-10 items-center gap-1 rounded-full border border-dashed border-border px-3 py-1.5 text-sm hover:bg-muted sm:min-h-9"><Plus className="h-3.5 w-3.5" aria-hidden="true" />{s.emoji} {s.texto}</button>)}</div>
    </div>}
    {nuevo && <form className="mt-4 grid gap-2 rounded-xl bg-muted/50 p-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => {
      e.preventDefault();
      void accion(() => panel(base, { method: 'POST', body: { tipo: nuevo.tipo, vence: nuevo.vence, proveedor: nuevo.proveedor || undefined } }), `${nuevo.texto}: cargado.`).then(() => setNuevo(null));
    }}>
      <p className="font-medium sm:col-span-3">{nuevo.texto}</p>
      <label className="text-sm">¿Cuándo vence?<Input type="date" required value={nuevo.vence} onChange={(e) => setNuevo({ ...nuevo, vence: e.target.value })} /></label>
      <label className="text-sm">Quién lo hace (opcional)<Input maxLength={200} value={nuevo.proveedor} onChange={(e) => setNuevo({ ...nuevo, proveedor: e.target.value })} /></label>
      <span className="flex items-end gap-2"><Button type="submit" disabled={ocupado}>Guardar</Button><Button type="button" variant="ghost" onClick={() => setNuevo(null)}>Cancelar</Button></span>
    </form>}
  </section>;
}

/** Across communities: what is overdue or due soon, on the home screen. */
export function VencimientosTablero({ onAbrir }: { onAbrir: (id: number, area?: Area) => void }) {
  const [datos, setDatos] = useState<{ vencimientos: Vencimiento[]; vencidos: number; pronto: number } | null>(null);
  useEffect(() => { panel<typeof datos>('/api/v1/comunidades/tablero/vencimientos').then(setDatos).catch(() => setDatos(null)); }, []);
  if (!datos || !datos.vencimientos.length) return null;
  return <section aria-label="Vencimientos" className="rounded-2xl border border-border bg-card p-5">
    <h2 className="flex items-center gap-2 font-semibold"><AlarmClock className="h-5 w-5 text-rose-500" aria-hidden="true" />Vencimientos
      {datos.vencidos ? <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs text-white">{datos.vencidos} vencidos</span> : null}
      {datos.pronto ? <span className="rounded-full bg-amber-700 px-2 py-0.5 text-xs text-white">{datos.pronto} en 30 días</span> : null}</h2>
    <ul className="mt-3 space-y-1.5">{datos.vencimientos.slice(0, 8).map((v) => <li key={v.id}>
      <button type="button" onClick={() => onAbrir(v.comunidad_id, 'resumen')} className="flex w-full items-center gap-3 rounded-lg p-2 text-left text-sm hover:bg-muted/60">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${COLOR_SEMAFORO[v.semaforo]}`} aria-hidden="true" />
        <span className="min-w-0 flex-1"><span className="block truncate">{v.emoji} {v.titulo}</span><span className="text-xs text-muted-foreground">{v.comunidad}</span></span>
        <span className={`shrink-0 text-xs font-semibold ${v.semaforo === 'vencido' ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-300'}`}>{cuandoVence(v.dias)}</span>
      </button></li>)}</ul>
  </section>;
}
