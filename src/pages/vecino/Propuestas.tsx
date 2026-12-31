import React, { useId, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { Lightbulb, Plus, ThumbsUp, Trophy } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { traducir } from './idioma';
import type { Clave, Idioma } from './idioma';

export interface Propuesta {
  id: number; titulo: string; detalle: string | null; estado: string; estado_texto: string; respuesta: string | null;
  fecha: string | null; apoyos: number; meta: number; para_asamblea: boolean; mia?: boolean; apoyada?: boolean;
}

const ESTADO_COLOR: Record<string, string> = {
  abierta: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  en_estudio: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  aceptada: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  descartada: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

/** «Ideas para la comunidad»: propose, back with one tap, see how close it is to the assembly. */
export default function Propuestas({ token, comunidadId, propuestas, opciones, idioma = 'es', onCambio, onFestejo }: {
  token: string; comunidadId: number; propuestas: Propuesta[]; opciones: Record<string, unknown>; idioma?: Idioma;
  onCambio: (lista: Propuesta[]) => void; onFestejo?: (texto: string) => void;
}) {
  const id = useId();
  const quieto = useMovimientoReducido();
  const t = (clave: Clave, vars?: Record<string, string | number>) => traducir(idioma, clave, vars);
  const base = `/api/v1/comunidades/vecino/${encodeURIComponent(token)}/propuestas`;
  const [form, setForm] = useState<null | { titulo: string; detalle: string }>(null);
  const [ocupado, setOcupado] = useState<number | 'nueva' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const meta = propuestas[0]?.meta ?? 2;

  const publicar = async (event: React.FormEvent) => {
    event.preventDefault(); if (!form) return;
    setOcupado('nueva'); setError(null);
    try {
      const { propuesta } = await apiFetch<{ propuesta: Propuesta }>(base, { ...opciones, method: 'POST',
        body: { comunidad_id: comunidadId, titulo: form.titulo.trim(), detalle: form.detalle.trim() || undefined } });
      onCambio([propuesta, ...propuestas]); setForm(null); onFestejo?.('💡 +15 ⭐');
    } catch (e) {
      const codigo = (e as { body?: { reason_code?: string } })?.body?.reason_code;
      setError(codigo === 'propuesta_demasiadas' ? t('propuestasLimite') : t('noSePudo'));
    } finally { setOcupado(null); }
  };
  const apoyar = async (p: Propuesta) => {
    setOcupado(p.id); setError(null);
    try {
      const { propuesta } = await apiFetch<{ propuesta: Propuesta }>(`${base}/${p.id}/apoyo`, { ...opciones, method: 'POST', body: { comunidad_id: comunidadId } });
      onCambio(propuestas.map((x) => (x.id === p.id ? propuesta : x)));
      if (propuesta.apoyada) onFestejo?.(propuesta.para_asamblea && !p.para_asamblea ? '🏛️ ' + t('paraAsamblea') : '👍 +3 ⭐');
    } catch { setError(t('noSePudo')); } finally { setOcupado(null); }
  };

  return <section id="propuestas" aria-labelledby={`${id}-t`} className="scroll-mt-24 rounded-3xl bg-card p-5 shadow-sm">
    <h2 id={`${id}-t`} className="flex items-center gap-2 text-lg font-bold">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-700 text-white"><Lightbulb className="h-5 w-5" aria-hidden="true" /></span>{t('propuestas')}</h2>
    <p className="mt-1 text-sm text-muted-foreground">{t('propuestasLead', { p: meta })}</p>

    {!propuestas.length && !form && <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-center text-sm font-semibold text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">{t('sinPropuestas')}</p>}

    <ul className="mt-4 space-y-3">{propuestas.map((p) => {
      const pct = Math.min(100, Math.round((p.apoyos * 100) / Math.max(1, p.meta)));
      const abierta = p.estado === 'abierta';
      return <motion.li key={p.id} layout={!quieto} className="rounded-2xl border border-border bg-background p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${ESTADO_COLOR[p.estado] ?? ESTADO_COLOR.abierta}`}>{p.estado_texto}</span>
          {p.mia && <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-bold text-violet-800 dark:bg-violet-900/40 dark:text-violet-200">{t('tuPropuesta')}</span>}
          {p.para_asamblea && <span className="flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-bold text-white"><Trophy className="h-3 w-3" aria-hidden="true" />{t('paraAsamblea')}</span>}
        </div>
        <p className="mt-2 text-base font-bold leading-snug">{p.titulo}</p>
        {p.detalle && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{p.detalle}</p>}
        <div className="mt-3 flex items-center gap-3">
          <div className="flex-1">
            <div className="h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={p.meta} aria-valuenow={p.apoyos}
              aria-label={t('apoyosDe', { n: p.apoyos, m: p.meta })}>
              <motion.div className={`h-full rounded-full ${p.para_asamblea ? 'bg-emerald-500' : 'bg-gradient-to-r from-amber-400 to-orange-500'}`}
                initial={quieto ? false : { width: 0 }} animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 120, damping: 18 }} />
            </div>
            <p className="mt-1 text-xs font-semibold text-muted-foreground">{t('apoyosDe', { n: p.apoyos, m: p.meta })}</p>
          </div>
          {abierta && !p.mia && <motion.button type="button" whileTap={quieto ? undefined : { scale: 0.88 }} disabled={ocupado === p.id}
            aria-pressed={!!p.apoyada} onClick={() => void apoyar(p)}
            className={`flex min-h-11 items-center gap-1.5 rounded-2xl px-4 text-sm font-bold shadow-sm transition-colors disabled:opacity-60 ${p.apoyada
              ? 'bg-amber-700 text-white' : 'bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200'}`}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={p.apoyada ? 'si' : 'no'} initial={quieto ? false : { scale: 0.4, rotate: -30 }} animate={{ scale: 1, rotate: 0 }}
                className="inline-flex"><ThumbsUp className={`h-4 w-4 ${p.apoyada ? 'fill-current' : ''}`} aria-hidden="true" /></motion.span>
            </AnimatePresence>
            {p.apoyada ? t('apoyada') : t('apoyar')}</motion.button>}
        </div>
        {p.respuesta && <div className="mt-3 rounded-xl border-l-4 border-sky-500 bg-sky-50 p-3 text-sm dark:bg-sky-950/30">
          <p className="text-xs font-bold text-sky-800 dark:text-sky-200">{t('respuestaAdmin')}</p><p className="mt-0.5 whitespace-pre-line">{p.respuesta}</p></div>}
      </motion.li>;
    })}</ul>

    {!form ? <button type="button" onClick={() => setForm({ titulo: '', detalle: '' })}
      className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-700 px-3 py-3.5 text-base font-bold text-white shadow-md transition-all hover:-translate-y-0.5 hover:bg-amber-800 active:scale-95">
      <Plus className="h-5 w-5" aria-hidden="true" />{t('proponer')}</button>
      : <form onSubmit={publicar} className="mt-4 grid gap-3 rounded-2xl bg-muted/60 p-3">
        <input aria-label={t('tituloPropuesta')} required maxLength={120} autoFocus value={form.titulo} placeholder={t('tituloPropuesta')}
          onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="h-12 rounded-xl border border-input bg-background px-3 text-base" />
        <textarea aria-label={t('detallePropuesta')} maxLength={1000} rows={3} value={form.detalle} placeholder={t('detallePropuesta')}
          onChange={(e) => setForm({ ...form, detalle: e.target.value })} className="rounded-xl border border-input bg-background px-3 py-2" />
        <div className="flex gap-2"><button type="submit" disabled={ocupado === 'nueva' || !form.titulo.trim()} className="flex-1 rounded-xl bg-amber-700 py-3 font-bold text-white transition-transform active:scale-95 disabled:opacity-60">{t('publicar')}</button>
          <button type="button" onClick={() => setForm(null)} className="rounded-xl px-4 py-2.5 text-sm">{t('cancelar')}</button></div>
      </form>}
    {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
  </section>;
}
