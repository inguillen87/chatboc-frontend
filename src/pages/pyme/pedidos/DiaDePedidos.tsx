import React from 'react';
import { ArrowRight, PackageCheck, PackagePlus, Truck, type LucideIcon } from 'lucide-react';

import { momentoDe, type Momento } from '@/features/orders/momentoDelPedido';
import type { Order } from '@/types/unified';
import { hace } from '@/utils/tiempoRelativo';

const TAREAS: Array<{ id: Momento; icono: LucideIcon; uno: string; varios: string; color: string }> = [
  { id: 'nuevos', icono: PackagePlus, uno: 'pedido nuevo por confirmar', varios: 'pedidos nuevos por confirmar', color: 'text-blue-700 bg-blue-500/10 dark:text-blue-200' },
  { id: 'despachar', icono: Truck, uno: 'pedido para preparar y despachar', varios: 'pedidos para preparar y despachar', color: 'text-amber-800 bg-amber-500/10 dark:text-amber-200' },
  { id: 'camino', icono: PackageCheck, uno: 'pedido en camino, sin marcar como entregado', varios: 'pedidos en camino, sin marcar como entregados', color: 'text-violet-800 bg-violet-500/10 dark:text-violet-200' },
];

/** What waits today, oldest first: the place beside the list says what to do instead of asking to choose. */
export function DiaDePedidos({ pedidos, onAbrir }: { pedidos: Order[]; onAbrir: (momento: Momento, pedido: Order) => void }) {
  const tareas = TAREAS.map((tarea) => {
    const suyos = pedidos.filter((p) => momentoDe(p.status) === tarea.id);
    return { ...tarea, suyos, primero: suyos.reduce<Order | null>((a, b) => (!a || new Date(b.created_at) < new Date(a.created_at) ? b : a), null) };
  }).filter((tarea) => tarea.primero);
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto p-5 lg:p-8">
      <h2 className="text-lg font-semibold tracking-tight">{tareas.length ? 'Lo que espera hoy' : 'Está todo al día'}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{tareas.length ? 'Empezá por el más antiguo de cada grupo, o elegí un pedido de la lista.' : 'No hay pedidos por confirmar, despachar ni entregar. Elegí uno de la lista para ver qué llevó.'}</p>
      {tareas.length ? (
        <ul className="mt-4 divide-y divide-border/60 rounded-xl border border-border/70">
          {tareas.map(({ id, icono: Icono, uno, varios, color, suyos, primero }) => (
            <li key={id}>
              <button type="button" onClick={() => onAbrir(id, primero as Order)} className="group flex min-h-16 w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/50 sm:px-4">
                <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${color}`}><Icono className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-foreground"><strong className="text-lg tabular-nums">{suyos.length}</strong> {suyos.length === 1 ? uno : varios}</span>
                  <span className="block text-xs text-muted-foreground">El más antiguo entró {hace((primero as Order).created_at)}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
