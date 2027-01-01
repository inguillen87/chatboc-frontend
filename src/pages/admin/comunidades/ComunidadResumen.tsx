import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { ChevronRight } from 'lucide-react';
import { Cell, Pie, PieChart, PolarAngleAxis, RadialBar, RadialBarChart, ResponsiveContainer, Tooltip } from 'recharts';
import { AREAS, type Area } from './areas';
import { useVocabulario } from './vocabulario';
import { panel } from './comunidadesApi';
import { dinero, explicar, periodoTexto, RUBROS, type Liquidacion } from './ComunidadExpensas';

interface Cuenta { moneda: string; totales: { a_cobrar: string; vencido: string; cobrado: string; emitido: string; unidades_con_deuda_vencida: number; cobranza_pct: string | null } }
export interface Estado { reclamosAbiertos: number; avisos: number; unidades: number; sinPersonas: number; coeficientesCompletos: boolean }
type Pestana = Area;

// Fixed order of hues so a category keeps its colour from month to month; each slice is also named in the legend.
const COLORES = ['#2563eb', '#0d9488', '#d97706', '#7c3aed', '#db2777', '#059669', '#ea580c', '#475569', '#0891b2', '#65a30d'];

/** One screen: how the building stands this month and what needs the administrator next. */
/** The six things an administrator does most, one tap each, each in its area's colour. */
export const ACCIONES: { area: Area; titulo: string; detalle: string }[] = [
  { area: 'cobranza', titulo: 'Registrar un pago', detalle: 'Y mandar el recibo' },
  { area: 'expensas', titulo: 'Preparar el mes', detalle: 'Gastos y reparto' },
  { area: 'atencion', titulo: 'Publicar un aviso', detalle: 'Y ver quién lo leyó' },
  { area: 'facturas', titulo: 'Cargar una factura', detalle: 'Con foto, sin tipear' },
  { area: 'vida', titulo: 'Vida en común', detalle: 'Obras, votos, reservas, mercado y oficios' },
  { area: 'vecinos', titulo: 'Vecinos', detalle: 'Altas y teléfonos' },
];

