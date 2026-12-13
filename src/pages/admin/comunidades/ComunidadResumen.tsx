import React, { useEffect, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Progress } from '@/components/ui/progress';
import { panel } from './comunidadesApi';
import { dinero, explicar, periodoTexto, RUBROS, type Liquidacion } from './ComunidadExpensas';

interface Cuenta { moneda: string; totales: { a_cobrar: string; vencido: string; cobrado: string; emitido: string; unidades_con_deuda_vencida: number; cobranza_pct: string | null } }
export interface Estado { reclamosAbiertos: number; avisos: number; unidades: number; sinPersonas: number; coeficientesCompletos: boolean }
type Pestana = 'expensas' | 'cobranza' | 'atencion' | 'vecinos';

// Fixed order of hues so a category keeps its colour from month to month; each slice is also named in the legend.
const COLORES = ['#2563eb', '#0d9488', '#d97706', '#7c3aed', '#db2777', '#059669', '#ea580c', '#475569', '#0891b2', '#65a30d'];

/** One screen: how the building stands this month and what needs the administrator next. */
export default function ComunidadResumen({ comunidadId, estado, onIr }: { comunidadId: number; estado: Estado; onIr: (pestana: Pestana) => void }) {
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
    <section aria-label="Cobranza" className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
      <h3 className="text-sm text-muted-foreground">Cobranza</h3>
      {cobranza === null ? <p className="mt-2 text-sm">Todavía no se emitieron expensas en esta comunidad.</p> : <>
        <p className="mt-1 text-3xl font-semibold tabular-nums">{cobranza.toLocaleString('es-AR')} %</p>
        <Progress value={Math.min(100, cobranza)} className="mt-3 h-2" aria-label={`Cobrado: ${cobranza} por ciento de lo emitido`} />
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-muted-foreground">Cobrado</dt><dd className="font-medium tabular-nums">{dinero(cuenta!.totales.cobrado, moneda)}</dd></div>
          <div><dt className="text-muted-foreground">A cobrar</dt><dd className="font-medium tabular-nums">{dinero(cuenta!.totales.a_cobrar, moneda)}</dd></div>
        </dl>
      </>}
    </section>

    <section aria-label="En qué se gastó" className="rounded-xl border border-border bg-card p-5 lg:col-span-3">
      <h3 className="text-sm text-muted-foreground">{mes ? `En qué se gastó en ${periodoTexto(mes.periodo).toLowerCase()}` : 'En qué se gasta'}</h3>
      {!mes ? <p className="mt-2 text-sm">Cuando emitas el primer mes, acá vas a ver el reparto de los gastos.</p>
        : <div className="mt-2 grid items-center gap-4 sm:grid-cols-[150px_1fr]">
          <div className="h-[150px]" aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><PieChart>
            <Pie data={rubros} dataKey="valor" nameKey="nombre" innerRadius={45} outerRadius={70} paddingAngle={2} strokeWidth={0}>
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

    <section aria-label="Qué sigue" className="rounded-xl border border-border bg-card p-5 lg:col-span-5">
      <h3 className="text-sm text-muted-foreground">Qué sigue</h3>
      {!pasos.length ? <p className="mt-2 text-sm">Todo al día en esta comunidad.</p>
        : <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{pasos.slice(0, 6).map((paso) => <li key={paso.texto}>
          <button type="button" onClick={() => onIr(paso.pestana)}
            className="h-full w-full rounded-lg border border-border p-3 text-left transition-colors hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <span className="block text-sm font-medium">{paso.texto}</span><span className="mt-0.5 block text-xs text-muted-foreground">{paso.detalle}</span>
          </button></li>)}</ul>}
    </section>
  </div>;
}
