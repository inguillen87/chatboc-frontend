import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertOctagon, FileWarning, Hourglass, ReceiptText, TrendingDown, TrendingUp, UserPlus } from 'lucide-react';
import { panel } from './comunidadesApi';
import { dinero } from './ComunidadExpensas';
import type { Area } from './areas';

export interface Analitica {
  moneda: string;
  morosidad: { unidades_morosas: number; unidades: number; vencido: string; pct: string | null; referencia_pct: string };
  antiguedad: { tramo: string; importe: string; unidades: number }[];
  cobranza_mensual: { periodo: string; emitido: string; cobrado: string }[];
  por_comunidad: { id: number; nombre: string; tipo: string; moneda: string; vencido: string; unidades: number; unidades_morosas: number; morosidad_pct: string | null; cobranza_pct: string | null }[];
  deudores: { unidad_id: number; unidad: string | null; titular: string | null; comunidad_id: number; comunidad: string; moneda: string; vencido: string; dias: number }[];
  reclamos: { abiertos: number; espera: { tramo: string; cantidad: number }[] };
  pendientes: { facturas_para_aprobar: number; altas: number; gastos_sin_comprobante: number };
}

// Debt gets warmer the older it is: green, yellow, orange, red.
export const COLOR_TRAMO: Record<string, string> = { '0-30': '#10b981', '31-60': '#eab308', '61-90': '#f97316', '90+': '#dc2626' };
/** The words on each of those colours: dark on green, yellow and orange, white on red. White on the first three cannot be read. */
export const LETRA_TRAMO: Record<string, string> = { '0-30': '#022c22', '31-60': '#422006', '61-90': '#431407', '90+': '#ffffff' };
const TEXTO_TRAMO: Record<string, string> = { '0-30': 'Hasta 30 días', '31-60': '31 a 60 días', '61-90': '61 a 90 días', '90+': 'Más de 90 días' };
export const tramoDe = (dias: number) => dias <= 30 ? '0-30' : dias <= 60 ? '31-60' : dias <= 90 ? '61-90' : '90+';
const mes = (periodo: string) => new Date(`${periodo}-15T12:00:00`).toLocaleDateString('es-AR', { month: 'short' }).replace('.', '');
const compacto = (valor: number) => valor >= 1_000_000 ? `${(valor / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M`
  : valor >= 1_000 ? `${Math.round(valor / 1_000).toLocaleString('es-AR')} k` : valor.toLocaleString('es-AR');

/** How late payment compares with the sector reference: below is good news, above needs work. */
export const comparacionMorosidad = (pct: string | null, referencia: string) => {
  if (pct === null) return null;
  const diferencia = Number(pct) - Number(referencia);
  return { mejor: diferencia <= 0, texto: diferencia <= 0
    ? `${Math.abs(diferencia).toLocaleString('es-AR', { maximumFractionDigits: 1 })} puntos por debajo del promedio del país`
    : `${diferencia.toLocaleString('es-AR', { maximumFractionDigits: 1 })} puntos por encima del promedio del país` };
};

