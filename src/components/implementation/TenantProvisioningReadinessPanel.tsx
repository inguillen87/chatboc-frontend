import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Palette,
  RadioTower,
  RefreshCw,
  ShieldCheck,
  UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';

import {
  fetchTenantProvisioningReadiness,
  type TenantProvisioningNextAction,
  type TenantProvisioningReadiness,
} from '@/api/v2/tenantProvisioningReadiness';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { captureChatbocSessionRevision, isChatbocSessionRevisionCurrent } from '@/utils/chatbocSessionRevision';

type ReadinessBlock = {
  id: 'brand' | 'team' | 'content' | 'channels' | 'certification';
  label: string;
  description: string;
  ready: boolean;
  pendingLabel: string;
  readyLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  evidence: string[];
  action?: {
    href: string;
    label: string;
  };
};

const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

const humanizeChannel = (channel: string) => {
  const labels: Record<string, string> = {
    widget: 'Widget web',
    whatsapp: 'WhatsApp',
    live_chat: 'Atención humana',
  };
  return labels[channel] || channel.replaceAll('_', ' ');
};

const formatList = (values: string[], empty: string) =>
  values.length ? values.map(humanizeChannel).join(' · ') : empty;

const buildProfileHref = (
  tenantSlug: string,
  tab: 'perfil' | 'empleados' | 'catalogo',
  section?: 'identity' | 'channels',
) => {
  const params = new URLSearchParams({
    tenant_slug: tenantSlug,
    tab,
  });
  if (section) params.set('section', section);
  if (section === 'channels') params.set('setup', 'channels');
  return `/perfil?${params.toString()}`;
};

const buildImplementationHref = (tenantSlug: string, hash: string) =>
  `/implementacion?tenant_slug=${encodeURIComponent(tenantSlug)}#${hash}`;

const nextActionPresentation = (
  nextAction: TenantProvisioningNextAction,
  tenantSlug: string,
): { label: string; href: string } | null => {
  const actions: Partial<Record<TenantProvisioningNextAction, { label: string; href: string }>> = {
    repair_base_configuration: {
      label: 'Revisar configuración base',
      href: buildImplementationHref(tenantSlug, 'configuracion-base'),
    },
    configure_branding: {
      label: 'Completar marca',
      href: buildProfileHref(tenantSlug, 'perfil', 'identity'),
    },
    configure_operator_team: {
      label: 'Configurar equipo',
      href: buildProfileHref(tenantSlug, 'empleados'),
    },
    publish_service_content: {
      label: 'Preparar contenido',
      href: buildProfileHref(tenantSlug, 'catalogo'),
    },
    verify_tenant_channel: {
      label: 'Verificar canales',
      href: buildProfileHref(tenantSlug, 'perfil', 'channels'),
    },
    review_activation: {
      label: 'Revisar controles de salida',
      href: buildImplementationHref(tenantSlug, 'controles-salida'),
    },
  };
  return actions[nextAction] || null;
};

