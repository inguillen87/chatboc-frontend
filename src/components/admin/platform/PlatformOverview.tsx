import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, ArrowRight, Building2, CheckCircle2, Info, MessageSquare, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { cn } from '@/lib/utils';
import type { PlatformOverviewData } from './data';

const displayNumber = (value: number | null) => value === null ? 'No disponible' : value.toLocaleString('es-AR', { maximumFractionDigits: 1 });
const ESTADOS: Record<string, { nombre: string; barra: string }> = { active: { nombre: 'Activas', barra: 'bg-emerald-600' }, inactive: { nombre: 'Inactivas', barra: 'bg-amber-500' }, unknown: { nombre: 'Sin dato', barra: 'bg-muted-foreground/50' } };
export interface FiltroDirectorio { rubro?: string; plan?: string; estado?: string }

/** The state of the platform in one screen. Every figure, bar and name leads to what it counts. */
export function PlatformOverview({ data, directoryLoading, crmLoading, healthLoading, onOrganizations, onCrm, onProfile, onRefresh }: {
  data: PlatformOverviewData; directoryLoading: boolean; crmLoading: boolean; healthLoading: boolean;
  onOrganizations: (filtro?: FiltroDirectorio) => void; onCrm: () => void; onProfile: (slug: string) => void; onRefresh: () => void;
}) {
  const quieto = useMovimientoReducido();
  const [agrupar, setAgrupar] = useState<'rubro' | 'plan'>('rubro');
  const cargando = directoryLoading || crmLoading || healthLoading;
  const metrics = [
    { label: 'Organizaciones', value: data.directory.total, loading: directoryLoading, icon: Building2, ir: 'Ver las organizaciones', onClick: () => onOrganizations() },
    { label: 'Organizaciones activas', value: data.directory.activeLoaded, loading: directoryLoading, icon: CheckCircle2, ir: 'Ver las activas', onClick: () => onOrganizations({ estado: 'active' }) },
    { label: 'Contactos CRM recientes', value: data.crm.loaded, loading: crmLoading, icon: MessageSquare, ir: 'Abrir el CRM', onClick: onCrm },
    { label: 'Índice operativo', value: data.health.mean, loading: healthLoading, icon: Activity, ir: null, onClick: null, nota: 'Promedio de 0 a 100' },
  ];
  const estados = data.statusDistribution, totalEstados = estados.reduce((n, e) => n + e.count, 0);
  const grupos = agrupar === 'rubro' ? data.rubroDistribution : data.planDistribution, mayor = Math.max(1, ...grupos.map((g) => g.count));
  const revisar = data.health.rows.slice().sort((a, b) => Number(a.inactive) - Number(b.inactive) || (a.score ?? Infinity) - (b.score ?? Infinity)).slice(0, 6);
  const sinDirectorio = <p className="px-4 pb-4 text-sm text-muted-foreground">{directoryLoading ? 'Trayendo…' : data.directory.loaded === null ? 'Distribución no disponible.' : 'Todavía no hay organizaciones.'}</p>;
  const hayDirectorio = !directoryLoading && Boolean(data.directory.loaded);

  return <>
    <div className="platform-metrics">{metrics.map(({ label, value, loading, icon: Icon, ir, onClick, nota }) => <article className={cn('platform-metric group relative', onClick && 'transition-[transform,border-color,box-shadow] hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md motion-reduce:transform-none')} key={label}>
      <div className="platform-metric-label"><span>{label}</span><Icon size={18} aria-hidden="true" className="text-primary transition-transform group-hover:scale-110 motion-reduce:transform-none" /></div>
      <div className={`platform-metric-value ${value === null || loading ? 'is-unavailable' : ''}`} aria-live="polite">{loading ? 'Cargando…' : displayNumber(value)}</div>
      {onClick ? <button type="button" onClick={onClick} className="inline-flex items-center gap-1 text-left text-sm font-medium text-foreground after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-primary">{ir}<ArrowRight aria-hidden="true" className="h-4 w-4 text-primary transition-transform group-hover:translate-x-1 motion-reduce:transform-none" /></button> : <p>{nota}</p>}
    </article>)}</div>
    {data.executiveCountMismatch && <div className="platform-warning" role="status"><Info size={18} className="mt-0.5 shrink-0" aria-hidden="true" /><span>El directorio y las evaluaciones cuentan distinto. El total que ves es el del directorio.</span></div>}
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <div className="order-last grid content-start gap-4 lg:order-none">
        <section className="platform-panel" aria-labelledby="platform-state-title"><h2 id="platform-state-title" className="px-4 pb-3 pt-4">Activas e inactivas</h2>
          {!hayDirectorio ? sinDirectorio : <div className="px-4 pb-4">
            <div aria-hidden="true" className="flex h-4 gap-0.5 overflow-hidden rounded-full">{estados.map((e) => <motion.span key={e.key} initial={quieto ? false : { width: 0 }} animate={{ width: `${(e.count / totalEstados) * 100}%` }} transition={{ duration: quieto ? 0 : 0.5, ease: 'easeOut' }} className={ESTADOS[e.key]?.barra ?? 'bg-muted'} />)}</div>
            <ul className="mt-2 flex flex-wrap gap-2">{estados.map((e) => <li key={e.key}><button type="button" disabled={e.key === 'unknown'} onClick={() => onOrganizations({ estado: e.key })} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:min-h-9"><span aria-hidden="true" className={cn('h-2.5 w-2.5 rounded-full', ESTADOS[e.key]?.barra)} />{ESTADOS[e.key]?.nombre ?? e.key}<strong className="tabular-nums">{e.count}</strong></button></li>)}</ul></div>}
        </section>
        <section className="platform-panel" aria-labelledby="platform-plan-title"><div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3"><h2 id="platform-plan-title">Quiénes son</h2>
          <div role="group" aria-label="Agrupar por" className="flex rounded-lg bg-muted p-1">{([['rubro', 'Rubro'], ['plan', 'Plan']] as const).map(([id, nombre]) => <button key={id} type="button" aria-pressed={agrupar === id} onClick={() => setAgrupar(id)} className={cn('min-h-9 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary', agrupar === id ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>{nombre}</button>)}</div></div>
          {!hayDirectorio ? sinDirectorio : <ul className="grid gap-1 px-3 pb-3">{grupos.map((g) => { const nombre = g.key === 'unknown' ? 'Sin dato' : g.key; return <li key={g.key}><button type="button" disabled={g.key === 'unknown' || g.key === 'Sin dato'} onClick={() => onOrganizations(agrupar === 'rubro' ? { rubro: g.key } : { plan: g.key })} aria-label={`${nombre}: ${g.count}. Ver`}
            className="group relative flex min-h-11 w-full items-center justify-between gap-3 overflow-hidden rounded-lg px-3 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:min-h-10">
            <motion.span aria-hidden="true" initial={quieto ? false : { scaleX: 0 }} animate={{ scaleX: g.count / mayor }} transition={{ duration: quieto ? 0 : 0.45, ease: 'easeOut' }} className="absolute inset-0 origin-left rounded-lg bg-primary/10 transition-colors group-hover:bg-primary/25" />
            <span className="relative font-medium capitalize text-foreground">{nombre}</span><span className="relative flex items-center gap-1 font-bold tabular-nums text-foreground">{g.count}<ArrowRight aria-hidden="true" className="h-4 w-4 -translate-x-1 text-primary opacity-0 transition-[opacity,transform] group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none" /></span></button></li>; })}</ul>}
        </section>
      </div>
      <section className="platform-panel" aria-labelledby="platform-followup-title"><div className="flex items-center justify-between gap-2 px-4 pb-1 pt-3"><div><h2 id="platform-followup-title">Para revisar primero</h2><p className="text-xs text-muted-foreground" title={`Combina configuración y actividad; no mide si el servicio está en línea. ${data.health.denominator ?? 0} de ${data.health.totalRows ?? 0} con puntaje.`}>Las activas de menor puntaje, de 0 a 100</p></div>
        <Button variant="outline" size="icon" className="group h-11 w-11 shrink-0" aria-label="Actualizar resumen" title="Actualizar resumen" disabled={cargando} onClick={onRefresh}><RefreshCw className={cn('h-4 w-4 transition-transform group-hover:rotate-45 motion-reduce:transform-none', cargando && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" /></Button></div>
        {healthLoading ? <p className="p-4 text-sm text-muted-foreground">Trayendo las evaluaciones…</p> : !revisar.length ? <p className="p-4 text-sm text-muted-foreground">No hay evaluaciones disponibles.</p>
          : <ul className="px-2 pb-2">{revisar.map((row) => <li key={row.slug}><button type="button" onClick={() => onProfile(row.slug)} className="group grid min-h-14 w-full grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
            <Aro puntaje={row.score} quieto={quieto} />
            <span className="min-w-0"><strong className="block truncate text-sm font-semibold text-foreground">{row.name || row.slug}</strong><span className="line-clamp-2 text-xs text-muted-foreground" title={row.alerts.join(' ')}>{row.alerts.length ? row.alerts.join(' ') : 'Sin avisos.'}</span></span>
            <ArrowRight aria-hidden="true" className="h-4 w-4 text-primary transition-transform group-hover:translate-x-1 motion-reduce:transform-none" /></button></li>)}</ul>}
      </section>
    </div>
  </>;
}

/** The score as a ring that fills: red under 40, amber under 70, green above. The number is always written. */
function Aro({ puntaje, quieto }: { puntaje: number | null; quieto: boolean }) {
  const largo = 2 * Math.PI * 18, color = puntaje === null ? 'stroke-muted-foreground' : puntaje < 40 ? 'stroke-red-600 dark:stroke-red-400' : puntaje < 70 ? 'stroke-amber-500' : 'stroke-emerald-600';
  return <span className="relative flex h-11 w-11 items-center justify-center"><svg viewBox="0 0 44 44" aria-hidden="true" className="absolute inset-0 -rotate-90"><circle cx="22" cy="22" r="18" fill="none" strokeWidth="4" className="stroke-muted" />
    {puntaje === null ? null : <motion.circle cx="22" cy="22" r="18" fill="none" strokeWidth="4" strokeLinecap="round" strokeDasharray={largo} initial={quieto ? false : { strokeDashoffset: largo }} animate={{ strokeDashoffset: largo * (1 - puntaje / 100) }} transition={{ duration: quieto ? 0 : 0.6, ease: 'easeOut' }} className={color} />}</svg>
    <span className="text-xs font-bold tabular-nums text-foreground"><span className="sr-only">Puntaje </span>{puntaje === null ? 's/d' : Math.round(puntaje)}</span></span>;
}
