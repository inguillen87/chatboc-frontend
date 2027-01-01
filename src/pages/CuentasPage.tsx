import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { CheckCircle2, FileText, Loader2, ReceiptText, TrendingDown, TrendingUp } from 'lucide-react';
import PieVecino, { useTituloDeComunidad } from '@/pages/vecino/PieVecino';
import { apiFetch } from '@/utils/api';
import { dinero, explicar, periodoTexto, RUBROS, type Comparacion } from '@/pages/admin/comunidades/ComunidadExpensas';

import ContenidoPrincipal from '@/components/layout/ContenidoPrincipal';
export interface GastoPublico {
  id: number; concepto: string; rubro: string; tipo: string; proveedor: string | null; comprobante: string | null;
  con_comprobante: boolean; importe: string; factura: { numero: string; fecha: string; aprobada_en: string | null } | null;
}
interface Cuentas {
  comunidad: string; tipo: string; moneda: string;
  periodos: { periodo: string; total: string }[];
  mes: { periodo: string; total: string; vencimiento: string | null; comparacion: Comparacion | null;
    por_rubro: { rubro: string; importe: string }[]; gastos: GastoPublico[]; con_comprobante: number } | null;
  cobranza: { emitido: string; cobrado: string; a_cobrar: string; cobranza_pct: string | null };
}

export const COLORES = ['#2563eb', '#0d9488', '#d97706', '#7c3aed', '#db2777', '#059669', '#ea580c', '#0891b2', '#65a30d', '#475569'];
const OPCIONES = { skipAuth: true, omitCredentials: true, omitTenant: true, isWidgetRequest: false, omitEntityToken: true,
  omitChatSessionId: true, cache: 'no-store' as const };

const fecha = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' });
const mesCorto = (periodo: string) => new Date(`${periodo}-15T12:00:00`).toLocaleDateString('es-AR', { month: 'short' }).replace('.', '');

/** How the owner sees one expense's trail: invoice, approval, receipt. */
export const rastro = (gasto: GastoPublico): string[] => {
  const pasos: string[] = [];
  if (gasto.factura) pasos.push(`Factura ${gasto.factura.numero} del ${fecha(gasto.factura.fecha)}`);
  else if (gasto.comprobante) pasos.push(gasto.comprobante);
  if (gasto.factura?.aprobada_en) pasos.push(`Aprobada el ${fecha(gasto.factura.aprobada_en)}`);
  return pasos;
};

