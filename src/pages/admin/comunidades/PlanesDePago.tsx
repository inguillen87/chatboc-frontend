import { useCallback, useEffect, useId, useState } from 'react';
import { CalendarClock, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { mensaje, panel } from './comunidadesApi';
import { dinero } from './ComunidadExpensas';

interface Cuota { numero: number; vence: string; importe: string; estado: 'pagada' | 'pendiente' | 'vencida' }
export interface Plan {
  id: number; unidad: string | null; deuda: string; cuotas: number; importe_cuota: string; estado: 'vigente' | 'cumplido';
  pagado: string; cuotas_pagadas: number; atrasado: boolean; proxima: Cuota | null; calendario: Cuota[];
}

const OPCIONES = [2, 3, 4, 6, 9, 12, 18, 24];
const ERRORES: Record<string, string> = {
  plan_ya_vigente: 'Esa unidad ya tiene un plan en curso.', plan_sin_deuda: 'Esa unidad no tiene deuda para financiar.',
  plan_fecha_invalida: 'La primera cuota tiene que vencer entre hoy y dentro de tres meses.',
  plan_unidad_desconocida: 'Elegí una unidad.', plan_cuotas_invalidas: 'Elegí entre 2 y 24 cuotas.',
};
const fechaCorta = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
const enUnMes = () => { const d = new Date(); d.setMonth(d.getMonth() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** What each instalment would be, to the cent, before agreeing on it. */
export const cuotaEstimada = (deuda: number, cuotas: number) => Math.floor((deuda / cuotas) * 100) / 100;

/** Payment plans: split a unit's debt into instalments and follow how it goes. */
export default function PlanesDePago({ comunidadId, moneda, deudores, onCambio }: {
  comunidadId: number; moneda: string; deudores: { unidad: string; saldo: string }[]; onCambio: () => void;
}) {
  const id = useId();
  const base = `/api/v1/comunidades/${comunidadId}/planes`;
  const [planes, setPlanes] = useState<Plan[] | null>(null);
  const [nuevo, setNuevo] = useState({ unidad: '', cuotas: 6, primera: enUnMes() });
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try { setPlanes((await panel<{ planes: Plan[] }>(base)).planes); } catch { setPlanes([]); }
  }, [base]);
  useEffect(() => { void cargar(); }, [cargar]);

  const conPlan = new Set((planes ?? []).filter((p) => p.estado === 'vigente').map((p) => p.unidad));
  const elegibles = deudores.filter((d) => Number(d.saldo) > 0 && !conPlan.has(d.unidad));
  const deuda = Number(elegibles.find((d) => d.unidad === nuevo.unidad)?.saldo ?? 0);
  const crear = async () => {
    setOcupado(true); setEstado(null);
    try {
      await panel(base, { method: 'POST', body: { unidad: nuevo.unidad, cuotas: nuevo.cuotas, primera: nuevo.primera } });
      setEstado(`Plan creado para ${nuevo.unidad}.`); setNuevo({ ...nuevo, unidad: '' }); await cargar(); onCambio();
    } catch (error) { setEstado(ERRORES[(error as { body?: { reason_code?: string } })?.body?.reason_code ?? ''] ?? mensaje(error)); }
    finally { setOcupado(false); }
  };
  const anular = async (plan: Plan) => {
    setOcupado(true);
    try { await panel(`${base}/${plan.id}/anular`, { method: 'POST', body: {} }); await cargar(); setEstado('Plan anulado. Los pagos hechos siguen en la cuenta.'); }
    catch (error) { setEstado(mensaje(error)); } finally { setOcupado(false); }
  };
  const selectClass = 'mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm';

  return <section aria-labelledby={`${id}-t`} className="mt-5 rounded-2xl border border-border border-t-4 border-t-violet-500 bg-card p-5">
    <h3 id={`${id}-t`} className="flex items-center gap-2 text-lg font-semibold"><CalendarClock className="h-5 w-5 text-violet-500" aria-hidden="true" />Planes de pago</h3>
    <p className="mt-1 text-sm text-muted-foreground">Dividí una deuda en cuotas. Los pagos se registran como siempre y el plan muestra cuánto falta. El vecino lo consulta por WhatsApp escribiendo «mi plan».</p>

    {elegibles.length > 0 && <form className="mt-4 grid gap-3 rounded-xl bg-violet-500/5 p-4 sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-end"
      onSubmit={(event) => { event.preventDefault(); void crear(); }}>
      <div><Label htmlFor={`${id}-u`}>Unidad</Label>
        <select id={`${id}-u`} required className={selectClass} value={nuevo.unidad} onChange={(event) => setNuevo({ ...nuevo, unidad: event.target.value })}>
          <option value="">Elegí quién debe</option>
          {elegibles.map((d) => <option key={d.unidad} value={d.unidad}>{d.unidad} · {dinero(d.saldo, moneda)}</option>)}</select></div>
      <div><Label htmlFor={`${id}-c`}>Cuotas</Label>
        <select id={`${id}-c`} className={selectClass} value={nuevo.cuotas} onChange={(event) => setNuevo({ ...nuevo, cuotas: Number(event.target.value) })}>
          {OPCIONES.map((n) => <option key={n} value={n}>{n} cuotas</option>)}</select></div>
      <div><Label htmlFor={`${id}-f`}>Primera cuota</Label>
        <input id={`${id}-f`} type="date" required className={selectClass} value={nuevo.primera} onChange={(event) => setNuevo({ ...nuevo, primera: event.target.value })} /></div>
      <Button type="submit" size="lg" disabled={ocupado || !nuevo.unidad} className="bg-violet-600 hover:bg-violet-700">Crear plan</Button>
      {deuda > 0 && <p className="text-sm sm:col-span-4"><strong>{nuevo.cuotas} cuotas de {dinero(String(cuotaEstimada(deuda, nuevo.cuotas)), moneda)}</strong> por {dinero(String(deuda), moneda)}.</p>}
    </form>}
    {estado && <p role="status" className="mt-3 text-sm font-medium">{estado}</p>}

    {planes && planes.length > 0 && <ul className="mt-4 grid gap-3 sm:grid-cols-2">{planes.map((plan) => {
      const pct = Math.round((plan.cuotas_pagadas / plan.cuotas) * 100);
      return <li key={plan.id} className={`rounded-xl border p-4 ${plan.atrasado ? 'border-rose-400 bg-rose-500/5' : plan.estado === 'cumplido' ? 'border-emerald-400 bg-emerald-500/5' : 'border-border'}`}>
        <div className="flex items-baseline justify-between gap-2"><span className="text-base font-bold">{plan.unidad}</span>
          <span className="text-sm tabular-nums text-muted-foreground">{plan.cuotas} × {dinero(plan.importe_cuota, moneda)}</span></div>
        <div className="mt-2 flex gap-1" role="img" aria-label={`${plan.cuotas_pagadas} de ${plan.cuotas} cuotas pagadas`}>
          {plan.calendario.map((c) => <span key={c.numero} title={`Cuota ${c.numero}: ${fechaCorta(c.vence)}`}
            className={`h-2.5 flex-1 rounded-full ${c.estado === 'pagada' ? 'bg-emerald-500' : c.estado === 'vencida' ? 'bg-rose-500' : 'bg-muted'}`} />)}</div>
        <p className="mt-2 flex items-center gap-1.5 text-sm">
          {plan.estado === 'cumplido' ? <><CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />Plan cumplido</>
            : plan.atrasado ? <><AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-300" aria-hidden="true" />Cuota atrasada · {plan.cuotas_pagadas} de {plan.cuotas} pagas</>
            : <>{plan.cuotas_pagadas} de {plan.cuotas} pagas ({pct} %){plan.proxima ? ` · la ${plan.proxima.numero} vence el ${fechaCorta(plan.proxima.vence)}` : ''}</>}</p>
        {plan.estado === 'vigente' && <button type="button" className="min-h-9 sm:min-h-7 mt-2 text-xs text-muted-foreground underline" disabled={ocupado} onClick={() => void anular(plan)}>Anular plan</button>}
      </li>;
    })}</ul>}
    {planes && planes.length === 0 && !elegibles.length && <p className="mt-3 text-sm text-muted-foreground">Nadie debe en esta comunidad: no hace falta ningún plan.</p>}
  </section>;
}
