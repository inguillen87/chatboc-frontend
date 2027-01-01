import React, { useId, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { CalendarClock, CheckCircle2, Hourglass, MapPin, Plus, Trophy, User, X } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { traducir } from './idioma';
import type { Clave, Idioma } from './idioma';

export interface Actividad {
  id: number; nombre: string; detalle: string | null; horario: string | null; lugar: string | null; a_cargo: string | null;
  cupo: number | null; cuota: string | null; inscriptos: number; en_espera: number; quedan: number | null;
  mias?: { id: number; nombre: string; estado: string; puesto: number | null }[];
}

const plata = (valor: string, moneda: string) => {
  const n = Number(valor);
  try { return n.toLocaleString('es-AR', { style: 'currency', currency: moneda, maximumFractionDigits: 0 }); }
  catch { return `${moneda} ${n.toLocaleString('es-AR', { maximumFractionDigits: 0 })}`; }
};

/** «Actividades»: sign up people of one's home with one tap; a full activity becomes a waiting list. */
export default function Actividades({ token, comunidadId, actividades, moneda, opciones, idioma = 'es', onCambio, onFestejo }: {
  token: string; comunidadId: number; actividades: Actividad[]; moneda: string; opciones: Record<string, unknown>; idioma?: Idioma;
  onCambio: (lista: Actividad[]) => void; onFestejo?: (texto: string) => void;
}) {
  const id = useId();
  const quieto = useMovimientoReducido();
  const t = (clave: Clave, vars?: Record<string, string | number>) => traducir(idioma, clave, vars);
  const base = `/api/v1/comunidades/vecino/${encodeURIComponent(token)}/actividades`;
  const [otro, setOtro] = useState<{ id: number; nombre: string } | null>(null);
  const [ocupado, setOcupado] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!actividades.length) return null;

  const pedir = async (a: Actividad, path: string, body: Record<string, unknown>, festejo?: (nueva: Actividad) => string) => {
    setOcupado(a.id); setError(null);
    try {
      const { actividad } = await apiFetch<{ actividad: Actividad }>(`${base}/${a.id}/${path}`, { ...opciones, method: 'POST', body: { comunidad_id: comunidadId, ...body } });
      onCambio(actividades.map((x) => (x.id === a.id ? actividad : x))); setOtro(null);
      if (festejo) onFestejo?.(festejo(actividad));
    } catch (e) {
      setError((e as { body?: { reason_code?: string } })?.body?.reason_code === 'inscripcion_repetida' ? t('yaAnotado') : t('noSePudo'));
    } finally { setOcupado(null); }
  };
  const anotar = (a: Actividad, nombre?: string) => pedir(a, 'inscripcion', nombre ? { nombre } : {},
    (nueva) => (nueva.mias?.at(-1)?.estado === 'espera' ? '⏳ ' + t('sinLugar') : '🙌 ' + a.nombre));

  return <section id="actividades" aria-labelledby={`${id}-t`} className="scroll-mt-24 rounded-3xl bg-card p-5 shadow-sm">
    <h2 id={`${id}-t`} className="flex items-center gap-2 text-lg font-bold">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white"><Trophy className="h-5 w-5" aria-hidden="true" /></span>{t('actividades')}</h2>
    <p className="mt-1 text-sm text-muted-foreground">{t('actividadesLead')}</p>

    <ul className="mt-4 space-y-3">{actividades.map((a, i) => {
      const mias = a.mias ?? [];
      const llena = a.quedan === 0;
      const pct = a.cupo ? Math.min(100, Math.round((a.inscriptos * 100) / a.cupo)) : null;
      return <motion.li key={a.id} initial={quieto ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
        className="rounded-2xl border border-border bg-background p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="text-base font-bold leading-snug">{a.nombre}</p>
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${llena ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'}`}>
            {llena ? t('sinLugar') : a.quedan != null ? t('quedanLugares', { n: a.quedan }) : t('lugaresLibres')}</span>
        </div>
        {a.detalle && <p className="mt-1 text-sm text-muted-foreground">{a.detalle}</p>}
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-muted-foreground">
          {a.horario && <li className="flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />{a.horario}</li>}
          {a.lugar && <li className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{a.lugar}</li>}
          {a.a_cargo && <li className="flex items-center gap-1"><User className="h-3.5 w-3.5" aria-hidden="true" />{a.a_cargo}</li>}
          {a.cuota && Number(a.cuota) > 0 && <li>{t('cuotaMes', { m: plata(a.cuota, moneda) })}</li>}
        </ul>
        {pct != null && <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={a.cupo ?? 0} aria-valuenow={a.inscriptos} aria-label={a.nombre}>
          <motion.div className={`h-full rounded-full ${llena ? 'bg-amber-500' : 'bg-gradient-to-r from-indigo-500 to-violet-500'}`}
            initial={quieto ? false : { width: 0 }} animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 100, damping: 18 }} /></div>}

        <AnimatePresence initial={false}>{mias.map((m) => <motion.div key={m.id} layout={!quieto} initial={quieto ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
          className={`mt-2 flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${m.estado === 'espera' ? 'bg-amber-50 dark:bg-amber-950/30' : 'bg-emerald-50 dark:bg-emerald-950/30'}`}>
          {m.estado === 'espera' ? <Hourglass className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" /> : <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />}
          <span className="min-w-0 flex-1 truncate"><span className="font-bold">{m.nombre}</span> · {m.estado === 'espera' ? t('enEspera', { n: m.puesto ?? 1 }) : t('anotado')}</span>
          <button type="button" disabled={ocupado === a.id} onClick={() => void pedir(a, `inscripcion/${m.id}/baja`, {})} aria-label={`${t('darDeBaja')}: ${m.nombre}`}
            className="rounded-full p-1.5 text-muted-foreground hover:text-destructive"><X className="h-4 w-4" aria-hidden="true" /></button>
        </motion.div>)}</AnimatePresence>

        {otro?.id === a.id ? <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void anotar(a, otro.nombre.trim()); }}>
          <input autoFocus required maxLength={120} aria-label={t('nombreQuien')} placeholder={t('nombreQuien')} value={otro.nombre}
            onChange={(e) => setOtro({ id: a.id, nombre: e.target.value })} className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-background px-3" />
          <button type="submit" disabled={ocupado === a.id || !otro.nombre.trim()} className="rounded-xl bg-indigo-600 px-4 font-bold text-white transition-transform active:scale-95 disabled:opacity-60">{t('anotar')}</button>
        </form> : <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {!mias.length && <motion.button type="button" whileTap={quieto ? undefined : { scale: 0.92 }} disabled={ocupado === a.id} onClick={() => void anotar(a)}
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-indigo-600 px-4 text-sm font-bold text-white shadow-md transition-colors hover:bg-indigo-700 disabled:opacity-60">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />{t('anotarme')}</motion.button>}
          <button type="button" onClick={() => setOtro({ id: a.id, nombre: '' })}
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-indigo-50 px-4 text-sm font-bold text-indigo-700 transition-colors hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-200">
            <Plus className="h-4 w-4" aria-hidden="true" />{t('anotarOtro')}</button>
        </div>}
      </motion.li>;
    })}</ul>
    {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
  </section>;
}
