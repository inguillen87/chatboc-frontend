import React from 'react';
import { ArrowRight, BookOpenCheck, Check, MessageCircle, Palette, UsersRound } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

import { fetchTenantProvisioningReadiness, type TenantProvisioningReadiness } from '@/api/v2/tenantProvisioningReadiness';
import { cn } from '@/lib/utils';
import type { PrivateBackendReadLifecycle } from '@/utils/privateBackendRead';

const ruta = (tenantSlug: string, extra: Record<string, string>) => `/perfil?${new URLSearchParams({ tenant_slug: tenantSlug, ...extra })}`;

const pasosDe = ({ checks }: TenantProvisioningReadiness, slug: string) => [
  { id: 'marca', hecho: checks.branding_configuration_complete, icono: Palette, nombre: 'Poné tu logo y tus colores', detalle: 'Es lo primero que ve quien te escribe.', to: ruta(slug, { tab: 'perfil', section: 'identity' }) },
  { id: 'contenido', hecho: checks.service_content_configured, icono: BookOpenCheck, nombre: 'Cargá lo que ofrecés', detalle: 'Productos o servicios, para que el asistente responda.', to: ruta(slug, { tab: 'catalogo' }) },
  { id: 'equipo', hecho: checks.operator_configuration_complete, icono: UsersRound, nombre: 'Sumá a tu equipo', detalle: 'Cada persona recibe los casos de su tema.', to: ruta(slug, { tab: 'empleados' }) },
  { id: 'canales', hecho: checks.channel_verification_complete, icono: MessageCircle, nombre: 'Conectá tus canales', detalle: 'WhatsApp y el chat de tu sitio.', to: ruta(slug, { tab: 'perfil', section: 'channels', setup: 'channels' }) },
];

/**
 * An organization that has not received anything yet does not need figures in zero: it needs to know what to do.
 * Only what the service confirms is ticked; when it cannot tell, nothing is drawn.
 */
export function PrimerosPasos({ tenantSlug, lectura, alcance }: { tenantSlug: string; lectura: (signal: AbortSignal) => PrivateBackendReadLifecycle; alcance: unknown[] }) {
  const { data } = useQuery({
    queryKey: ['backoffice-primeros-pasos', tenantSlug, ...alcance],
    queryFn: ({ signal }) => fetchTenantProvisioningReadiness(tenantSlug, lectura(signal)),
    retry: false, staleTime: 60_000,
  });
  if (!data) return null;
  const pasos = pasosDe(data, tenantSlug), hechos = pasos.filter((p) => p.hecho).length, sigue = pasos.find((p) => !p.hecho)?.id;
  if (!sigue) return null;
  return (
    <section aria-label="Para empezar" className="rounded-2xl border border-border/70 bg-card p-2 shadow-[var(--sombra-plana)]">
      <h3 className="flex items-baseline justify-between gap-2 px-2 pb-1 pt-2 text-base font-semibold text-foreground">Para empezar<span className="text-sm font-normal tabular-nums text-muted-foreground">{hechos} de {pasos.length} listos</span></h3>
      <ol>
        {pasos.map(({ id, hecho, icono: Icono, nombre, detalle, to }) => (
          <li key={id}>
            <Link to={to} className={cn('group flex min-h-14 items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-muted/70', id === sigue && 'bg-primary/5')}>
              <span aria-hidden="true" className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', hecho ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : id === sigue ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground')}>
                {hecho ? <Check className="h-5 w-5" /> : <Icono className="h-5 w-5" />}</span>
              <span className="min-w-0 flex-1"><span className={cn('block text-sm font-semibold', hecho ? 'text-muted-foreground' : 'text-foreground')}>{nombre}{hecho ? <span className="sr-only"> (listo)</span> : null}</span>
                <span className="block text-xs text-muted-foreground">{detalle}</span></span>
              <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-1 motion-reduce:transform-none" />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
