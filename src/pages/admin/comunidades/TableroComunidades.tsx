import React from 'react';
import { dinero } from './ComunidadExpensas';

export interface Tablero {
  saldos_a_cobrar?: { moneda: string; importe: string }[];
  totales: { comunidades: number; unidades: number; personas: number; reclamos_abiertos: number; reclamos_total: number; avisos_vigentes: number };
  comunidades: { id: number; nombre: string; unidades: number; personas: number; reclamos_abiertos: number; avisos_vigentes: number; unidades_sin_personas?: number; coeficientes_completos?: boolean }[];
  pendientes: { comunidad_id: number; comunidad: string; tarea: string; cantidad?: number }[];
  reclamos_recientes: { ticket_id: number; asunto: string | null; categoria: string | null; estado: string | null; unidad: string | null; comunidad: string; fecha: string | null }[];
}

const TAREAS: Record<string, (cantidad?: number) => string> = {
  cargar_unidades: () => 'Cargar las unidades',
  completar_coeficientes: () => 'Completar los coeficientes hasta 100 %',
  cargar_personas: (cantidad) => cantidad === 1 ? 'Cargar las personas de 1 unidad' : `Cargar las personas de ${cantidad} unidades`,
};

export const fecha = (iso: string | null) => {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
};

export default function TableroComunidades({ tablero, onAbrir }: { tablero: Tablero; onAbrir: (id: number) => void }) {
  const { totales } = tablero;
  const cifras: [string, number][] = [
    ['Reclamos abiertos', totales.reclamos_abiertos], ['Avisos vigentes', totales.avisos_vigentes],
    ['Unidades', totales.unidades], ['Personas', totales.personas],
  ];
  const saldos = (tablero.saldos_a_cobrar ?? []).filter((saldo) => Number(saldo.importe) > 0);
  const idDe = (nombre: string) => tablero.comunidades.find((comunidad) => comunidad.nombre === nombre)?.id;
  return <section aria-label="Resumen de la administración">
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">{cifras.map(([label, value]) =>
      <div key={label} className="rounded-lg border border-border bg-card p-4">
        <dt className="text-sm text-muted-foreground">{label}</dt>
        <dd className="mt-1 text-2xl font-semibold tabular-nums">{value.toLocaleString('es-AR')}</dd>
      </div>)}</dl>
    {saldos.length > 0 && <p className="mt-3 rounded-lg border border-border bg-card p-4 text-sm">
      Expensas a cobrar: <strong className="tabular-nums">{saldos.map((saldo) => dinero(saldo.importe, saldo.moneda)).join(' y ')}</strong>
    </p>}

    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <div className="rounded-lg border border-border bg-card p-5">
        <h2 className="font-semibold">Reclamos abiertos</h2>
        {!tablero.reclamos_recientes.length ? <p className="mt-2 text-sm text-muted-foreground">No hay reclamos abiertos en tus comunidades.</p>
          : <ul className="mt-2 divide-y divide-border">{tablero.reclamos_recientes.map((reclamo) => <li key={reclamo.ticket_id} className="py-2 text-sm">
            <button type="button" className="text-left font-medium underline-offset-2 hover:underline"
              onClick={() => { const id = idDe(reclamo.comunidad); if (id) onAbrir(id); }}>{reclamo.asunto || 'Reclamo sin asunto'}</button>
            <span className="block text-muted-foreground">
              {reclamo.comunidad}{reclamo.unidad ? `, unidad ${reclamo.unidad}` : ''}{fecha(reclamo.fecha) ? `, ${fecha(reclamo.fecha)}` : ''}
            </span>
          </li>)}</ul>}
      </div>
      <div className="rounded-lg border border-border bg-card p-5">
        <h2 className="font-semibold">Para completar</h2>
        {!tablero.pendientes.length ? <p className="mt-2 text-sm text-muted-foreground">Todas tus comunidades tienen sus datos completos.</p>
          : <ul className="mt-2 divide-y divide-border">{tablero.pendientes.map((pendiente) => <li key={`${pendiente.comunidad_id}-${pendiente.tarea}`} className="py-2 text-sm">
            <button type="button" className="text-left font-medium underline-offset-2 hover:underline" onClick={() => onAbrir(pendiente.comunidad_id)}>
              {(TAREAS[pendiente.tarea] ?? (() => pendiente.tarea))(pendiente.cantidad)}</button>
            <span className="block text-muted-foreground">{pendiente.comunidad}</span>
          </li>)}</ul>}
      </div>
    </div>
  </section>;
}