const readinessBlocks = (
  snapshot: TenantProvisioningReadiness,
  tenantSlug: string,
): ReadinessBlock[] => {
  const { checks, evidence } = snapshot;
  const productionReady = snapshot.production_ready;
  return [
    {
      id: 'brand',
      label: 'Marca',
      description: 'Identidad institucional aplicada al espacio de atención.',
      ready: checks.branding_configuration_complete,
      readyLabel: 'Lista',
      pendingLabel: 'Pendiente',
      icon: Palette,
      evidence: [
        `Logo institucional: ${evidence.branding.logo_configured ? 'configurado' : 'pendiente'}`,
        `Paleta visual: ${evidence.branding.palette_configured ? 'configurada' : 'pendiente'}`,
      ],
      action: {
        label: 'Abrir identidad visual',
        href: buildProfileHref(tenantSlug, 'perfil', 'identity'),
      },
    },
    {
      id: 'team',
      label: 'Equipo',
      description: 'Responsables y categorías preparados para derivar casos.',
      ready: checks.operator_configuration_complete,
      readyLabel: 'Listo',
      pendingLabel: 'Pendiente',
      icon: UsersRound,
      evidence: [
        `${evidence.operator_team.members} integrantes registrados`,
        `${evidence.operator_team.routed_members} integrantes con categorías asignadas`,
        `${evidence.operator_team.ticket_categories} categorías operativas`,
      ],
      action: {
        label: 'Abrir equipo y permisos',
        href: buildProfileHref(tenantSlug, 'empleados'),
      },
    },
    {
      id: 'content',
      label: 'Contenido',
      description: 'Servicios y respuestas publicados para orientar la atención.',
      ready: checks.service_content_configured,
      readyLabel: 'Listo',
      pendingLabel: 'Pendiente',
      icon: BookOpenCheck,
      evidence: [
        `${evidence.service_content.catalog_items} elementos de catálogo`,
        `${evidence.service_content.menu_items} opciones de atención`,
      ],
      action: {
        label: 'Abrir servicios y catálogo',
        href: buildProfileHref(tenantSlug, 'catalogo'),
      },
    },
    {
      id: 'channels',
      label: 'Canales',
      description: 'Los canales que elegiste, comprobados uno por uno.',
      ready: checks.channel_verification_complete,
      readyLabel: 'Verificados',
      pendingLabel: 'Por verificar',
      icon: RadioTower,
      evidence: [
        `Seleccionados: ${formatList(evidence.channels.selected, 'ninguno')}`,
        `Verificados: ${formatList(evidence.channels.verified, 'ninguno')}`,
        `Pendientes: ${formatList(evidence.channels.missing, 'ninguno')}`,
      ],
      action: {
        label: 'Abrir configuración de canales',
        href: buildProfileHref(tenantSlug, 'perfil', 'channels'),
      },
    },
    {
      id: 'certification',
      label: 'Habilitación',
      description: productionReady
        ? 'La organización ya está habilitada para atender.'
        : 'Tener todo cargado no alcanza: falta la habilitación para atender.',
      ready: productionReady,
      readyLabel: 'Habilitada',
      pendingLabel: snapshot.ready ? 'Pendiente de salida' : 'Aún no disponible',
      icon: ShieldCheck,
      evidence: [
        `Configuración operativa: ${snapshot.ready ? 'lista' : 'incompleta'}`,
        `Revisión para salir a atender: ${snapshot.safety.production_cutover_assessed ? 'hecha' : 'pendiente'}`,
        `Habilitación: ${productionReady ? 'otorgada' : 'pendiente'}`,
      ],
      action: {
        label: 'Ver controles de salida',
        href: buildImplementationHref(tenantSlug, 'controles-salida'),
      },
    },
  ];
};

const ReadinessStatus = ({ ready, readyLabel, pendingLabel }: Pick<ReadinessBlock, 'ready' | 'readyLabel' | 'pendingLabel'>) => (
  <span
    className={cn(
      'inline-flex items-center gap-1 text-xs',
      ready ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground',
    )}
  >
    {ready
      ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      : <CircleDashed className="h-3.5 w-3.5" aria-hidden="true" />}
    {ready ? readyLabel : pendingLabel}
  </span>
);

