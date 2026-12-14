import React from 'react';
import { Link } from 'react-router-dom';
import { TICKET_DESK_PATH } from '@/utils/backofficeRoutes';
import { BarChart3, Building2, Home, Inbox, LayoutGrid, MessageCircle, Plus, Trees, Trophy, Vote } from 'lucide-react';

export interface ItemComunidad { id: number; nombre: string; tipo: string; reclamos?: number }
const ICONOS: Record<string, React.ComponentType<{ className?: string }>> = { consorcio: Building2, barrio_cerrado: Trees, club: Trophy };

const item = (activo: boolean) => `flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
  activo ? 'bg-primary/10 font-medium text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`;

/**
 * The frame of the communities product: who you are working for, your buildings one click
 * away, and the rest of the platform's tools (claims desk, surveys, analytics) next to them.
 */
export default function ComunidadesShell({ organizacion, comunidades, activa, herramientas, onInicio, onAbrir, onNueva, onMensajes, mensajes = false, children }: {
  organizacion: string | null; comunidades: ItemComunidad[]; activa: number | null; herramientas: boolean;
  onInicio: () => void; onAbrir: (id: number) => void; onNueva: () => void; onMensajes?: () => void; mensajes?: boolean; children: React.ReactNode;
}) {
  return <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-4 py-6 lg:flex-row lg:items-start">
    <nav aria-label="Comunidades" className="shrink-0 rounded-2xl border border-border bg-card p-3 lg:sticky lg:top-20 lg:w-64">
      <div className="px-3 pb-3 pt-1">
        <p className="text-xs text-muted-foreground">Administración</p>
        <p className="truncate text-sm font-semibold" title={organizacion ?? undefined}>{organizacion ?? 'Comunidades'}</p>
      </div>
      <button type="button" className={item(activa === null && !mensajes)} aria-current={activa === null && !mensajes ? 'page' : undefined} onClick={onInicio}>
        <Home className="h-4 w-4" aria-hidden="true" />Inicio
      </button>
      {onMensajes && <button type="button" className={item(mensajes)} aria-current={mensajes ? 'page' : undefined} onClick={onMensajes}>
        <MessageCircle className="h-4 w-4" aria-hidden="true" />Mensajes de WhatsApp
      </button>}

      <p className="mt-4 px-3 text-xs text-muted-foreground">Mis comunidades</p>
      <ul className="mt-1 flex gap-1 overflow-x-auto lg:max-h-[45vh] lg:flex-col lg:overflow-y-auto lg:overflow-x-visible">
        {comunidades.map((comunidad) => {
          const Icono = ICONOS[comunidad.tipo] ?? Building2;
          return <li key={comunidad.id} className="shrink-0 lg:shrink">
            <button type="button" className={item(activa === comunidad.id)} aria-current={activa === comunidad.id ? 'page' : undefined} onClick={() => onAbrir(comunidad.id)}>
              <Icono className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{comunidad.nombre}</span>
              {!!comunidad.reclamos && <span className="rounded-full bg-primary/15 px-1.5 text-xs tabular-nums text-foreground"
                aria-label={`${comunidad.reclamos} reclamos abiertos`}>{comunidad.reclamos}</span>}
            </button></li>;
        })}
      </ul>
      <button type="button" className={`${item(false)} mt-1`} onClick={onNueva}><Plus className="h-4 w-4" aria-hidden="true" />Nueva comunidad</button>

      {herramientas && <>
        <p className="mt-4 px-3 text-xs text-muted-foreground">Toda la administración</p>
        <ul className="mt-1 flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          <li className="shrink-0"><Link to={TICKET_DESK_PATH} className={item(false)}><Inbox className="h-4 w-4" aria-hidden="true" />Bandeja de reclamos</Link></li>
          <li className="shrink-0"><Link to="/admin/encuestas" className={item(false)}><Vote className="h-4 w-4" aria-hidden="true" />Encuestas</Link></li>
          <li className="shrink-0"><Link to="/analytics" className={item(false)}><BarChart3 className="h-4 w-4" aria-hidden="true" />Analíticas</Link></li>
          <li className="shrink-0"><Link to="/perfil" className={item(false)}><LayoutGrid className="h-4 w-4" aria-hidden="true" />Panel general</Link></li>
        </ul>
      </>}
    </nav>
    <main className="min-w-0 flex-1">{children}</main>
  </div>;
}
