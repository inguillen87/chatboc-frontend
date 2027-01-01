import React, { useEffect, useId, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, PolarAngleAxis, RadialBar, RadialBarChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowUpRight, BellRing, Check, ClipboardCopy, Gauge, HeartHandshake, MessageSquareWarning, Sparkles, Users, Vote, Wallet } from 'lucide-react';
import { panel } from './comunidadesApi';
import Contador from './Contador';

export interface UsoPortalDatos {
  meses: string[];
  comunidades: { id: number; nombre: string; tipo: string }[];
  comunidad_id: number | null;
  unidades: number;
  activos: { periodo: string; unidades: number; pct: number | null }[];
  pago_a_termino: { periodo: string; al_dia: number; unidades: number; pct: number | null }[];
  participacion: { pregunta: string; comunidad: string | null; estado: string; fecha: string; votaron: number; unidades: number; pct: number | null } | null;
  avisos: { id: number; titulo: string; comunidad: string | null; fecha: string; leidas: number; unidades: number; pct: number | null }[];
  reclamos: { periodo: string; recibidos: number; resueltos: number; dias_promedio: number | null }[];
  vida: { periodo: string; publicaciones: number; recomendaciones: number; propuestas: number; apoyos: number }[];
  resumen: {
    activos: number; activos_pct: number | null; activos_delta: number | null;
    pago_a_termino_pct: number | null; pago_a_termino_delta: number | null;
    participacion_pct: number | null; avisos_pct: number | null;
    reclamos_resueltos: number; reclamos_abiertos: number; dias_promedio: number | null; vida: number;
  };
}

export const mesCorto = (periodo: string) =>
  new Date(`${periodo}-15T12:00:00`).toLocaleDateString('es-AR', { month: 'short' }).replace('.', '');

/** Green from 70 %, amber from 40 %, rose below: the same reading in every chart. */
export const tonoPct = (pct: number | null) => (pct === null ? '#94a3b8' : pct >= 70 ? '#10b981' : pct >= 40 ? '#f59e0b' : '#f43f5e');

/** A short text the administration can paste in the assembly chat or read to the council. */
export const resumenParaCopiar = (d: UsoPortalDatos, lugar: string) => {
  const r = d.resumen;
  const lineas = [`Uso del portal · ${lugar} · ${mesCorto(d.meses[d.meses.length - 1])}`];
  if (r.activos_pct !== null) lineas.push(`• ${r.activos} de ${d.unidades} unidades participaron este mes (${r.activos_pct} %).`);
  if (r.pago_a_termino_pct !== null) lineas.push(`• Pagaron a término: ${r.pago_a_termino_pct} %.`);
  if (d.participacion?.pct != null) lineas.push(`• Votó el ${d.participacion.pct} % en «${d.participacion.pregunta}».`);
  if (r.avisos_pct !== null) lineas.push(`• Los avisos los leyó, en promedio, el ${r.avisos_pct} % de las unidades.`);
  if (r.reclamos_resueltos > 0) lineas.push(`• ${r.reclamos_resueltos} reclamos resueltos en 6 meses${r.dias_promedio !== null ? `, en ${r.dias_promedio.toLocaleString('es-AR')} días promedio` : ''}.`);
  if (r.vida > 0) lineas.push(`• ${r.vida} publicaciones, recomendaciones, ideas y apoyos entre vecinos.`);
  return lineas.join('\n');
};

const VIDA = [
  { clave: 'publicaciones', nombre: 'Mercado', color: '#0ea5e9' },
  { clave: 'recomendaciones', nombre: 'Oficios recomendados', color: '#8b5cf6' },
  { clave: 'propuestas', nombre: 'Ideas', color: '#f59e0b' },
  { clave: 'apoyos', nombre: 'Apoyos', color: '#ec4899' },
] as const;

