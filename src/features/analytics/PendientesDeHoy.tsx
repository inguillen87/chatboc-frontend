import { ArrowRight, BellRing, CheckCircle2, ChevronRight, ClipboardList, MapPin, MessageCircle, ShoppingCart, Timer, UserPlus, Users, Vote, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';

import { cn } from '@/lib/utils';
import type { OperationsActionItem, OperationsAlert } from './analyticsTypes';

export interface Pendiente {
  id: string;
  motivo: string;
  titulo: string;
  detalle?: string;
  boton: string;
  href?: string;
  urgencia: 'alta' | 'media' | 'baja';
}

const texto = (valor: unknown) => (typeof valor === 'string' && valor.trim() ? valor.trim() : undefined);
const urgencia = (valor: unknown): Pendiente['urgencia'] => {
  const nivel = (texto(valor) ?? '').toLowerCase();
  return ['high', 'critical', 'breached'].includes(nivel) ? 'alta' : ['medium', 'warning'].includes(nivel) ? 'media' : 'baja';
};

const RUTAS = ['/perfil', '/admin/', '/pedidos', '/empleados', '/notificaciones'];

/** Only screens of this platform and of this organization: anything else leaves the task without a button. */
export function hrefDePendiente(valor: unknown, tenantSlug: string): string | undefined {
  const destino = texto(valor);
  if (!destino || destino.startsWith('//') || /[\\\u0000-\u0020]/.test(destino) || !RUTAS.some((ruta) => destino.startsWith(ruta))) return undefined;
  try {
    const url = new URL(destino, 'https://private.invalid');
    if (url.origin !== 'https://private.invalid' || url.searchParams.has('tenant_id')) return undefined;
    for (const clave of ['tenant_slug', 'tenant', 'tenantSlug']) {
      const valores = url.searchParams.getAll(clave);
      if (valores.length > 1 || valores.some((v) => v !== tenantSlug)) return undefined;
    }
    url.searchParams.set('tenant_slug', tenantSlug);
    return `${url.pathname}?${url.searchParams.toString()}${url.hash}`;
  } catch {
    return undefined;
  }
}

const PESO = { alta: 0, media: 1, baja: 2 } as const;

/**
 * One list out of the two the service sends: what is wrong (alerts) and what to do about it (actions). They used
 * to be drawn apart, saying the same thing twice and neither with a way to solve it.
 */
export function juntarPendientes(acciones: OperationsActionItem[], alertas: OperationsAlert[], tenantSlug: string): Pendiente[] {
  const lista: Pendiente[] = [];
  const vistos = new Set<string>();
  const sumar = (motivo: string, item: Omit<Pendiente, 'id' | 'motivo'>) => {
    if (vistos.has(motivo) || motivo === 'all_clear') return;
    vistos.add(motivo);
    lista.push({ id: motivo, motivo, ...item });
  };
  acciones.forEach((accion, indice) => sumar(texto(accion.reason_code) ?? texto(accion.id) ?? `accion-${indice}`, {
    titulo: texto(accion.title) ?? texto(accion.label) ?? 'Revisar',
    detalle: texto(accion.description),
    boton: texto(accion.action_label) ?? 'Abrir',
    href: hrefDePendiente(accion.href ?? accion.frontend_path ?? accion.route, tenantSlug),
    urgencia: urgencia(accion.priority),
  }));
  alertas.forEach((alerta, indice) => {
    const mensaje = texto(alerta.message) ?? texto(alerta.description);
    sumar(texto(alerta.reason_code) ?? texto(alerta.id) ?? `alerta-${indice}`, {
      titulo: texto(alerta.title) ?? mensaje ?? 'Revisar',
      detalle: texto(alerta.title) ? mensaje : undefined,
      boton: texto(alerta.action_label) ?? 'Abrir',
      href: hrefDePendiente(alerta.href, tenantSlug),
      urgencia: urgencia(alerta.severity),
    });
  });
  return lista.map((item, i) => ({ item, i })).sort((a, b) => PESO[a.item.urgencia] - PESO[b.item.urgencia] || a.i - b.i).map(({ item }) => item);
}

const ICONOS: Record<string, LucideIcon> = {
  tickets_overdue: Timer, tickets_unassigned: UserPlus, whatsapp_without_team: Users, employee_coverage_gap: Users,
  live_vote_without_responses: Vote, whatsapp_activity: MessageCircle, high_handoff_rate: MessageCircle,
  assisted_orders_need_review: ShoppingCart, heatmap_hotspot: MapPin,
};
const PUNTO = { alta: 'bg-red-500', media: 'bg-amber-500', baja: 'bg-sky-500' } as const;
const NIVEL = { alta: 'Urgente', media: 'Importante', baja: 'Cuando puedas' } as const;
const VISIBLES = 4;

/** What to solve today: the most urgent one with its button, and the rest one press away. */
export function PendientesDeHoy({ pendientes, onVerTodos, cargando = false }: { pendientes: Pendiente[]; onVerTodos: () => void; cargando?: boolean }) {
  if (!pendientes.length) {
    return (
      <section data-testid="operations-pending" aria-label="Para resolver hoy" className="flex items-center gap-3 rounded-2xl border border-emerald-600/30 bg-emerald-500/10 p-4">
        <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
        <p className="text-sm font-semibold text-foreground">{cargando ? 'Mirando qué hay para resolver…' : 'Todo al día. No hay nada urgente para resolver.'}</p>
      </section>
    );
  }
  const [primero, ...resto] = pendientes;
  const Icono = ICONOS[primero.motivo] ?? BellRing;
  const sobran = resto.length - VISIBLES;
  return (
    <section data-testid="operations-pending" aria-labelledby="operations-pending-title"
      className="overflow-hidden rounded-2xl border border-primary/20 bg-card shadow-sm lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-3 bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-4 text-white sm:p-5">
        <h3 id="operations-pending-title" className="text-sm font-semibold text-slate-200">Para resolver hoy</h3>
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/15" aria-hidden="true"><Icono className="h-5 w-5" /></span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-lg font-semibold leading-snug">{primero.titulo}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2 py-0.5 text-xs font-semibold"><span className={cn('h-2 w-2 rounded-full', PUNTO[primero.urgencia])} aria-hidden="true" />{NIVEL[primero.urgencia]}</span></p>
            {primero.detalle ? <p className="mt-1 text-sm leading-6 text-slate-200">{primero.detalle}</p> : null}
          </div>
        </div>
        {primero.href ? (
          <Link to={primero.href} className="group mt-auto inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-slate-200 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-white sm:w-fit">
            {primero.boton}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transform-none" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      {resto.length ? (
        <div className="flex flex-col p-2">
          <ul className="grid">
            {resto.slice(0, VISIBLES).map((item) => {
              const Chico = ICONOS[item.motivo] ?? ClipboardList;
              const cuerpo = (
                <>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground" aria-hidden="true"><Chico className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-semibold text-foreground"><span className={cn('h-2 w-2 shrink-0 rounded-full', PUNTO[item.urgencia])} aria-hidden="true" /><span className="min-w-0">{item.titulo}</span><span className="sr-only">. {NIVEL[item.urgencia]}.</span></span>
                    {item.detalle ? <span className="mt-0.5 block text-sm text-muted-foreground">{item.detalle}</span> : null}
                  </span>
                </>
              );
              return (
                <li key={item.id}>
                  {item.href ? (
                    <Link to={item.href} className="group flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-muted/70">
                      {cuerpo}<span className="sr-only">{item.boton}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 motion-reduce:transform-none" aria-hidden="true" />
                    </Link>
                  ) : <div className="flex min-h-14 items-center gap-3 px-2 py-2">{cuerpo}</div>}
                </li>
              );
            })}
          </ul>
          {sobran > 0 ? <button type="button" onClick={onVerTodos} className="mt-auto inline-flex min-h-11 items-center justify-center gap-1 rounded-xl text-sm font-semibold text-primary hover:bg-muted/70">Ver los {pendientes.length}</button> : null}
        </div>
      ) : null}
    </section>
  );
}
