import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Clock3,
  Lock,
  RefreshCw,
} from 'lucide-react';

import type {
  TenantImplementationJourneyContract,
  TenantImplementationJourneyStage,
} from '@/api/v2/channelActivation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const statusPresentation = {
  ready: {
    label: 'Lista',
    icon: CheckCircle2,
    className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200',
  },
  action_required: {
    label: 'Requiere acción',
    icon: AlertTriangle,
    className: 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-200',
  },
  pending: {
    label: 'En preparación',
    icon: Clock3,
    className: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-200',
  },
  blocked: {
    label: 'Espera algo anterior',
    icon: Lock,
    className: 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-200',
  },
  not_published: {
    label: 'No publicada',
    icon: CircleDashed,
    className: 'border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-200',
  },
} as const;

const normalizeTenantSlug = (value: string) => value.trim().toLowerCase();

const isSafeInternalPath = (value: string) => {
  if (!value.startsWith('/') || value.startsWith('//')) return false;
  if (value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return false;
  return true;
};

const tenantScopeAliases = ['tenant', 'tenant_slug', 'endpoint'] as const;

export const buildTenantJourneyHref = (
  href: string,
  tenantSlug: string,
  returnTo?: string,
) => {
  const cleanHref = href.trim();
  const normalizedTenant = normalizeTenantSlug(tenantSlug);
  if (!normalizedTenant || !isSafeInternalPath(cleanHref)) return null;

  const safeReturnTo = returnTo?.trim() || `/implementacion?tenant_slug=${encodeURIComponent(normalizedTenant)}`;
  if (!isSafeInternalPath(safeReturnTo)) return null;

  try {
    const base = new URL('https://chatboc.local');
    const target = new URL(cleanHref, base);
    const returnTarget = new URL(safeReturnTo, base);
    if (target.origin !== base.origin || returnTarget.origin !== base.origin) return null;

    const publishedScopes = tenantScopeAliases.flatMap((key) => target.searchParams.getAll(key));
    if (publishedScopes.some((scope) => normalizeTenantSlug(scope) !== normalizedTenant)) {
      return null;
    }

    const tenantPathMatch = target.pathname.match(/^\/t\/([^/]+)(?:\/|$)/i);
    if (tenantPathMatch && decodeURIComponent(tenantPathMatch[1]).toLowerCase() !== normalizedTenant) {
      return null;
    }

    tenantScopeAliases.forEach((key) => target.searchParams.delete(key));
    target.searchParams.set('tenant_slug', normalizedTenant);
    target.searchParams.set(
      'return_to',
      `${returnTarget.pathname}${returnTarget.search}${returnTarget.hash}`,
    );
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return null;
  }
};

/** How much is done, read at a glance. */
const ProgressRing = ({ value, done }: { value: number; done: boolean }) => {
  const safe = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <span role="progressbar" aria-label="Avance de la puesta en marcha" aria-valuemin={0} aria-valuemax={100} aria-valuenow={safe} className="relative inline-flex h-16 w-16 shrink-0 items-center justify-center">
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="none" strokeWidth="6" className="stroke-muted" />
        <circle cx="32" cy="32" r="27" fill="none" strokeWidth="6" strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.max(safe, 0.01)} 100`}
          className={cn('transition-[stroke-dasharray] duration-500 motion-reduce:transition-none', done ? 'stroke-emerald-600 dark:stroke-emerald-400' : 'stroke-primary')} />
      </svg>
      <span className="text-sm font-bold tabular-nums text-foreground">{safe}%</span>
    </span>
  );
};

interface TenantLaunchJourneyProps {
  tenantSlug: string;
  journey?: TenantImplementationJourneyContract | null;
  loading?: boolean;
  error?: string | null;
  onRefresh?: () => void;
  returnTo?: string;
  technicalDetails?: React.ReactNode;
}

const JourneyTechnicalDetails: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  if (!children) return null;
  return (
    <details
      data-testid="implementation-technical-details"
      className="group border-t border-border/70 bg-muted/[0.18]"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-6">
        Detalle técnico de canales
        <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-border/60 p-4 sm:p-5">{children}</div>
    </details>
  );
};

const StageDetail: React.FC<{
  stage: TenantImplementationJourneyStage;
  isCurrent: boolean;
  actionHref: string | null;
  actionLabel?: string;
  panelId: string;
}> = ({ stage, isCurrent, actionHref, actionLabel, panelId }) => (
  <div
    id={panelId}
    role="region"
    aria-label={`Detalle de ${stage.label}`}
    className="rounded-xl bg-muted/40 p-3 sm:p-4 lg:order-last lg:col-span-5"
  >
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="min-w-0 flex-1 basis-64 text-sm leading-6 text-foreground">{stage.description}</p>
    {isCurrent && actionHref ? (
        <Button asChild className="min-h-11 w-full shrink-0 sm:w-auto">
          <a href={actionHref}>
            {actionLabel || 'Continuar implementación'}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </Button>
      ) : null}
    </div>

    <details className="group mt-2">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 min-h-9 w-fit rounded-md text-xs font-medium text-muted-foreground hover:text-foreground">
        Detalle para soporte
        <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-3 pt-1 text-xs text-muted-foreground">
        <div>
          <p className="font-semibold text-foreground">Fuentes del contrato</p>
          <p className="mt-1 font-mono [overflow-wrap:anywhere]">{stage.source_ids.join(' · ')}</p>
        </div>
        <div>
          <p className="font-semibold text-foreground">Evidencia publicada</p>
          <p className="mt-1 [overflow-wrap:anywhere]">{stage.evidence.length ? stage.evidence.join(' · ') : 'Sin evidencia adicional publicada.'}</p>
        </div>
        {stage.reason_codes.length ? (
          <div>
            <p className="font-semibold text-foreground">Códigos de estado</p>
            <p className="mt-1 font-mono [overflow-wrap:anywhere]">{stage.reason_codes.join(' · ')}</p>
          </div>
        ) : null}
      </div>
    </details>

    {isCurrent && stage.primary_action && !actionHref ? (
      <p className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-100">
        La próxima acción no se publicó con un enlace interno seguro. Actualizá el estado antes de continuar.
      </p>
    ) : null}
  </div>
);

const TenantLaunchJourney: React.FC<TenantLaunchJourneyProps> = ({
  tenantSlug,
  journey,
  loading = false,
  error,
  onRefresh,
  returnTo,
  technicalDetails,
}) => {
  const currentStageId = journey?.summary.current_stage_id || null;
  const [expandedStageId, setExpandedStageId] = React.useState<string | null>(currentStageId);

  React.useEffect(() => {
    setExpandedStageId(currentStageId);
  }, [currentStageId, tenantSlug]);

  if (!journey) {
    const unavailable = Boolean(error && !loading);
    return (
      <section
        data-testid="tenant-launch-journey"
        data-state={loading ? 'loading' : unavailable ? 'unavailable' : 'not-published'}
        className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm"
      >
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex min-w-0 items-start gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-500/10 text-slate-600 dark:text-slate-300">
              {loading
                ? <RefreshCw className="h-5 w-5 animate-spin" />
                : unavailable
                  ? <AlertTriangle className="h-5 w-5" />
                  : <CircleDashed className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <Badge variant="outline" className="bg-background/70">Ruta de salida</Badge>
              <h2 className="mt-2 text-xl font-bold tracking-tight text-foreground">
                {loading
                  ? 'Sincronizando implementación'
                  : unavailable
                    ? 'Estado de la ruta no disponible'
                    : 'Ruta de salida no publicada'}
              </h2>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
                {loading
                  ? 'Estamos consultando el estado autorizado de esta organización.'
                  : unavailable
                    ? 'No pudimos comprobar si la ruta está publicada. No mostramos avances hasta poder comprobarlo.'
                    : 'La plataforma todavía no publicó una secuencia validada para esta organización. No mostramos avances supuestos a partir de un canal suelto.'}
              </p>
              {error ? <p role="alert" className="mt-2 text-sm text-amber-700 dark:text-amber-200">{error}</p> : null}
            </div>
          </div>
          {onRefresh ? (
            <Button type="button" variant="outline" onClick={onRefresh} disabled={loading}>
              <RefreshCw className={cn('mr-2 h-4 w-4', loading && 'animate-spin')} />
              Actualizar
            </Button>
          ) : null}
        </div>
        <JourneyTechnicalDetails>{technicalDetails}</JourneyTechnicalDetails>
      </section>
    );
  }

  const currentStage = currentStageId
    ? journey.stages.find((stage) => stage.id === currentStageId) || null
    : null;
  const nextAction = journey.summary.next_action;
  const safeActionHref = nextAction && currentStage
    ? buildTenantJourneyHref(nextAction.href, tenantSlug, returnTo)
    : null;

  return (
    <section
      data-testid="tenant-launch-journey"
      data-state={currentStage ? 'in-progress' : 'ready'}
      className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
        <ProgressRing value={journey.summary.progress} done={!currentStage} />
        <div className="min-w-0 flex-1 basis-36">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            {currentStage ? <>Lo que sigue: {currentStage.label.toLowerCase()}</> : 'Todo listo para atender'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {journey.summary.ready} de {journey.summary.total} etapas listas
            {journey.summary.blocked ? <> · {journey.summary.blocked === 1 ? '1 espera' : `${journey.summary.blocked} esperan`} algo anterior</> : null}
          </p>
          {error ? <p role="alert" className="mt-1 text-sm text-amber-800 dark:text-amber-200">{error}</p> : null}
        </div>
        {onRefresh ? (
          <Button type="button" variant="ghost" size="icon" className="h-11 w-11" onClick={onRefresh} disabled={loading} aria-label="Actualizar estado" title="Actualizar estado">
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      <ol className="grid gap-2 px-4 pb-4 sm:px-5 sm:pb-5 lg:grid-cols-5" aria-label="Etapas de implementación">
        {journey.stages.map((stage, index) => {
          const presentation = statusPresentation[stage.status];
          const StatusIcon = presentation.icon;
          const expanded = expandedStageId === stage.id;
          const isCurrent = currentStageId === stage.id;
          const panelId = `implementation-stage-${index + 1}`;

          return (
            <li
              key={stage.id}
              data-stage-id={stage.id}
              data-stage-status={stage.status}
              // On a wide screen the steps are a row and the open one shows its detail below all of them.
              className="lg:contents"
            >
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={panelId}
                className={cn(
                  'group flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-[background-color,border-color,transform] active:scale-[0.99] motion-reduce:transform-none lg:flex-col lg:items-start lg:gap-2',
                  expanded ? 'border-primary bg-primary/5' : 'border-border/70 bg-background/70 hover:border-primary/40 hover:bg-muted/40',
                )}
                onClick={() => setExpandedStageId((current) => current === stage.id ? null : stage.id)}
              >
                <span className={cn(
                  'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-bold tabular-nums',
                  stage.ready
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200'
                    : isCurrent
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-muted/50 text-muted-foreground',
                )}>
                  {stage.ready ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-snug text-foreground">{stage.label}</span>
                  <span className={cn('mt-0.5 inline-flex items-center gap-1 text-xs', isCurrent ? 'font-semibold text-primary' : 'text-muted-foreground')}>
                    <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {isCurrent ? 'Próximo paso' : presentation.label}
                  </span>
                </span>
                <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none lg:hidden', expanded && 'rotate-180')} aria-hidden="true" />
              </button>
              {expanded ? (
                <StageDetail
                  stage={stage}
                  isCurrent={isCurrent}
                  actionHref={isCurrent ? safeActionHref : null}
                  actionLabel={isCurrent ? nextAction?.label : undefined}
                  panelId={panelId}
                />
              ) : null}
            </li>
          );
        })}
      </ol>

      <JourneyTechnicalDetails>{technicalDetails}</JourneyTechnicalDetails>
    </section>
  );
};

export default TenantLaunchJourney;