/** The administration's numbers in one screen: collection, late payment by age, who owes most and what is waiting. */
export default function AnaliticaAdministracion({ onAbrir, version = 0 }: { onAbrir: (id: number, area?: Area) => void; version?: number }) {
  const reducir = useMovimientoReducido();
  const [datos, setDatos] = useState<Analitica | null>(null);
  useEffect(() => {
    panel<{ analitica: Analitica }>('/api/v1/comunidades/tablero/analitica').then((d) => setDatos(d.analitica)).catch(() => setDatos(null));
  }, [version]);
  if (!datos) return null;

  const m = datos.moneda;
  const serie = datos.cobranza_mensual.map((p) => {
    const emitido = Number(p.emitido); const cobrado = Number(p.cobrado);
    return { mes: mes(p.periodo), emitido, cobrado, pct: emitido > 0 ? Math.round((cobrado / emitido) * 100) : null };
  });
  const totalVencido = datos.antiguedad.reduce((s, t) => s + Number(t.importe), 0);
  const comparacion = comparacionMorosidad(datos.morosidad.pct, datos.morosidad.referencia_pct);
  const pendientes = [
    { n: datos.pendientes.facturas_para_aprobar, texto: 'facturas para aprobar', Icono: ReceiptText, color: 'bg-amber-500/15 text-amber-800 dark:text-amber-200' },
    { n: datos.pendientes.altas, texto: 'vecinos pidiendo el alta', Icono: UserPlus, color: 'bg-teal-500/15 text-teal-800 dark:text-teal-200' },
    { n: datos.pendientes.gastos_sin_comprobante, texto: 'gastos del último mes sin comprobante', Icono: FileWarning, color: 'bg-rose-500/15 text-rose-800 dark:text-rose-200' },
  ].filter((p) => p.n > 0);
  const aparecer = (i: number) => reducir ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.05 * i, duration: 0.3 } };
  const tarjeta = 'rounded-2xl border border-border bg-card p-5';

  return <section aria-label="Números de la administración" className="mt-6 space-y-4">
    {pendientes.length > 0 && <div className="flex flex-wrap gap-2">{pendientes.map(({ n, texto, Icono, color }) =>
      <span key={texto} className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold ${color}`}>
        <Icono className="h-4 w-4" aria-hidden="true" />{n} {texto}</span>)}</div>}

    <div className="grid gap-4 lg:grid-cols-3">
      <motion.div {...aparecer(0)} className={`${tarjeta} border-t-4 ${comparacion?.mejor === false ? 'border-t-rose-500' : 'border-t-emerald-500'}`}>
        <h2 className="flex items-center gap-2 font-semibold"><AlertOctagon className="h-4 w-4 text-rose-500" aria-hidden="true" />Morosidad</h2>
        {datos.morosidad.pct === null ? <p className="mt-2 text-sm text-muted-foreground">Todavía no hay unidades cargadas.</p> : <>
          <p className="mt-2 text-4xl font-bold tabular-nums">{Number(datos.morosidad.pct).toLocaleString('es-AR')} %</p>
          <p className="text-sm text-muted-foreground">{datos.morosidad.unidades_morosas} de {datos.morosidad.unidades} unidades con deuda vencida</p>
          <div className="relative mt-4 h-3 rounded-full bg-muted" role="img"
            aria-label={`Morosidad ${datos.morosidad.pct} por ciento; promedio del país ${datos.morosidad.referencia_pct} por ciento`}>
            <div className={`h-full rounded-full ${comparacion?.mejor ? 'bg-emerald-500' : 'bg-rose-500'}`} style={{ width: `${Math.min(100, Number(datos.morosidad.pct))}%` }} />
            <span className="absolute -top-1 h-5 w-0.5 bg-foreground" style={{ left: `${datos.morosidad.referencia_pct}%` }} aria-hidden="true" />
          </div>
          {comparacion && <p className={`mt-2 inline-flex items-center gap-1 text-sm font-medium ${comparacion.mejor ? 'text-emerald-600 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-300'}`}>
            {comparacion.mejor ? <TrendingDown className="h-4 w-4" aria-hidden="true" /> : <TrendingUp className="h-4 w-4" aria-hidden="true" />}{comparacion.texto}</p>}
        </>}
      </motion.div>

      <motion.div {...aparecer(1)} className={`${tarjeta} lg:col-span-2`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="flex items-center gap-2 font-semibold"><Hourglass className="h-4 w-4 text-orange-500" aria-hidden="true" />Deuda vencida por antigüedad</h2>
          <span className="text-2xl font-bold tabular-nums">{dinero(String(totalVencido), m)}</span></div>
        {totalVencido === 0 ? <p className="mt-3 text-sm text-muted-foreground">No hay deuda vencida. 🎉</p> : <>
          <div className="mt-4 flex h-5 overflow-hidden rounded-full" role="img" aria-label="Deuda vencida repartida por antigüedad">
            {datos.antiguedad.filter((t) => Number(t.importe) > 0).map((t) => <div key={t.tramo} title={`${TEXTO_TRAMO[t.tramo]}: ${dinero(t.importe, m)}`}
              style={{ width: `${(Number(t.importe) / totalVencido) * 100}%`, backgroundColor: COLOR_TRAMO[t.tramo] }} />)}</div>
          {/* Two columns: with four, an amount of millions breaks in the middle of the number. */}
          <ul className="mt-4 grid grid-cols-2 gap-3">{datos.antiguedad.map((t) =>
            <li key={t.tramo} className="rounded-xl bg-muted/50 p-3">
              <span className="flex items-center gap-2 text-xs font-medium text-foreground/80">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: COLOR_TRAMO[t.tramo] }} aria-hidden="true" />{TEXTO_TRAMO[t.tramo]}</span>
              <span className="mt-1 block break-words text-base font-bold tabular-nums xl:text-lg">{dinero(t.importe, m)}</span>
              <span className="text-xs text-foreground/80">{t.unidades === 1 ? '1 unidad' : `${t.unidades} unidades`}</span></li>)}</ul>
        </>}
      </motion.div>
    </div>

    {serie.length > 0 && <motion.div {...aparecer(2)} className={tarjeta}>
      <h2 className="font-semibold">Emitido y cobrado, mes a mes</h2>
      <div className="mt-3 h-64"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
        <XAxis dataKey="mes" tickLine={false} axisLine={false} fontSize={12} />
        <YAxis yAxisId="m" tickFormatter={compacto} tickLine={false} axisLine={false} fontSize={12} width={48} />
        <YAxis yAxisId="p" orientation="right" domain={[0, 100]} tickFormatter={(v) => `${v} %`} tickLine={false} axisLine={false} fontSize={12} width={44} />
        <Tooltip formatter={(value: number, name: string) => name === '% cobrado' ? `${value} %` : dinero(String(value), m)} />
        <Legend />
        <Bar yAxisId="m" dataKey="emitido" name="Emitido" fill="#93c5fd" radius={[6, 6, 0, 0]} />
        <Bar yAxisId="m" dataKey="cobrado" name="Cobrado" fill="#10b981" radius={[6, 6, 0, 0]} />
        <Line yAxisId="p" type="monotone" dataKey="pct" name="% cobrado" stroke="#6366f1" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
      </ComposedChart></ResponsiveContainer></div>
      <ul className="sr-only">{datos.cobranza_mensual.map((p) => <li key={p.periodo}>{p.periodo}: emitido {dinero(p.emitido, m)}, cobrado {dinero(p.cobrado, m)}</li>)}</ul>
    </motion.div>}

    <div className="grid gap-4 lg:grid-cols-2">
      <motion.div {...aparecer(3)} className={tarjeta}>
        <h2 className="font-semibold">Mayores deudores</h2>
        {!datos.deudores.length ? <p className="mt-2 text-sm text-muted-foreground">Nadie tiene deuda vencida.</p>
          : <ul className="mt-2 divide-y divide-border">{datos.deudores.map((d) => <li key={d.unidad_id}>
            <button type="button" onClick={() => onAbrir(d.comunidad_id, 'cobranza')}
              className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-sm hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
              <span className="min-w-0"><span className="font-semibold">{d.unidad}</span>{d.titular ? ` · ${d.titular}` : ''}
                <span className="block truncate text-xs text-muted-foreground">{d.comunidad}</span></span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="rounded-full px-2 py-0.5 text-xs font-semibold" style={{ backgroundColor: COLOR_TRAMO[tramoDe(d.dias)], color: LETRA_TRAMO[tramoDe(d.dias)] }}>
                  {d.dias} días</span>
                <span className="font-bold tabular-nums">{dinero(d.vencido, d.moneda)}</span></span>
            </button></li>)}</ul>}
      </motion.div>

      <motion.div {...aparecer(4)} className={tarjeta}>
        <h2 className="font-semibold">Cada comunidad</h2>
        <ul className="mt-2 space-y-3">{datos.por_comunidad.map((c) => {
          const cobranza = c.cobranza_pct === null ? null : Number(c.cobranza_pct);
          return <li key={c.id}><button type="button" onClick={() => onAbrir(c.id)}
            className="w-full rounded-xl p-2 text-left text-sm hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <span className="flex justify-between gap-2"><span className="truncate font-semibold">{c.nombre}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{Number(c.vencido) > 0 ? `${dinero(c.vencido, c.moneda)} vencidos` : 'Al día'}</span></span>
            {cobranza !== null && <span className="mt-1.5 flex items-center gap-2">
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500" style={{ width: `${Math.min(100, cobranza)}%` }} /></span>
              <span className="w-24 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{cobranza.toLocaleString('es-AR')} % cobrado</span></span>}
            {c.morosidad_pct !== null && <span className="mt-1 block text-xs text-muted-foreground">Morosidad {Number(c.morosidad_pct).toLocaleString('es-AR')} % ({c.unidades_morosas} de {c.unidades})</span>}
          </button></li>;
        })}</ul>
      </motion.div>
    </div>

    {datos.reclamos.abiertos > 0 && <motion.div {...aparecer(5)} className={tarjeta}>
      <h2 className="font-semibold">Reclamos abiertos según cuánto esperan</h2>
      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{datos.reclamos.espera.map((e, i) =>
        <li key={e.tramo} className="rounded-xl p-3" style={{ backgroundColor: ['#10b98122', '#eab30822', '#f9731622', '#dc262622'][i] }}>
          <span className="block text-2xl font-bold tabular-nums">{e.cantidad}</span>
          <span className="text-xs text-foreground/80">{e.tramo}</span></li>)}</ul>
    </motion.div>}
  </section>;
}