export default function ComunidadResumen({ comunidadId, estado, onIr }: { comunidadId: number; estado: Estado; onIr: (pestana: Pestana) => void }) {
  const quieto = useMovimientoReducido();
  const voc = useVocabulario();
  const [cuenta, setCuenta] = useState<Cuenta | null>(null);
  const [mes, setMes] = useState<Liquidacion | null>(null);
  const [hayBorrador, setHayBorrador] = useState(false);
  useEffect(() => {
    let vigente = true;
    const base = `/api/v1/comunidades/${comunidadId}/expensas`;
    panel<{ cuenta: Cuenta; liquidaciones: { id: number; estado: string }[] }>(base).then(async (data) => {
      if (!vigente) return;
      setCuenta(data.cuenta); setHayBorrador(data.liquidaciones.some((item) => item.estado === 'borrador'));
      const emitida = data.liquidaciones.find((item) => item.estado === 'emitida');
      if (emitida) { const detalle = await panel<{ liquidacion: Liquidacion }>(`${base}/liquidaciones/${emitida.id}`); if (vigente) setMes(detalle.liquidacion); }
    }).catch(() => undefined);
    return () => { vigente = false; };
  }, [comunidadId]);

  const moneda = cuenta?.moneda ?? 'ARS';
  const cobranza = cuenta?.totales.cobranza_pct ? Number(cuenta.totales.cobranza_pct) : null;
  const morosas = cuenta?.totales.unidades_con_deuda_vencida ?? 0;
  const rubros = (mes?.por_rubro ?? []).map((item, index) => ({ nombre: RUBROS[item.rubro] ?? item.rubro, valor: Number(item.importe), color: COLORES[index % COLORES.length] }));

  const pasos: { texto: string; detalle: string; pestana: Pestana }[] = [];
  if (!estado.unidades) pasos.push({ texto: 'Cargar las unidades', detalle: 'Es lo primero: sin unidades no se puede liquidar.', pestana: 'vecinos' });
  else if (!estado.coeficientesCompletos) pasos.push({ texto: 'Completar los coeficientes', detalle: 'Tienen que sumar 100 % para repartir los gastos.', pestana: 'vecinos' });
  if (estado.unidades && estado.sinPersonas) pasos.push({ texto: estado.sinPersonas === 1 ? 'Cargar las personas de 1 unidad' : `Cargar las personas de ${estado.sinPersonas} unidades`, detalle: 'Para que el asistente las reconozca cuando escriban.', pestana: 'vecinos' });
  if (morosas) pasos.push({ texto: morosas === 1 ? '1 unidad con deuda vencida' : `${morosas} unidades con deuda vencida`, detalle: `${dinero(cuenta!.totales.vencido, moneda)} vencidos.`, pestana: 'cobranza' });
  if (estado.reclamosAbiertos) pasos.push({ texto: estado.reclamosAbiertos === 1 ? '1 reclamo abierto' : `${estado.reclamosAbiertos} reclamos abiertos`, detalle: 'Los vecinos ven el estado sin tener que preguntar.', pestana: 'atencion' });
  if (hayBorrador) pasos.push({ texto: 'Hay un mes en preparación', detalle: 'Terminá de cargar los gastos y emitilo.', pestana: 'expensas' });
  else if (estado.unidades && estado.coeficientesCompletos) pasos.push({ texto: 'Preparar las expensas del mes', detalle: 'Cargá los gastos y mirá cuánto le toca a cada unidad.', pestana: 'expensas' });

  return <div className="grid gap-4 lg:grid-cols-5">
    <nav aria-label="Acciones rápidas" className="lg:col-span-5">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{ACCIONES.map((accion, i) => { const area = AREAS[accion.area]; const Icono = area.icono; return (
        <motion.li key={accion.titulo} initial={quieto ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.25 }}>
          <motion.button type="button" onClick={() => onIr(accion.area)} whileHover={quieto ? undefined : { y: -3 }} whileTap={quieto ? undefined : { scale: 0.97 }}
            className="flex h-full min-h-[104px] w-full flex-col items-start gap-2 rounded-2xl border border-border bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <span className={`rounded-xl p-2.5 ${area.chip}`}><Icono className="h-5 w-5" aria-hidden="true" /></span>
            <span><span className="block text-sm font-semibold leading-tight">{accion.titulo}</span>
              <span className="block text-xs text-muted-foreground">{accion.detalle}</span></span>
          </motion.button></motion.li>); })}</ul>
    </nav>
    <section aria-label="Cobranza" className="rounded-2xl border border-border bg-card p-5 lg:col-span-2">
      <h3 className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><span className={`rounded-md p-1 ${AREAS.cobranza.chip}`}>
        <AREAS.cobranza.icono className="h-3.5 w-3.5" aria-hidden="true" /></span>Cobranza</h3>
      {cobranza === null ? <p className="mt-2 text-sm">Todavía no se emitieron {voc.expensas} en esta comunidad.</p> : <>
        <div className="relative mx-auto mt-1 h-40 w-40">
          <ResponsiveContainer width="100%" height="100%">
            <RadialBarChart accessibilityLayer={false} innerRadius="74%" outerRadius="100%" data={[{ valor: Math.min(100, cobranza) }]} startAngle={90} endAngle={-270}>
              <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
              <RadialBar dataKey="valor" cornerRadius={20} fill="#10b981" background={{ fill: 'hsl(var(--muted))' }}
                isAnimationActive={!quieto} animationDuration={900} />
            </RadialBarChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center" aria-label={`Cobrado: ${cobranza} por ciento de lo emitido`}>
            <span className="text-3xl font-bold tabular-nums">{Math.round(cobranza)}%</span>
            <span className="text-xs text-muted-foreground">cobrado</span>
          </div>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-lg bg-emerald-500/10 p-2"><dt className="text-xs text-foreground/80">Cobrado</dt><dd className="font-semibold tabular-nums">{dinero(cuenta!.totales.cobrado, moneda)}</dd></div>
          <div className="rounded-lg bg-rose-500/10 p-2"><dt className="text-xs text-foreground/80">Vencido</dt><dd className="font-semibold tabular-nums">{dinero(cuenta!.totales.vencido, moneda)}</dd></div>
        </dl>
      </>}
    </section>

    <section aria-label="En qué se gastó" className="rounded-2xl border border-border bg-card p-5 lg:col-span-3">
      <h3 className="text-sm text-muted-foreground">{mes ? `En qué se gastó en ${periodoTexto(mes.periodo).toLowerCase()}` : 'En qué se gasta'}</h3>
      {!mes ? <p className="mt-2 text-sm">Cuando emitas el primer mes, acá vas a ver el reparto de los gastos.</p>
        : <div className="mt-2 grid items-center gap-4 sm:grid-cols-[150px_1fr]">
          <div className="h-[150px]" aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><PieChart accessibilityLayer={false}>
            <Pie rootTabIndex={-1} data={rubros} dataKey="valor" nameKey="nombre" innerRadius={45} outerRadius={70} paddingAngle={2} strokeWidth={0}>
              {rubros.map((rubro) => <Cell key={rubro.nombre} fill={rubro.color} />)}</Pie>
            <Tooltip formatter={(value: number) => dinero(String(value), moneda)} />
          </PieChart></ResponsiveContainer></div>
          <div>
            <p className="text-2xl font-semibold tabular-nums">{dinero(mes.total, moneda)}</p>
            {mes.comparacion && <p className="mt-1 text-sm text-muted-foreground">{explicar(mes.comparacion, moneda)}</p>}
            <ul className="mt-3 grid gap-1 text-sm">{rubros.slice(0, 5).map((rubro) => <li key={rubro.nombre} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: rubro.color }} aria-hidden="true" />{rubro.nombre}</span>
              <span className="tabular-nums text-muted-foreground">{dinero(String(rubro.valor), moneda)}</span></li>)}</ul>
          </div>
        </div>}
    </section>

    <section aria-label="Qué sigue" className="rounded-2xl border border-border bg-card p-5 lg:col-span-5">
      <h3 className="text-sm text-muted-foreground">Qué sigue</h3>
      {!pasos.length ? <p className="mt-2 text-sm">Todo al día en esta comunidad.</p>
        : <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{pasos.slice(0, 6).map((paso) => <li key={paso.texto}>
          <button type="button" onClick={() => onIr(paso.pestana)}
            className={`group flex h-full w-full items-center gap-3 rounded-xl border border-border border-l-4 ${AREAS[paso.pestana].borde} p-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary`}>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{paso.texto}</span><span className="mt-0.5 block text-xs text-muted-foreground">{paso.detalle}</span></span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </button></li>)}</ul>}
    </section>
  </div>;
}