const ReadinessBlockCard = ({ block }: { block: ReadinessBlock }) => {
  const Icon = block.icon;
  return (
    <details
      className="group min-w-0 overflow-hidden rounded-xl border border-border/70 bg-background/75 shadow-sm open:border-blue-500/25"
      data-readiness-block={block.id}
      data-state={block.ready ? 'ready' : 'pending'}
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2.5 px-3 py-2 transition-colors hover:bg-muted/40">
        <span className={cn('inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', block.ready ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-200' : 'bg-muted text-muted-foreground')}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold leading-snug text-foreground">{block.label}</span>
          <ReadinessStatus ready={block.ready} readyLabel={block.readyLabel} pendingLabel={block.pendingLabel} />
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
      </summary>
      <div className="border-t border-border/60 bg-muted/[0.16] px-3 py-3">
        <p className="mb-2 text-xs leading-5 text-foreground">{block.description}</p>
        <ul className="space-y-2 text-xs leading-5 text-muted-foreground">
          {block.evidence.map((item) => (
            <li key={item} className="flex gap-2">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-blue-500" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
        {block.action ? (
          <Button asChild variant="link" size="sm" className="mt-2 h-auto px-0 text-xs">
            <Link to={block.action.href}>
              {block.action.label}
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </div>
    </details>
  );
};

export interface TenantProvisioningReadinessPanelProps {
  tenantSlug: string;
}

const TenantProvisioningReadinessPanel = ({ tenantSlug }: TenantProvisioningReadinessPanelProps) => {
  const normalizedTenantSlug = React.useMemo(() => tenantSlug.trim().toLowerCase(), [tenantSlug]);
  const [snapshot, setSnapshot] = React.useState<TenantProvisioningReadiness | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [refreshRevision, setRefreshRevision] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    const sessionRevision = captureChatbocSessionRevision();
    const isCurrent = () => active && isChatbocSessionRevisionCurrent(sessionRevision);
    setLoading(true);
    setError(null);
    setSnapshot((current) => (
      current?.tenant.slug.toLowerCase() === normalizedTenantSlug ? current : null
    ));

    void fetchTenantProvisioningReadiness(normalizedTenantSlug, { isCurrent })
      .then((response) => {
        if (!isCurrent()) return;
        setSnapshot(response);
      })
      .catch(() => {
        if (!isCurrent()) return;
        setSnapshot(null);
        setError('No pudimos validar el estado de implementación. No mostramos nada como listo hasta poder comprobarlo.');
      })
      .finally(() => {
        if (isCurrent()) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [normalizedTenantSlug, refreshRevision]);

  if (!snapshot) {
    return (
      <section
        aria-labelledby="tenant-readiness-title"
        aria-busy={loading}
        data-testid="tenant-provisioning-readiness"
        data-state={loading ? 'loading' : 'unavailable'}
        className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm"
      >
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex min-w-0 items-start gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-700 dark:text-blue-200">
              {loading
                ? <RefreshCw className="h-5 w-5 animate-spin" aria-hidden="true" />
                : <AlertTriangle className="h-5 w-5" aria-hidden="true" />}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-blue-700 dark:text-blue-200">
                Puesta en marcha
              </p>
              <h2 id="tenant-readiness-title" className="mt-1 text-xl font-bold tracking-tight text-foreground">
                {loading ? 'Validando la configuración' : 'Estado no disponible'}
              </h2>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground" role={error ? 'alert' : undefined}>
                {error || 'Consultando marca, equipo, contenido, canales y habilitación de esta organización.'}
              </p>
            </div>
          </div>
          {!loading ? (
            <Button type="button" variant="outline" onClick={() => setRefreshRevision((value) => value + 1)}>
              <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
              Reintentar
            </Button>
          ) : null}
        </div>
      </section>
    );
  }

  const blocks = readinessBlocks(snapshot, normalizedTenantSlug);
  const configurationChecks = [
    snapshot.checks.base_configuration_valid,
    snapshot.checks.branding_configuration_complete,
    snapshot.checks.operator_configuration_complete,
    snapshot.checks.service_content_configured,
    snapshot.checks.channel_verification_complete,
  ];
  const readyChecks = configurationChecks.filter(Boolean).length;
  const primaryAction = nextActionPresentation(snapshot.next_action, normalizedTenantSlug);
  const generatedAt = dateFormatter.format(new Date(snapshot.generated_at));

  return (
    <section
      aria-labelledby="tenant-readiness-title"
      aria-busy={loading}
      data-testid="tenant-provisioning-readiness"
      data-state={snapshot.production_ready ? 'production-ready' : snapshot.ready ? 'configuration-ready' : 'configuration-required'}
      className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-4 sm:px-5">
        <div className="min-w-0 flex-1 basis-64">
          <h2 id="tenant-readiness-title" className="text-base font-semibold tracking-tight text-foreground">Qué está cargado y qué falta</h2>
          <p className="text-sm text-muted-foreground" aria-label="Estado general de implementación">
            <span className="tabular-nums">{readyChecks} de {configurationChecks.length} controles</span>
            {' · '}<span>{snapshot.ready ? 'Configuración lista' : 'Falta configurar'}</span>
            {' · '}<span>{snapshot.production_ready ? 'Salida habilitada' : 'Salida todavía sin habilitar'}</span>
          </p>
        </div>
        {primaryAction ? (
          <Button asChild variant="outline" size="sm" className="min-h-11">
            <Link to={primaryAction.href}>
              {primaryAction.label}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
        <Button type="button" variant="ghost" size="icon" className="h-11 w-11" onClick={() => setRefreshRevision((value) => value + 1)} disabled={loading} aria-label="Actualizar controles" title="Actualizar controles">
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
        </Button>
      </div>

      <div className="p-4 sm:p-5 sm:pt-3">
        <div className="grid items-start gap-2 sm:grid-cols-2 lg:grid-cols-5" role="group" aria-label="Frentes de implementación">
          {blocks.map((block) => <ReadinessBlockCard key={block.id} block={block} />)}
        </div>

        <details className="group mt-2">
          <summary className="flex min-h-9 w-fit cursor-pointer list-none items-center gap-1.5 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
            De dónde sale esta información
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="grid gap-3 pt-1 text-xs leading-5 text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="font-semibold text-foreground">Actualizado</p>
              <p className="mt-1">{generatedAt}</p>
            </div>
            <div>
              <p className="font-semibold text-foreground">Versión</p>
              <p className="mt-1 break-all font-mono">{snapshot.contract_version}</p>
            </div>
            <div>
              <p className="font-semibold text-foreground">Configuraciones registradas</p>
              <p className="mt-1">{snapshot.configured_keys.length}</p>
            </div>
            <div>
              <p className="font-semibold text-foreground">Seguridad de la consulta</p>
              <p className="mt-1">Consultar este panel no activa proveedores ni modifica datos.</p>
            </div>
          </div>
        </details>
      </div>
    </section>
  );
};

export default TenantProvisioningReadinessPanel;
