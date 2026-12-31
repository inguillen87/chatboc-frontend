import React, { useId, useState } from 'react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { CheckCircle2, Gift, Store, Ticket } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { traducir } from './idioma';
import type { Clave, Idioma } from './idioma';

export interface Beneficio { id: number; comercio: string; titulo: string; detalle: string | null; puntos: number; quedan: number | null; vence: string | null }
export interface Canje { id: number; comercio: string; titulo: string; puntos: number; estado: string; fecha: string | null; codigo: string }

const partido = (codigo: string) => `${codigo.slice(0, 3)} ${codigo.slice(3)}`;

/** «Beneficios del barrio»: participation points exchanged at nearby shops, honoured with a code. */
export default function Beneficios<L>({ token, comunidadId, beneficios, canjes, disponibles, opciones, idioma = 'es', onLugar, onFestejo }: {
  token: string; comunidadId: number; beneficios: Beneficio[]; canjes: Canje[]; disponibles: number; opciones: Record<string, unknown>; idioma?: Idioma;
  onLugar: (lugar: L) => void; onFestejo?: (texto: string) => void;
}) {
  const id = useId();
  const quieto = useMovimientoReducido();
  const t = (clave: Clave, vars?: Record<string, string | number>) => traducir(idioma, clave, vars);
  const [ocupado, setOcupado] = useState<number | null>(null);
  const [recien, setRecien] = useState<Canje | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!beneficios.length && !canjes.length) return null;

  const canjear = async (b: Beneficio) => {
    setOcupado(b.id); setError(null);
    try {
      const { canje, lugar } = await apiFetch<{ canje: Canje; lugar: L }>(
        `/api/v1/comunidades/vecino/${encodeURIComponent(token)}/beneficios/${b.id}/canje`, { ...opciones, method: 'POST', body: { comunidad_id: comunidadId } });
      setRecien(canje); onLugar(lugar); onFestejo?.('🎁 ' + b.titulo);
    } catch (e) {
      const codigo = (e as { body?: { reason_code?: string } })?.body?.reason_code;
      setError(codigo === 'canje_puntos_insuficientes' ? t('sinPuntosAun') : t('noSePudo'));
    } finally { setOcupado(null); }
  };
  const pendientes = canjes.filter((c) => c.id !== recien?.id);

  return <section id="beneficios" aria-labelledby={`${id}-t`} className="scroll-mt-24 rounded-3xl bg-card p-5 shadow-sm">
    <h2 id={`${id}-t`} className="flex items-center gap-2 text-lg font-bold">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-600 text-white"><Gift className="h-5 w-5" aria-hidden="true" /></span>{t('beneficios')}</h2>
    <p className="mt-1 text-sm text-muted-foreground">{t('beneficiosLead', { p: disponibles })}</p>

    {recien && <motion.div role="status" initial={quieto ? false : { opacity: 0, scale: 0.9, rotate: -2 }} animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 240, damping: 18 }}
      className="relative mt-4 overflow-hidden rounded-3xl bg-gradient-to-br from-rose-500 to-orange-400 p-5 text-white shadow-lg">
      <span className="absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-card" aria-hidden="true" />
      <span className="absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-card" aria-hidden="true" />
      <p className="text-sm font-semibold text-white/90">{t('canjeListo')}</p>
      <p className="mt-1 font-bold">{recien.titulo} · {recien.comercio}</p>
      <p className="mt-3 flex gap-1.5 font-mono text-4xl font-black" aria-label={recien.codigo.split('').join(' ')}>
        {recien.codigo.split('').map((n, i) => <motion.span key={i} initial={quieto ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 + i * 0.07 }} className={`rounded-xl bg-white/20 px-2 py-1 ${i === 3 ? 'ml-2' : ''}`}>{n}</motion.span>)}</p>
    </motion.div>}

    <ul className="mt-4 grid gap-3 sm:grid-cols-2">{beneficios.map((b, i) => {
      const alcanza = disponibles >= b.puntos;
      const pct = Math.min(100, Math.round((disponibles * 100) / b.puntos));
      return <motion.li key={b.id} initial={quieto ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
        className="flex flex-col rounded-2xl border border-border bg-background p-4">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Store className="h-3.5 w-3.5" aria-hidden="true" />{b.comercio}
          {b.quedan != null && <span className="ml-auto rounded-full bg-rose-100 px-2 py-0.5 text-rose-700 dark:bg-rose-900/40 dark:text-rose-200">{t('quedanCupos', { n: b.quedan })}</span>}</p>
        <p className="mt-1 text-base font-bold leading-snug">{b.titulo}</p>
        {b.detalle && <p className="mt-0.5 text-sm text-muted-foreground">{b.detalle}</p>}
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <motion.div className={`h-full rounded-full ${alcanza ? 'bg-emerald-500' : 'bg-gradient-to-r from-rose-400 to-orange-400'}`}
            initial={quieto ? false : { width: 0 }} animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 100, damping: 18 }} /></div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-lg font-black tabular-nums">{t('puntosCosto', { n: b.puntos })}</span>
          {alcanza ? <motion.button type="button" whileTap={quieto ? undefined : { scale: 0.9 }} disabled={ocupado === b.id} onClick={() => void canjear(b)}
            className="flex min-h-11 items-center gap-1.5 rounded-2xl bg-rose-600 px-5 text-sm font-bold text-white shadow-md transition-colors hover:bg-rose-700 disabled:opacity-60">
            <Ticket className="h-4 w-4" aria-hidden="true" />{t('canjear')}</motion.button>
            : <span className="text-sm font-semibold text-muted-foreground">{t('teFaltan', { n: b.puntos - disponibles })}</span>}
        </div>
      </motion.li>;
    })}</ul>

    {!!pendientes.length && <><h3 className="mt-5 text-sm font-bold">{t('misCanjes')}</h3>
      <ul className="mt-2 space-y-2">{pendientes.map((c) => <li key={c.id} className={`flex items-center gap-3 rounded-2xl p-3 ${c.estado === 'usado' ? 'bg-muted/60 text-muted-foreground' : 'bg-rose-50 dark:bg-rose-950/30'}`}>
        {c.estado === 'usado' ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" aria-hidden="true" /> : <Ticket className="h-5 w-5 shrink-0 text-rose-500" aria-hidden="true" />}
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{c.titulo}</span><span className="block truncate text-xs">{c.comercio}</span></span>
        {c.estado === 'usado' ? <span className="text-xs font-semibold">{t('canjeUsado')}</span>
          : <span className="font-mono text-base font-black tracking-widest">{partido(c.codigo)}</span>}
      </li>)}</ul></>}
    {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
  </section>;
}
