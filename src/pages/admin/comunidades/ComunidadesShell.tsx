import React from 'react';
import { Link } from 'react-router-dom';
import { TICKET_DESK_PATH } from '@/utils/backofficeRoutes';
import { BarChart3, Building2, Home, Inbox, LayoutGrid, MessageCircle, Plus, Trees, Trophy, UsersRound, Vote } from 'lucide-react';

export interface ItemComunidad { id: number; nombre: string; tipo: string; reclamos?: number }
const ICONOS: Record<string, React.ComponentType<{ className?: string }>> = { consorcio: Building2, barrio_cerrado: Trees, complejo: Home, club: Trophy };
// Same colours as the community cards: buildings sky, gated communities green, clubs violet.
const TONOS: Record<string, string> = {
  consorcio: 'bg-sky-500/15 text-sky-600 dark:text-sky-300', barrio_cerrado: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
  complejo: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  club: 'bg-violet-500/15 text-violet-600 dark:text-violet-300' };
const Chip = ({ className, children }: { className: string; children: React.ReactNode }) =>
  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${className}`}>{children}</span>;

const item = (activo: boolean) => `flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
  activo ? 'bg-muted font-semibold text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'}`;

/**
 * The frame of the communities product: who you are working for, your buildings one click
 * away, and the rest of the platform's tools (claims desk, surveys, analytics) next to them.
 */
export default function ComunidadesShell({ buscador, organizacion, comunidades, activa, herramientas, onInicio, onAbrir, onNueva, onMensajes, mensajes = false, onEquipo, equipo = false, children }: {
  buscador?: React.ReactNode; organizacion: string | null; comunidades: ItemComunidad[]; activa: number | null; herramientas: boolean;
  onInicio: () => void; onAbrir: (id: number) => void; onNueva: () => void; onMensajes?: () => void; mensajes?: boolean; onEquipo?: () => void; equipo?: boolean; children: React.ReactNode;
}) {
  // On a phone the communities are one row that slides: the one that is open is brought into view.
  const fila = React.useRef<HTMLUListElement>(null);
  React.useEffect(() => {
    const lista = fila.current, actual = lista?.querySelector<HTMLElement>('[aria-current="page"]')?.parentElement;
    if (!lista || !actual || lista.scrollWidth <= lista.clientWidth) return;
    lista.scrollLeft = actual.offsetLeft - lista.offsetLeft - (lista.clientWidth - actual.offsetWidth) / 2;
  }, [activa, comunidades.length]);
  return <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-4 py-6 lg:flex-row lg:items-start">
    <nav aria-label="Comunidades" className="shrink-0 rounded-2xl border border-border bg-card p-3 lg:sticky lg:top-20 lg:w-64">
      <div className="px-3 pb-2 pt-1 lg:pb-3">
        <p className="hidden text-xs text-muted-foreground lg:block">Administración</p>
        <p className="truncate text-sm font-semibold" title={organizacion ?? undefined}>{organizacion ?? 'Comunidades'}</p>
      </div>
      {buscador && <div className="mb-2 px-1">{buscador}</div>}
      {/* On a phone the three sections sit in one row and the communities in another: the day's work starts on the first screen. */}
      <div className={`grid gap-1 lg:block ${onMensajes && onEquipo ? 'grid-cols-3' : onMensajes || onEquipo ? 'grid-cols-2' : 'grid-cols-1'} max-lg:[&>button]:flex-col max-lg:[&>button]:justify-center max-lg:[&>button]:gap-1 max-lg:[&>button]:px-1 max-lg:[&>button]:text-center max-lg:[&>button]:text-xs`}>
      <button type="button" className={item(activa === null && !mensajes && !equipo)} aria-current={activa === null && !mensajes && !equipo ? 'page' : undefined} onClick={onInicio}>
        <Chip className="bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"><Home className="h-4 w-4" aria-hidden="true" /></Chip>Inicio
      </button>
      {onMensajes && <button type="button" className={item(mensajes)} aria-current={mensajes ? 'page' : undefined} onClick={onMensajes}>
        <Chip className="bg-green-500/15 text-green-600 dark:text-green-300"><MessageCircle className="h-4 w-4" aria-hidden="true" /></Chip><span>Mensajes<span className="max-lg:sr-only"> de WhatsApp</span></span>
      </button>}
      {onEquipo && <button type="button" className={item(equipo)} aria-current={equipo ? 'page' : undefined} onClick={onEquipo}>
        <Chip className="bg-teal-500/15 text-teal-600 dark:text-teal-300"><UsersRound className="h-4 w-4" aria-hidden="true" /></Chip>Equipo
      </button>}
      </div>

      <p id="comunidades-mias" className="mt-4 px-3 text-xs text-muted-foreground max-lg:sr-only">Mis comunidades</p>
      <div className="max-lg:mt-2 max-lg:flex max-lg:items-center max-lg:gap-1 max-lg:border-t max-lg:border-border max-lg:pt-2">
      <ul ref={fila} aria-labelledby="comunidades-mias" className="mt-1 flex min-w-0 flex-1 gap-1 overflow-x-auto max-lg:mt-0 max-lg:[scrollbar-width:none] max-lg:[&::-webkit-scrollbar]:hidden lg:max-h-[45vh] lg:flex-col lg:overflow-y-auto lg:overflow-x-visible">
        {comunidades.map((comunidad) => {
          const Icono = ICONOS[comunidad.tipo] ?? Building2;
          return <li key={comunidad.id} className="shrink-0 lg:shrink">
            <button type="button" className={`${item(activa === comunidad.id)} max-lg:w-auto max-lg:border max-lg:border-border/70`} aria-current={activa === comunidad.id ? 'page' : undefined} onClick={() => onAbrir(comunidad.id)}>
              <Chip className={TONOS[comunidad.tipo] ?? TONOS.consorcio}><Icono className="h-4 w-4" aria-hidden="true" /></Chip>
              <span className="min-w-0 flex-1 truncate max-lg:max-w-[9rem]">{comunidad.nombre}</span>
              {!!comunidad.reclamos && <span className="rounded-full bg-orange-500 px-1.5 text-xs font-semibold tabular-nums text-white"
                aria-label={`${comunidad.reclamos} reclamos abiertos`}>{comunidad.reclamos}</span>}
            </button></li>;
        })}
      </ul>
      <button type="button" className={`${item(false)} mt-1 max-lg:mt-0 max-lg:w-auto max-lg:shrink-0 max-lg:px-2`} onClick={onNueva}><Chip className="border border-dashed border-border"><Plus className="h-4 w-4" aria-hidden="true" /></Chip><span className="max-lg:sr-only">Nueva comunidad</span></button>
      </div>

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
