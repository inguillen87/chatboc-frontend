import React from 'react';
import { AlertTriangle, Building, Megaphone, Users, Wallet } from 'lucide-react';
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

const FILA = 'group block min-h-11 w-full rounded-md py-2 text-left underline-offset-2 hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export const fecha = (iso: string | null) => {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
};

export default function TableroComunidades({ tablero, onAbrir }: { tablero: Tablero; onAbrir: (id: number) => void }) {
  const { totales } = tablero;
  const cifras: [string, number, typeof Users, string][] = [
    ['Reclamos abiertos', totales.reclamos_abiertos, AlertTriangle, 'from-orange-500/20 to-orange-500/5 text-orange-800 dark:text-orange-300'],
    ['Avisos vigentes', totales.avisos_vigentes, Megaphone, 'from-sky-500/20 to-sky-500/5 text-sky-800 dark:text-sky-300'],
    ['Unidades', totales.unidades, Building, 'from-teal-500/20 to-teal-500/5 text-teal-800 dark:text-teal-300'],
    ['Personas', totales.personas, Users, 'from-violet-500/20 to-violet-500/5 text-violet-800 dark:text-violet-300'],
  ];
  const saldos = (tablero.saldos_a_cobrar ?? []).filter((saldo) => Number(saldo.importe) > 0);
  const idDe = (nombre: string) => tablero.comunidades.find((comunidad) => comunidad.nombre === nombre)?.id;
  return <section aria-label="Resumen de la administración">
    {saldos.length > 0 && <div className="mb-3 flex items-center gap-4 rounded-2xl bg-gradient-to-r from-emerald-500/20 via-emerald-500/10 to-transparent p-5">
      <span className="rounded-xl bg-emerald-500/20 p-3 text-emerald-800 dark:text-emerald-300"><Wallet className="h-6 w-6" aria-hidden="true" /></span>
      <div><p className="text-sm text-foreground/80">Para cobrar en todas tus comunidades</p>
        <p className="text-3xl font-bold tabular-nums">{saldos.map((saldo) => dinero(saldo.importe, saldo.moneda)).join(' y ')}</p></div>
    </div>}
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">{cifras.map(([label, value, Icono, color]) =>
      <div key={label} className={`rounded-2xl bg-gradient-to-br p-4 ${color}`}>
        <dt className="flex items-center gap-2 text-sm font-medium"><Icono className="h-4 w-4" aria-hidden="true" />{label}</dt>
        <dd className="mt-1 text-3xl font-bold tabular-nums text-foreground">{value.toLocaleString('es-AR')}</dd>
      </div>)}</dl>

    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-border border-t-4 border-t-orange-500 bg-card p-5">
        <h2 className="font-semibold">Reclamos abiertos</h2>
        {!tablero.reclamos_recientes.length ? <p className="mt-2 text-sm text-muted-foreground">No hay reclamos abiertos en tus comunidades.</p>
          : <ul className="mt-2 divide-y divide-border">{tablero.reclamos_recientes.map((reclamo) => <li key={reclamo.ticket_id} className="text-sm">
            {/* The whole row opens the community: a target a finger finds, and a name that says where the claim is. */}
            <button type="button" className={FILA} onClick={() => { const id = idDe(reclamo.comunidad); if (id) onAbrir(id); }}>
              <span className="block font-medium group-hover:underline">{reclamo.asunto || 'Reclamo sin asunto'}</span>
              <span className="block text-muted-foreground">
                {reclamo.comunidad}{reclamo.unidad ? `, unidad ${reclamo.unidad}` : ''}{fecha(reclamo.fecha) ? `, ${fecha(reclamo.fecha)}` : ''}
              </span></button>
          </li>)}</ul>}
      </div>
      <div className="rounded-2xl border border-border border-t-4 border-t-teal-500 bg-card p-5">
        <h2 className="font-semibold">Para completar</h2>
        {!tablero.pendientes.length ? <p className="mt-2 text-sm text-muted-foreground">Todas tus comunidades tienen sus datos completos.</p>
          : <ul className="mt-2 divide-y divide-border">{tablero.pendientes.map((pendiente) => <li key={`${pendiente.comunidad_id}-${pendiente.tarea}`} className="text-sm">
            <button type="button" className={FILA} onClick={() => onAbrir(pendiente.comunidad_id)}>
              <span className="block font-medium group-hover:underline">{(TAREAS[pendiente.tarea] ?? (() => pendiente.tarea))(pendiente.cantidad)}</span>
              <span className="block text-muted-foreground">{pendiente.comunidad}</span></button>
          </li>)}</ul>}
      </div>
    </div>
  </section>;
}