function Variacion({ delta, unidad = 'puntos' }: { delta: number | null; unidad?: string }) {
  if (delta === null || delta === 0) return null;
  const sube = delta > 0;
  const Icono = sube ? ArrowUpRight : ArrowDownRight;
  return <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold ${sube
    ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' : 'bg-rose-500/15 text-rose-800 dark:text-rose-300'}`}>
    <Icono className="h-3.5 w-3.5" aria-hidden="true" />{sube ? '+' : '−'}{Math.abs(delta)} {unidad}
    <span className="sr-only"> respecto del mes anterior</span></span>;
}

function Esqueleto() {
  return <div aria-busy="true" aria-label="Cargando el uso del portal" className="space-y-4">
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{Array.from({ length: 6 }, (_, i) =>
      <div key={i} className="h-28 animate-pulse rounded-2xl bg-muted motion-reduce:animate-none" />)}</div>
    <div className="grid gap-4 lg:grid-cols-2">{[0, 1].map((i) => <div key={i} className="h-64 animate-pulse rounded-2xl bg-muted motion-reduce:animate-none" />)}</div>
  </div>;
}

function Vacio() {
  return <div className="flex flex-col items-center rounded-2xl border border-dashed border-border p-8 text-center">
    <svg viewBox="0 0 120 80" className="h-20 w-32" aria-hidden="true">
      <rect x="10" y="40" width="18" height="30" rx="4" className="fill-teal-500/30" />
      <rect x="36" y="25" width="18" height="45" rx="4" className="fill-teal-500/50" />
      <rect x="62" y="12" width="18" height="58" rx="4" className="fill-teal-500/70" />
      <rect x="88" y="30" width="18" height="40" rx="4" className="fill-teal-500/40" />
      <path d="M8 72h104" className="stroke-muted-foreground/40" strokeWidth="2" strokeLinecap="round" />
    </svg>
    <p className="mt-3 font-medium">Todavía no hay movimiento para medir</p>
    <p className="mt-1 max-w-md text-sm text-muted-foreground">Cuando los vecinos voten, lean avisos o avisen problemas desde el portal o el chat, acá vas a ver cuánto se usa, mes a mes.</p>
  </div>;
}

/** «Uso del portal»: the numbers an administration shows to keep (and win) a community. */
export default function UsoPortal() {
  const id = useId();
  const reducir = useMovimientoReducido();
  const [comunidad, setComunidad] = useState<number | null>(null);
  const [datos, setDatos] = useState<UsoPortalDatos | null>(null);
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando');
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    let vivo = true;
    setEstado('cargando');
    panel<UsoPortalDatos>(`/api/v1/comunidades/tablero/uso${comunidad ? `?comunidad_id=${comunidad}` : ''}`)
      .then((d) => { if (vivo) { setDatos(d); setEstado('listo'); } })
      .catch(() => { if (vivo) setEstado('error'); });
    return () => { vivo = false; };
  }, [comunidad]);

  if (estado === 'error' && !datos) return null; // an older backend: the rest of the panel keeps working
  const lugar = comunidad ? datos?.comunidades.find((c) => c.id === comunidad)?.nombre ?? 'Tu comunidad' : 'Todas tus comunidades';
  const copiar = async () => {
    if (!datos) return;
    try { await navigator.clipboard.writeText(resumenParaCopiar(datos, lugar)); setCopiado(true); window.setTimeout(() => setCopiado(false), 2200); } catch { /* clipboard blocked */ }
  };
  const animar = !reducir;
  const aparecer = (i: number) => reducir ? {} : { initial: { opacity: 0, y: 12 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true },
    transition: { delay: 0.04 * i, duration: 0.35, ease: [0.16, 1, 0.3, 1] } };
  const tarjeta = 'rounded-2xl border border-border bg-card p-5 shadow-sm';
  const hayMovimiento = !!datos && (datos.resumen.activos > 0 || datos.activos.some((a) => a.unidades > 0) || datos.avisos.length > 0
    || datos.participacion !== null || datos.pago_a_termino.some((p) => p.unidades > 0) || datos.reclamos.some((r) => r.recibidos > 0));

  return <section aria-labelledby={`${id}-t`} className="mt-6 space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 id={`${id}-t`} className="flex items-center gap-2 text-lg font-semibold">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-indigo-500 text-white shadow-sm"><Gauge className="h-5 w-5" aria-hidden="true" /></span>
          Uso del portal</h2>
        <p className="mt-1 text-sm text-muted-foreground">Últimos 6 meses, para mostrar en la asamblea y al consejo. Nunca muestra quién es cada vecino.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {datos && datos.comunidades.length > 1 && <label className="text-sm">
          <span className="sr-only">Comunidad</span>
          <select value={comunidad ?? ''} onChange={(e) => setComunidad(e.target.value ? Number(e.target.value) : null)}
            className="h-9 rounded-lg border border-border bg-background px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <option value="">Todas tus comunidades</option>
            {datos.comunidades.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select></label>}
        {datos && hayMovimiento && <motion.button type="button" onClick={() => void copiar()} whileTap={reducir ? undefined : { scale: 0.95 }}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={copiado ? 'ok' : 'copiar'} initial={reducir ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={reducir ? undefined : { opacity: 0, scale: 0.6 }} className="inline-flex">
              {copiado ? <Check className="h-4 w-4" aria-hidden="true" /> : <ClipboardCopy className="h-4 w-4" aria-hidden="true" />}</motion.span>
          </AnimatePresence>
          {copiado ? 'Copiado' : 'Copiar resumen para la asamblea'}</motion.button>}
        <span role="status" className="sr-only">{copiado ? 'Resumen copiado' : ''}</span>
      </div>
    </div>

    {estado === 'cargando' && !datos ? <Esqueleto /> : !datos || !datos.unidades || !hayMovimiento ? <Vacio /> : <div className={`space-y-4 transition-opacity ${estado === 'cargando' ? 'opacity-60' : ''}`}>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {([
          { titulo: 'Vecinos activos', Icono: Users, color: 'from-teal-500/20 to-teal-500/5 text-teal-800 dark:text-teal-300',
            valor: datos.resumen.activos, sufijo: '', pie: datos.resumen.activos_pct !== null ? `${datos.resumen.activos_pct} % de ${datos.unidades} unidades este mes` : 'este mes',
            delta: datos.resumen.activos_delta },
          { titulo: 'Pago a término', Icono: Wallet, color: 'from-emerald-500/20 to-emerald-500/5 text-emerald-800 dark:text-emerald-300',
            valor: datos.resumen.pago_a_termino_pct, sufijo: ' %', pie: 'sin deuda al vencimiento', delta: datos.resumen.pago_a_termino_delta },
          { titulo: 'Participación', Icono: Vote, color: 'from-indigo-500/20 to-indigo-500/5 text-indigo-800 dark:text-indigo-300',
            valor: datos.resumen.participacion_pct, sufijo: ' %', pie: 'votó en la última decisión', delta: null },
          { titulo: 'Avisos leídos', Icono: BellRing, color: 'from-sky-500/20 to-sky-500/5 text-sky-800 dark:text-sky-300',
            valor: datos.resumen.avisos_pct, sufijo: ' %', pie: 'promedio de los últimos avisos', delta: null },
          { titulo: 'Reclamos resueltos', Icono: MessageSquareWarning, color: 'from-orange-500/20 to-orange-500/5 text-orange-800 dark:text-orange-300',
            valor: datos.resumen.reclamos_resueltos, sufijo: '', pie: datos.resumen.dias_promedio !== null ? `en ${datos.resumen.dias_promedio.toLocaleString('es-AR')} días promedio` : `${datos.resumen.reclamos_abiertos} abiertos`, delta: null },
          { titulo: 'Vida vecinal', Icono: HeartHandshake, color: 'from-pink-500/20 to-pink-500/5 text-pink-800 dark:text-pink-300',
            valor: datos.resumen.vida, sufijo: '', pie: 'mercado, oficios, ideas y apoyos', delta: null },
        ]).map((k, i) => <motion.div key={k.titulo} {...aparecer(i)} whileHover={reducir ? undefined : { y: -3 }}
          className={`rounded-2xl bg-gradient-to-br p-4 ${k.color}`}>
          <dt className="flex items-center gap-2 text-sm font-medium"><k.Icono className="h-4 w-4" aria-hidden="true" />{k.titulo}</dt>
          <dd className="mt-1 flex flex-wrap items-baseline gap-2">
            {k.valor === null ? <span className="text-3xl font-bold text-foreground/50">—</span>
              : <Contador valor={k.valor} sufijo={k.sufijo} className="text-3xl font-black tabular-nums text-foreground" />}
            <Variacion delta={k.delta} unidad={k.sufijo ? 'pts' : ''} /></dd>
          <dd className="mt-1 text-xs text-foreground/80">{k.pie}</dd>
        </motion.div>)}
      </dl>

      <div className="grid gap-4 lg:grid-cols-2">
        <motion.figure {...aparecer(6)} className={tarjeta}>
          <figcaption className="font-semibold">Vecinos activos, mes a mes</figcaption>
          <p className="text-xs text-muted-foreground">Unidades que votaron, leyeron un aviso, avisaron un problema o participaron de la vida vecinal.</p>
          <div className="mt-3 h-56" aria-hidden="true"><ResponsiveContainer width="100%" height="100%">
            <AreaChart accessibilityLayer={false} data={datos.activos.map((a) => ({ ...a, mes: mesCorto(a.periodo) }))} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs><linearGradient id={`${id}-activos`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#14b8a6" stopOpacity={0.55} /><stop offset="100%" stopColor="#14b8a6" stopOpacity={0.03} /></linearGradient></defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="mes" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={40} />
              <Tooltip formatter={(v: number, _n, item) => [`${v} unidades${item?.payload?.pct != null ? ` (${item.payload.pct} %)` : ''}`, 'Activos']} />
              <Area type="monotone" dataKey="unidades" stroke="#0d9488" strokeWidth={2.5} fill={`url(#${id}-activos)`}
                dot={{ r: 3, fill: '#0d9488' }} activeDot={{ r: 6 }} isAnimationActive={animar} animationDuration={1100} />
            </AreaChart></ResponsiveContainer></div>
          <ul className="sr-only">{datos.activos.map((a) => <li key={a.periodo}>{mesCorto(a.periodo)}: {a.unidades} unidades activas{a.pct !== null ? `, ${a.pct} %` : ''}</li>)}</ul>
        </motion.figure>

        <motion.figure {...aparecer(7)} className={tarjeta}>
          <figcaption className="font-semibold">Pago a término</figcaption>
          <p className="text-xs text-muted-foreground">Porcentaje de unidades sin nada pendiente el día del vencimiento de cada período.</p>
          <div className="mt-3 h-56" aria-hidden="true"><ResponsiveContainer width="100%" height="100%">
            <BarChart accessibilityLayer={false} data={datos.pago_a_termino.map((p) => ({ ...p, mes: mesCorto(p.periodo), valor: p.pct ?? 0 }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="mes" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis domain={[0, 100]} tickFormatter={(v) => `${v} %`} tickLine={false} axisLine={false} fontSize={12} width={48} />
              <Tooltip formatter={(_v, _n, item) => [item?.payload?.pct == null ? 'Sin período vencido' : `${item.payload.pct} % (${item.payload.al_dia} de ${item.payload.unidades})`, 'A término']} />
              <Bar dataKey="valor" radius={[8, 8, 0, 0]} isAnimationActive={animar} animationDuration={900}>
                {datos.pago_a_termino.map((p) => <Cell key={p.periodo} fill={tonoPct(p.pct)} />)}</Bar>
            </BarChart></ResponsiveContainer></div>
          <ul className="sr-only">{datos.pago_a_termino.map((p) => <li key={p.periodo}>{mesCorto(p.periodo)}: {p.pct === null ? 'sin período vencido' : `${p.pct} % a término`}</li>)}</ul>
        </motion.figure>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <motion.figure {...aparecer(8)} className={tarjeta}>
          <figcaption className="font-semibold">Última decisión</figcaption>
          {!datos.participacion ? <p className="mt-2 text-sm text-muted-foreground">Todavía no hubo votaciones.</p> : <>
            <div className="relative mx-auto mt-2 h-44 w-44" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <RadialBarChart accessibilityLayer={false} innerRadius="72%" outerRadius="100%" startAngle={90} endAngle={-270} data={[{ v: datos.participacion.pct ?? 0 }]}>
                  <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                  <RadialBar dataKey="v" cornerRadius={12} background={{ fill: 'hsl(var(--muted))' }} fill={tonoPct(datos.participacion.pct)}
                    isAnimationActive={animar} animationDuration={1200} />
                </RadialBarChart></ResponsiveContainer>
              <span className="absolute inset-0 flex flex-col items-center justify-center">
                <Contador valor={datos.participacion.pct ?? 0} sufijo=" %" className="text-3xl font-black tabular-nums" />
                <span className="text-xs text-muted-foreground">{datos.participacion.votaron} de {datos.participacion.unidades}</span></span>
            </div>
            <p className="mt-2 text-center text-sm font-medium">«{datos.participacion.pregunta}»</p>
            <p className="sr-only">Votó el {datos.participacion.pct ?? 0} %: {datos.participacion.votaron} de {datos.participacion.unidades} unidades.</p>
            <p className="text-center text-xs text-muted-foreground">{datos.participacion.comunidad}{datos.participacion.estado === 'abierta' ? ' · votación abierta' : ''}</p>
          </>}
        </motion.figure>

        <motion.figure {...aparecer(9)} className={`${tarjeta} lg:col-span-2`}>
          <figcaption className="font-semibold">Quién se enteró de cada aviso</figcaption>
          {!datos.avisos.length ? <p className="mt-2 text-sm text-muted-foreground">Todavía no publicaste avisos.</p>
            : <ul className="mt-3 space-y-3">{datos.avisos.map((a, i) => <li key={a.id} className="text-sm">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate font-medium">{a.titulo}<span className="ml-2 text-xs font-normal text-muted-foreground">{new Date(`${a.fecha}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}{comunidad ? '' : ` · ${a.comunidad}`}</span></span>
                <span className="shrink-0 font-bold tabular-nums">{a.pct ?? 0} %<span className="ml-1 text-xs font-normal text-muted-foreground">({a.leidas} de {a.unidades})</span></span></span>
              <span className="mt-1 block h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <motion.span className="block h-full rounded-full" style={{ backgroundColor: tonoPct(a.pct) }} initial={reducir ? false : { width: 0 }}
                  whileInView={{ width: `${Math.max(a.pct ?? 0, 2)}%` }} viewport={{ once: true }} transition={{ duration: 0.8, delay: 0.06 * i, ease: [0.16, 1, 0.3, 1] }} /></span>
            </li>)}</ul>}
        </motion.figure>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <motion.figure {...aparecer(10)} className={tarjeta}>
          <figcaption className="font-semibold">Reclamos recibidos y resueltos</figcaption>
          <p className="text-xs text-muted-foreground">La línea muestra en cuántos días se resolvieron, en promedio.</p>
          <div className="mt-3 h-56" aria-hidden="true"><ResponsiveContainer width="100%" height="100%">
            <ComposedChart accessibilityLayer={false} data={datos.reclamos.map((r) => ({ ...r, mes: mesCorto(r.periodo) }))} margin={{ top: 8, right: 0, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="mes" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis yAxisId="n" allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={40} />
              <YAxis yAxisId="d" orientation="right" tickFormatter={(v) => `${v} d`} tickLine={false} axisLine={false} fontSize={12} width={40} />
              <Tooltip formatter={(v: number, nombre: string) => nombre === 'Días para resolver' ? `${v} días` : v} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar yAxisId="n" dataKey="recibidos" name="Recibidos" fill="#fdba74" radius={[6, 6, 0, 0]} isAnimationActive={animar} />
              <Bar yAxisId="n" dataKey="resueltos" name="Resueltos" fill="#10b981" radius={[6, 6, 0, 0]} isAnimationActive={animar} />
              <Line yAxisId="d" type="monotone" dataKey="dias_promedio" name="Días para resolver" stroke="#6366f1" strokeWidth={2.5} dot={{ r: 3 }} connectNulls isAnimationActive={animar} />
            </ComposedChart></ResponsiveContainer></div>
          <ul className="sr-only">{datos.reclamos.map((r) => <li key={r.periodo}>{mesCorto(r.periodo)}: {r.recibidos} recibidos, {r.resueltos} resueltos{r.dias_promedio !== null ? ` en ${r.dias_promedio} días promedio` : ''}</li>)}</ul>
        </motion.figure>

        <motion.figure {...aparecer(11)} className={tarjeta}>
          <figcaption className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-pink-500" aria-hidden="true" />Vida vecinal</figcaption>
          <p className="text-xs text-muted-foreground">Lo que hoy se pierde en el grupo de WhatsApp, ordenado en el portal.</p>
          <div className="mt-3 h-56" aria-hidden="true"><ResponsiveContainer width="100%" height="100%">
            <BarChart accessibilityLayer={false} data={datos.vida.map((v) => ({ ...v, mes: mesCorto(v.periodo) }))} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="mes" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={40} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {VIDA.map((s, i) => <Bar key={s.clave} dataKey={s.clave} name={s.nombre} stackId="vida" fill={s.color}
                radius={i === VIDA.length - 1 ? [6, 6, 0, 0] : undefined} isAnimationActive={animar} />)}
            </BarChart></ResponsiveContainer></div>
          <ul className="sr-only">{datos.vida.map((v) => <li key={v.periodo}>{mesCorto(v.periodo)}: {v.publicaciones} en el mercado, {v.recomendaciones} recomendaciones, {v.propuestas} ideas, {v.apoyos} apoyos</li>)}</ul>
        </motion.figure>
      </div>
    </div>}
  </section>;
}