/** Opens one receipt of the public page: the server hands a link that lives two minutes. */
export function VerComprobantePublico({ token, gastoId, grande = false }: { token: string; gastoId: number; grande?: boolean }) {
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState(false);
  const abrir = async () => {
    const ventana = window.open('', '_blank');
    if (ventana) ventana.opener = null;
    setOcupado(true); setFallo(false);
    try {
      const { url } = await apiFetch<{ url: string }>(`/api/v1/comunidades/cuentas/${encodeURIComponent(token)}/gastos/${gastoId}/comprobante`, OPCIONES);
      if (ventana) ventana.location.href = url; else window.location.assign(url);
    } catch { ventana?.close(); setFallo(true); } finally { setOcupado(false); }
  };
  return <span className="inline-flex flex-col">
    <button type="button" onClick={() => void abrir()} disabled={ocupado}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full bg-emerald-700 font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${grande ? 'px-4 py-2 text-sm' : 'px-3 py-1 text-xs'}`}>
      {ocupado ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <FileText className="h-4 w-4" aria-hidden="true" />}
      Ver comprobante</button>
    {fallo && <span role="alert" className="mt-1 text-xs text-destructive">No se pudo abrir. Probá de nuevo.</span>}
  </span>;
}

/** «Cuentas claras»: what every owner can check, month by month. No one's personal data. */
export default function CuentasPage() {
  const { token = '' } = useParams();
  const reducir = useMovimientoReducido();
  const [cuentas, setCuentas] = useState<Cuentas | null>(null);
  const [periodo, setPeriodo] = useState<string | null>(null);
  const [fallo, setFallo] = useState(false);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    setCargando(true);
    const q = periodo ? `?periodo=${encodeURIComponent(periodo)}` : '';
    apiFetch<{ cuentas: Cuentas }>(`/api/v1/comunidades/cuentas/${encodeURIComponent(token)}${q}`, OPCIONES)
      .then((data) => { setCuentas(data.cuentas); setFallo(false); })
      .catch(() => setFallo(true)).finally(() => setCargando(false));
  }, [token, periodo]);

  useTituloDeComunidad(cuentas?.comunidad, 'Cuentas claras');
  if (fallo && !cuentas) return <ContenidoPrincipal className="mx-auto max-w-xl px-4 py-16 text-center">
    <h1 className="text-xl font-semibold">No pudimos abrir estas cuentas</h1>
    <p className="mt-2 text-sm text-muted-foreground">Revisá que el enlace esté completo o pedile uno nuevo a la administración.</p></ContenidoPrincipal>;
  if (!cuentas) return <ContenidoPrincipal className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-muted-foreground">Cargando las cuentas…</ContenidoPrincipal>;

  const m = cuentas.moneda;
  const mes = cuentas.mes;
  const colorDe: Record<string, string> = {};
  (mes?.por_rubro ?? []).forEach((item, index) => { colorDe[item.rubro] = COLORES[index % COLORES.length]; });
  const rubros = (mes?.por_rubro ?? []).map((item) => ({ nombre: RUBROS[item.rubro] ?? item.rubro, valor: Number(item.importe), color: colorDe[item.rubro] }));
  const historia = [...cuentas.periodos].reverse().map((p) => ({ mes: mesCorto(p.periodo), periodo: p.periodo, total: Number(p.total) }));
  const diferencia = mes?.comparacion ? Number(mes.comparacion.diferencia) : 0;
  const pct = cuentas.cobranza.cobranza_pct === null ? null : Number(cuentas.cobranza.cobranza_pct);
  const entrada = (i: number) => reducir ? {} : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.04 * i, duration: 0.25 } };

  return <ContenidoPrincipal className="min-h-screen bg-gradient-to-b from-sky-50 via-background to-background pb-12 dark:from-sky-950/40">
    <header className="bg-gradient-to-r from-sky-700 via-indigo-700 to-violet-700 px-4 pb-10 pt-8 text-white">
      <div className="mx-auto max-w-3xl">
        <p className="flex items-center gap-2 text-sm font-medium text-white/85"><ReceiptText className="h-4 w-4" aria-hidden="true" />Cuentas claras</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{cuentas.comunidad}</h1>
        <p className="mt-1 text-sm text-white/85">Cada gasto del mes, con su factura y su comprobante.</p>
      </div>
    </header>

    <div className="mx-auto -mt-6 max-w-3xl space-y-4 px-4">
      {cuentas.periodos.length > 0 && <nav aria-label="Elegir el mes" className="flex gap-2 overflow-x-auto rounded-2xl bg-card p-2 shadow-sm">
        {cuentas.periodos.map((p) => {
          const activo = (periodo ?? cuentas.periodos[0].periodo) === p.periodo;
          return <button key={p.periodo} type="button" aria-pressed={activo} onClick={() => setPeriodo(p.periodo)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${activo ? 'bg-indigo-600 text-white' : 'bg-muted text-foreground hover:bg-indigo-100 dark:hover:bg-indigo-900/40'}`}>
            {periodoTexto(p.periodo)}</button>;
        })}
      </nav>}

      {!mes ? <section className="rounded-2xl bg-card p-6 text-center shadow-sm">
        <p className="font-semibold">Todavía no hay un mes emitido.</p>
        <p className="mt-1 text-sm text-muted-foreground">Cuando la administración emita las expensas, vas a ver acá cada gasto.</p></section>
      : <>
        <motion.section {...entrada(0)} aria-label="Total del mes" className={`grid gap-4 rounded-2xl bg-card p-5 shadow-sm sm:grid-cols-[1fr_170px] ${cargando ? 'opacity-60' : ''}`}>
          <div>
            <p className="text-sm text-muted-foreground">Gastos de {periodoTexto(mes.periodo).toLowerCase()}</p>
            <p className="mt-1 text-4xl font-bold tabular-nums">{dinero(mes.total, m)}</p>
            {mes.comparacion && diferencia !== 0 && <p className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${diferencia > 0 ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200' : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200'}`}>
              {diferencia > 0 ? <TrendingUp className="h-4 w-4" aria-hidden="true" /> : <TrendingDown className="h-4 w-4" aria-hidden="true" />}
              {explicar(mes.comparacion, m)}</p>}
            <p className="mt-3 flex items-center gap-1.5 text-sm"><CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
              {mes.con_comprobante} de {mes.gastos.length} gastos con comprobante</p>
            {mes.vencimiento && <p className="mt-1 text-sm text-muted-foreground">Vencimiento: {fecha(mes.vencimiento)}</p>}
          </div>
          {rubros.length > 0 && <div className="h-[170px]" aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><PieChart>
            <Pie data={rubros} dataKey="valor" nameKey="nombre" innerRadius={48} outerRadius={78} paddingAngle={2} strokeWidth={0}>
              {rubros.map((rubro) => <Cell key={rubro.nombre} fill={rubro.color} />)}</Pie>
            <Tooltip formatter={(value: number) => dinero(String(value), m)} /></PieChart></ResponsiveContainer></div>}
          {rubros.length > 0 && <ul className="grid gap-1.5 text-sm sm:col-span-2 sm:grid-cols-2">{rubros.map((rubro) => <li key={rubro.nombre} className="flex justify-between gap-3">
            <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ backgroundColor: rubro.color }} aria-hidden="true" />{rubro.nombre}</span>
            <span className="tabular-nums text-muted-foreground">{dinero(String(rubro.valor), m)}</span></li>)}</ul>}
        </motion.section>

        <section aria-labelledby="cuentas-gastos">
          <h2 id="cuentas-gastos" className="mb-2 mt-6 text-lg font-bold">Cada gasto</h2>
          <ul className="space-y-3">{mes.gastos.map((gasto, index) => <motion.li key={gasto.id} {...entrada(index + 1)}
            className="overflow-hidden rounded-2xl border-l-[6px] bg-card p-4 shadow-sm" style={{ borderLeftColor: colorDe[gasto.rubro] ?? '#94a3b8' }}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold">{gasto.concepto}</p>
                <p className="text-sm text-muted-foreground">{[gasto.proveedor, RUBROS[gasto.rubro] ?? gasto.rubro, gasto.tipo === 'extraordinario' ? 'Extraordinario' : null].filter(Boolean).join(' · ')}</p>
              </div>
              <p className="text-lg font-bold tabular-nums">{dinero(gasto.importe, m)}</p>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {rastro(gasto).map((paso) => <span key={paso} className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 text-xs font-medium text-sky-900 dark:bg-sky-900/40 dark:text-sky-100">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />{paso}</span>)}
              {gasto.con_comprobante ? <VerComprobantePublico token={token} gastoId={gasto.id} />
                : <span className="rounded-full bg-muted px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200">Sin comprobante cargado</span>}
            </div>
          </motion.li>)}</ul>
        </section>
      </>}

      {historia.length > 1 && <section aria-labelledby="cuentas-historia" className="rounded-2xl bg-card p-5 shadow-sm">
        <h2 id="cuentas-historia" className="font-bold">Total de cada mes</h2>
        <div className="mt-3 h-40"><ResponsiveContainer width="100%" height="100%"><BarChart data={historia}>
          <XAxis dataKey="mes" tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip formatter={(value: number) => dinero(String(value), m)} cursor={{ fill: 'rgba(99,102,241,0.08)' }} />
          <Bar dataKey="total" radius={[6, 6, 0, 0]} onClick={(d: unknown) => { const p = (d as { periodo?: string })?.periodo; if (p) setPeriodo(p); }} className="cursor-pointer">
            {historia.map((h) => <Cell key={h.periodo} fill={(periodo ?? cuentas.periodos[0]?.periodo) === h.periodo ? '#4f46e5' : '#c7d2fe'} />)}</Bar>
        </BarChart></ResponsiveContainer></div>
        <ul className="sr-only">{historia.map((h) => <li key={h.periodo}>{periodoTexto(h.periodo)}: {dinero(String(h.total), m)}</li>)}</ul>
      </section>}

      {pct !== null && <section aria-label="Cobranza" className="rounded-2xl bg-card p-5 shadow-sm">
        <div className="flex items-baseline justify-between gap-3"><h2 className="font-bold">Lo que se cobró</h2>
          <span className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-300">{pct.toLocaleString('es-AR')} %</span></div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Se cobró el ${pct} por ciento de lo emitido`}>
          <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500" style={{ width: `${Math.min(100, pct)}%` }} /></div>
        <p className="mt-2 text-sm text-muted-foreground">Cobrado {dinero(cuentas.cobranza.cobrado, m)} de {dinero(cuentas.cobranza.emitido, m)} emitidos.</p>
      </section>}

      <p className="px-1 text-center text-xs text-muted-foreground">Información de solo lectura. No muestra datos personales ni la deuda de ninguna unidad.</p>
      <PieVecino />
    </div>
  </ContenidoPrincipal>;
}
