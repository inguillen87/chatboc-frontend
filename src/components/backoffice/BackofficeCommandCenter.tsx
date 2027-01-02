import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  HelpCircle,
  Download,
  Loader2,
  MailOpen,
  PartyPopper,
  RefreshCw,
  ShieldCheck,
  Ticket,
  UserX,
  Users,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Momento } from '@/features/orders/momentoDelPedido';
import { cn } from '@/lib/utils';
import {
  backofficeService,
  type BackofficeExportFormat,
  type BackofficeExportResource,
  type BackofficeScope,
} from '@/services/backofficeService';
import { getErrorMessage } from '@/utils/api';
import { useUser } from '@/hooks/useUser';
import { captureChatbocSessionRevision, isChatbocSessionRevisionCurrent } from '@/utils/chatbocSessionRevision';
import { downloadPrivateBackofficeExport } from '@/services/backofficeExportDownload';
import { filtrosDeVista, type FiltrosBandeja } from '@/utils/vistaBandeja';
import EstadosCasos, { leerEstados } from './EstadosCasos';
import { PrimerosPasos } from './PrimerosPasos';

type Props = {
  tenantSlug?: string | null;
  tenantId?: number | null;
  tenantRevision?: string | number | null;
  scope?: BackofficeScope | null;
  className?: string;
  titulo?: string;
  /** Where each figure leads. What this person may not open is left out, and its figure is only read. */
  abrir?: AbrirInicio;
  /** The rest of the home, beside what has to be done. Shown even when the figures are not available. */
  accesos?: React.ReactNode;
};

export interface AbrirInicio { casos?: (filtros?: FiltrosBandeja) => void; pedidos?: (momento?: Momento) => void; contactos?: () => void; equipo?: () => void }

type MetricCard = {
  id: string;
  label: string;
  detailLabel?: string;
  value?: number | string | null;
  description?: string;
  tone?: 'default' | 'warning' | 'success';
  ir?: { nombre: string; abrir?: () => void };
  icon: React.ComponentType<{ className?: string }>;
};

type ExecutiveActionState = {
  scopeKey: string;
  aiSummary: Awaited<ReturnType<typeof backofficeService.requestExecutiveSummary>> | null;
  aiError: string | null;
  isLoadingAi: boolean;
  exporting: string | null;
};
const emptyExecutiveState = (scopeKey: string): ExecutiveActionState => ({
  scopeKey, aiSummary: null, aiError: null, isLoadingAi: false, exporting: null,
});

const formatValue = (value: unknown) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value.toLocaleString('es-AR');
  if (typeof value === 'string' && value.trim()) return value.trim();
  return '—';
};

const readText = (...values: unknown[]) => {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return null;
};

const toRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const readCount = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;

const readSlaCounts = (summary: Awaited<ReturnType<typeof backofficeService.getInboxSummary>>['summary']) => {
  const risk = readCount(summary?.sla_risk);
  const breached = readCount(summary?.sla_breached);
  const atRisk = readCount(summary?.sla_at_risk);
  const known = readCount(summary?.sla_known);
  const unknown = readCount(summary?.sla_unknown);
  const eligible = readCount(summary?.sla_eligible);
  if (risk === null || breached === null || atRisk === null || known === null || unknown === null || eligible === null
    || risk !== breached + atRisk || known < risk || eligible !== known + unknown) return null;
  return { risk, breached, atRisk, unknown };
};

const normalizeRecommendation = (value: unknown, index: number) => {
  const record = toRecord(value);
  if (!record) {
    const text = readText(value);
    return text ? { id: `text-${index}`, label: text, description: null, query: null } : null;
  }

  const label = readText(record.label, record.title, record.name, record.action, record.id);
  const description = readText(record.description, record.detail, record.reason, record.summary);
  if (!label && !description) return null;
  return {
    id: readText(record.id, record.key, label, index) ?? `recommendation-${index}`,
    label: label ?? description ?? 'Recomendación',
    description,
    query: toRecord(record.query),
  };
};

const SIN_DESTINOS: AbrirInicio = {};

const toneClass: Record<NonNullable<MetricCard['tone']>, string> = {
  default: 'border-border/70 bg-card',
  warning: 'border-amber-500/30 bg-amber-500/10',
  success: 'border-emerald-500/30 bg-emerald-500/10',
};

export default function BackofficeCommandCenter({ tenantSlug, tenantId, tenantRevision, scope, className, titulo = 'Prioridades y equipo', abrir = SIN_DESTINOS, accesos }: Props) {
  const { user, organizationProfileVerified } = useUser();
  const sessionRevision = captureChatbocSessionRevision();
  const actorId = user?.id == null ? null : String(user.id);
  const authorityKey = JSON.stringify([
    actorId, user?.rol ?? user?.role,
    user?.capabilities?.slice().sort(), user?.permissions?.slice().sort(), user?.scopes?.slice().sort(),
    user?.categoria_id, user?.categoria_ids, user?.categorias,
  ]);
  const enabled = Boolean(tenantSlug && actorId && organizationProfileVerified);
  const canExport = enabled && typeof tenantId === 'number' && Number.isSafeInteger(tenantId) && tenantId > 0;
  const readScopeKey = JSON.stringify([tenantSlug, tenantId, tenantRevision, scope, authorityKey, sessionRevision, organizationProfileVerified]);
  const readAuthorityRef = useRef({ key: readScopeKey, epoch: 0 });
  if (readAuthorityRef.current.key !== readScopeKey) {
    readAuthorityRef.current = { key: readScopeKey, epoch: readAuthorityRef.current.epoch + 1 };
  }
  const readEpoch = readAuthorityRef.current.epoch;
  const activeReadScopeRef = useRef<string | null>(null);
  activeReadScopeRef.current = enabled ? readScopeKey : null;
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
  const readLifecycle = (signal: AbortSignal) => ({
    isCurrent: () => !signal.aborted && mountedRef.current
      && activeReadScopeRef.current === readScopeKey && readAuthorityRef.current.epoch === readEpoch
      && isChatbocSessionRevisionCurrent(sessionRevision),
  });
  const readCacheScope = [tenantSlug, tenantId, tenantRevision, scope, authorityKey, sessionRevision, organizationProfileVerified];
  const executiveGenerationRef = useRef(0);
  const exportInFlightRef = useRef<{ isCurrent: () => boolean } | null>(null);
  const [executiveState, setExecutiveState] = useState(() => emptyExecutiveState(readScopeKey));
  const { aiSummary, aiError, isLoadingAi, exporting } = executiveState.scopeKey === readScopeKey && enabled
    ? executiveState : emptyExecutiveState(readScopeKey);
  useEffect(() => {
    executiveGenerationRef.current += 1;
    setExecutiveState(emptyExecutiveState(readScopeKey));
    return () => { executiveGenerationRef.current += 1; };
  }, [readScopeKey, enabled]);
  const actionLifecycle = () => {
    const actionScope = readScopeKey;
    const actionRevision = sessionRevision;
    const actionGeneration = executiveGenerationRef.current;
    return {
      isCurrent: () => mountedRef.current && activeReadScopeRef.current === actionScope
        && readAuthorityRef.current.epoch === readEpoch
        && isChatbocSessionRevisionCurrent(actionRevision) && executiveGenerationRef.current === actionGeneration,
      update: (patch: Partial<Omit<ExecutiveActionState, 'scopeKey'>>) => {
        setExecutiveState(current => current.scopeKey === actionScope ? { ...current, ...patch } : current);
      },
    };
  };

  const inboxQuery = useQuery({
    queryKey: ['backoffice-inbox-summary', ...readCacheScope],
    queryFn: ({ signal }) => backofficeService.getInboxSummary({ tenantSlug, scope }, readLifecycle(signal)),
    enabled,
    retry: 0,
    staleTime: 30_000,
  });

  const ordersQuery = useQuery({
    queryKey: ['backoffice-orders-summary', ...readCacheScope],
    queryFn: ({ signal }) => backofficeService.getOrdersSummary(tenantSlug, readLifecycle(signal)),
    enabled,
    retry: 0,
    staleTime: 30_000,
  });

  const contactsQuery = useQuery({
    queryKey: ['backoffice-contacts-summary', ...readCacheScope],
    queryFn: ({ signal }) => backofficeService.getContactsSummary(tenantSlug, readLifecycle(signal)),
    enabled,
    retry: 0,
    staleTime: 30_000,
  });

  const teamQuery = useQuery({
    queryKey: ['backoffice-team-summary', ...readCacheScope],
    queryFn: ({ signal }) => backofficeService.getTeamCoverageSummary(tenantSlug, readLifecycle(signal)),
    enabled,
    retry: 0,
    staleTime: 30_000,
  });

  // An order waits too: without these, the home said «nothing is waiting» with purchases to confirm.
  const resumenPedidos = ordersQuery.data?.summary;
  const pedidosPendientes = ([
    { momento: 'nuevos', cuantos: readCount(resumenPedidos?.to_confirm) ?? 0, nombre: 'Pedidos por confirmar', detalle: 'El comprador espera tu respuesta.' },
    { momento: 'despachar', cuantos: readCount(resumenPedidos?.to_prepare) ?? 0, nombre: 'Pedidos para preparar', detalle: 'Confirmados o pagados, todavía sin enviar.' },
  ] satisfies Array<{ momento: Momento; cuantos: number; nombre: string; detalle: string }>).filter((pedido) => pedido.cuantos > 0);

  const metrics = useMemo<MetricCard[]>(() => {
    const inbox = inboxQuery.data?.summary;
    const orders = ordersQuery.data;
    const contacts = contactsQuery.data;
    const team = teamQuery.data;
    const sla = readSlaCounts(inbox);
    const unassignedCases = readCount(inbox?.unassigned);

    return [
      { id: 'open', label: 'Casos abiertos', value: inbox?.open, icon: Ticket, tone: inbox?.open ? 'warning' : 'default', ir: { nombre: 'Ver los casos', abrir: abrir.casos && (() => abrir.casos?.()) } },
      {
        id: 'sla',
        label: 'Fuera de plazo o por vencer',
        detailLabel: 'Plazo vencido o por vencer',
        value: sla?.risk,
        description: sla ? `${sla.breached} vencidos y ${sla.atRisk} en riesgo.` : 'Todavía no hay datos suficientes para evaluar los plazos.',
        icon: AlertTriangle,
        tone: sla && sla.risk > 0 ? 'warning' : 'default',
        ir: { nombre: 'Ver los casos fuera de plazo o por vencer', abrir: sla?.risk && abrir.casos ? () => abrir.casos?.({ sla: 'risk' }) : undefined },
      },
      {
        id: 'sla-unknown',
        label: 'Plazos por revisar',
        detailLabel: 'Plazo sin verificar',
        value: sla?.unknown,
        description: 'Casos abiertos sin un plazo de atención que se pueda comprobar.',
        icon: HelpCircle,
        ir: { nombre: 'Ver los casos sin un plazo comprobable', abrir: sla?.unknown && abrir.casos ? () => abrir.casos?.({ sla: 'unknown' }) : undefined },
      },
      { id: 'orders', label: 'Pedidos activos', value: readCount(orders?.summary?.active), icon: CheckCircle2, ir: { nombre: 'Ver los pedidos', abrir: abrir.pedidos && (() => abrir.pedidos?.()) } },
      { id: 'contacts', label: 'Contactos', value: readCount(contacts?.summary?.total), icon: Users, ir: { nombre: 'Ver los contactos', abrir: abrir.contactos } },
      { id: 'team', label: 'Equipo activo', value: readCount(team?.summary?.active_employees), icon: ShieldCheck, ir: { nombre: 'Ver el equipo', abrir: abrir.equipo } },
      {
        id: 'unassigned',
        // Cases only: the same count as the list below and as the tray this opens.
        label: 'Casos sin responsable',
        value: unassignedCases,
        description: unassignedCases === null ? 'Todavía no hay información para saber qué casos no tienen responsable.' : 'Casos abiertos que nadie tomó.',
        icon: UserX,
        ir: { nombre: 'Ver los casos sin responsable', abrir: unassignedCases && abrir.casos ? () => abrir.casos?.({ agent: 'unassigned' }) : undefined },
        tone: unassignedCases === null ? 'default' : unassignedCases > 0 ? 'warning' : 'success',
      },
    ];
  }, [abrir, contactsQuery.data, inboxQuery.data, ordersQuery.data, teamQuery.data]);

  const summary = inboxQuery.data?.summary;
  const estados = useMemo(() => leerEstados(inboxQuery.data?.filters?.statuses), [inboxQuery.data?.filters?.statuses]);
  // What the service recommends looking at, with how many there are, and the subjects nobody is in charge of.
  const { pendientes, temas } = useMemo(() => {
    const views = Array.isArray(inboxQuery.data?.recommended_views) ? inboxQuery.data.recommended_views : [];
    const team = Array.isArray(teamQuery.data?.assignment_recommendations) ? teamQuery.data.assignment_recommendations : [];
    const all = [...views, ...team].map(normalizeRecommendation).filter((item): item is NonNullable<typeof item> => item !== null);
    const esTema = (item: (typeof all)[number]) => item.id.startsWith('assign_category_') && typeof item.query?.category === 'string';
    return { pendientes: all.filter((item) => !esTema(item)).slice(0, 4), temas: all.filter(esTema).slice(0, 5) };
  }, [inboxQuery.data?.recommended_views, teamQuery.data?.assignment_recommendations]);
  const cuantos = (id: string) => readCount(({ sla_risk: summary?.sla_risk, unassigned: summary?.unassigned, unread: summary?.unread } as Record<string, unknown>)[id]);

  const sinCasos = inboxQuery.isSuccess && readCount(summary?.open) === 0 && estados.length === 0;
  const hasAnyData = metrics.some((metric) => metric.value !== undefined && metric.value !== null);
  const isLoading = inboxQuery.isLoading || ordersQuery.isLoading || contactsQuery.isLoading || teamQuery.isLoading;
  const hasError = inboxQuery.isError || ordersQuery.isError || contactsQuery.isError || teamQuery.isError;

  const refresh = () => {
    if (!enabled || activeReadScopeRef.current !== readScopeKey) return;
    void inboxQuery.refetch();
    void ordersQuery.refetch();
    void contactsQuery.refetch();
    void teamQuery.refetch();
  };

  const requestAiSummary = async () => {
    const action = actionLifecycle();
    if (!action.isCurrent()) return;
    action.update({ isLoadingAi: true, aiError: null });
    try {
      if (!action.isCurrent()) return;
      const summary = await backofficeService.requestExecutiveSummary({
        tenant_slug: tenantSlug,
        resource: 'overview',
        filters: { scope },
        source_endpoints: [
          '/api/v2/backoffice/operations/inbox-summary',
          '/api/v2/backoffice/orders/summary',
          '/api/v2/backoffice/contacts/summary',
          '/api/v2/backoffice/team/coverage-summary',
        ],
      }, { isCurrent: action.isCurrent });
      if (action.isCurrent()) action.update({ aiSummary: summary });
    } catch (error) {
      if (action.isCurrent()) action.update({ aiError: getErrorMessage(error, 'No se pudo generar el resumen IA.') });
    } finally {
      if (action.isCurrent()) action.update({ isLoadingAi: false });
    }
  };

  const requestExport = async (resource: BackofficeExportResource, format: BackofficeExportFormat) => {
    const action = actionLifecycle();
    if (!canExport || !action.isCurrent() || exportInFlightRef.current?.isCurrent()) return;
    const attempt = { isCurrent: action.isCurrent };
    exportInFlightRef.current = attempt;
    const key = `${resource}-${format}`;
    action.update({ exporting: key, aiError: null });
    try {
      if (!action.isCurrent()) return;
      const result = await backofficeService.requestExport({
        tenant_slug: tenantSlug!,
        tenant_id: tenantId!,
        resource,
        format,
        filters: { scope },
      }, { isCurrent: action.isCurrent });
      if (action.isCurrent()) downloadPrivateBackofficeExport(result, action.isCurrent);
    } catch (error) {
      if (action.isCurrent()) action.update({ aiError: getErrorMessage(error, 'No se pudo preparar la exportación.') });
    } finally {
      if (exportInFlightRef.current === attempt) exportInFlightRef.current = null;
      if (action.isCurrent()) action.update({ exporting: null });
    }
  };

  if (!enabled) return accesos ? <section className={cn('grid gap-3', className)}><h2 className="text-xl font-bold tracking-tight text-foreground">{titulo}</h2>{accesos}</section> : null;

  return (
    <section className={cn('grid gap-3', className)} aria-label="Centro de mando administrativo">
      <div className="relative flex items-center gap-1">
        <h2 className="mr-auto min-w-0 text-xl font-bold tracking-tight text-foreground">{titulo}</h2>
        <Button type="button" variant="ghost" size="icon" className="group h-11 w-11 shrink-0" aria-label="Actualizar" title="Actualizar" onClick={refresh} disabled={isLoading || !enabled}>
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <RefreshCw className="h-4 w-4 transition-transform group-hover:rotate-45 motion-reduce:transform-none" aria-hidden="true" />}
        </Button>
        <details key={readScopeKey} className="shrink-0 text-sm text-muted-foreground"
          onKeyDown={(event) => { if (event.key === 'Escape') event.currentTarget.removeAttribute('open'); }}>
          <summary tabIndex={0} className="flex min-h-11 cursor-pointer select-none list-none items-center gap-1.5 rounded-lg px-2 font-medium text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
            <HelpCircle className="h-4 w-4 text-primary" aria-hidden="true" /><span className="sr-only sm:not-sr-only">Detalle de los indicadores</span>
          </summary>
          <div className="absolute right-0 top-full z-20 grid w-[min(34rem,100%)] gap-3 rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-xl">
            <p>
              Información operativa confirmada. Los indicadores sin datos permanecen vacíos, sin completar valores por estimación.
            </p>
            <p>— indica que no hay datos disponibles; 0 es un valor informado.</p>
            <dl className="grid gap-3 sm:grid-cols-2">
              {metrics.filter((metric) => metric.description).map((metric) => (
                <div key={metric.id}>
                  <dt className="font-medium text-foreground">{metric.detailLabel ?? metric.label}</dt>
                  <dd className="mt-1 text-xs leading-relaxed">{metric.description}</dd>
                </div>
              ))}
            </dl>
          </div>
        </details>
      </div>

      {hasError && !hasAnyData ? (
        <p role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-950 dark:text-amber-100">
          No pudimos traer los números de hoy. Lo demás funciona: probá actualizar en un momento.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          const value = formatValue(metric.value);
          const ir = metric.ir?.abrir ? metric.ir : null;
          return (
            <article key={metric.id} className={cn('group relative flex min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 shadow-sm first:max-sm:col-span-2 sm:min-h-[5.5rem] sm:flex-col sm:items-start',
              toneClass[metric.tone ?? 'default'], ir && 'transition-[border-color,transform,box-shadow] hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md motion-reduce:transform-none')}>
              <div className="min-w-0">
                <h3 className="flex items-start gap-1.5 text-xs font-medium leading-snug text-muted-foreground">
                  <Icon className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">{metric.label}</span>
                </h3>
              </div>
              <p className="break-words text-2xl font-semibold leading-none tabular-nums text-foreground">
                {value === '—' ? <><span aria-hidden="true">—</span><span className="sr-only">Sin datos</span></> : value}
              </p>
              {ir ? <><ArrowRight aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 hidden h-4 w-4 -translate-x-1 text-primary opacity-0 transition-[opacity,transform] group-focus-within:translate-x-0 group-focus-within:opacity-100 group-hover:translate-x-0 group-hover:opacity-100 motion-reduce:transition-none sm:block" />
                <button type="button" onClick={ir.abrir} aria-label={`${metric.label}: ${value}. ${ir.nombre}`} className="absolute inset-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" /></> : null}
            </article>
          );
        })}
      </div>

      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <div className="grid min-w-0 gap-3">
          <section aria-label="Para atender ahora" className="rounded-2xl border border-border/70 bg-card p-2 shadow-sm">
            <h3 className="px-2 pb-1 pt-2 text-base font-semibold text-foreground">Para atender ahora</h3>
            {pendientes.length || pedidosPendientes.length ? <ul>{pendientes.map((item) => {
              const n = cuantos(item.id), Icono = ICONO_PENDIENTE[item.id] ?? Ticket, filtros = filtrosDeVista(item.query), lleva = Boolean(abrir.casos && Object.keys(filtros).length);
              const contenido = <><span aria-hidden="true" className={cn('inline-flex h-10 min-w-10 shrink-0 items-center justify-center rounded-xl px-2 text-base font-bold tabular-nums', item.id === 'sla_risk' ? 'bg-red-600/10 text-red-800 dark:text-red-300' : 'bg-primary/10 text-foreground')}>{n ?? <Icono className="h-5 w-5 text-primary" />}</span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-foreground">{n !== null ? <span className="sr-only">{n} </span> : null}{item.label}</span>{item.description ? <span className="block text-xs text-muted-foreground">{item.description}</span> : null}</span></>;
              return <li key={item.id}>{lleva ? <button type="button" onClick={() => abrir.casos?.(filtros)} className="group flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-muted/70 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">{contenido}<ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-1 motion-reduce:transform-none" /></button>
                : <div className="flex min-h-14 items-center gap-3 px-2 py-1.5">{contenido}</div>}</li>;
            })}{pedidosPendientes.map(({ momento, cuantos: n, nombre, detalle }) => {
              const contenido = <><span aria-hidden="true" className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 px-2 text-base font-bold tabular-nums text-foreground">{n}</span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-foreground"><span className="sr-only">{n} </span>{nombre}</span><span className="block text-xs text-muted-foreground">{detalle}</span></span></>;
              return <li key={momento}>{abrir.pedidos ? <button type="button" onClick={() => abrir.pedidos?.(momento)} className="group flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-muted/70 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">{contenido}<ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-1 motion-reduce:transform-none" /></button>
                : <div className="flex min-h-14 items-center gap-3 px-2 py-1.5">{contenido}</div>}</li>;
            })}</ul> : temas.length ? null : <p className="flex items-center gap-3 px-2 pb-3 pt-1 text-sm text-muted-foreground">{isLoading ? 'Trayendo los pendientes…' : inboxQuery.isError ? 'No pudimos traer los pendientes.' : <><PartyPopper aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300" />{ordersQuery.isError ? 'No hay casos esperando.' : 'No hay nada esperando. Buen trabajo.'}</>}</p>}
            {temas.length ? <div className="mx-2 border-t border-border/70 pb-2 pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-foreground">Temas con casos y nadie a cargo</p>{abrir.equipo ? <Button type="button" variant="outline" size="sm" className="min-h-11 sm:min-h-9" onClick={abrir.equipo}><Users className="mr-1.5 h-4 w-4" aria-hidden="true" />Asignar equipo</Button> : null}</div>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">{temas.map((item) => { const tema = String(item.query?.category), clase = 'inline-flex min-h-11 items-center rounded-full border border-border px-3 text-sm text-foreground sm:min-h-9';
                return <li key={item.id}>{abrir.casos ? <button type="button" aria-label={`Ver los casos de ${tema} sin responsable`} onClick={() => abrir.casos?.(filtrosDeVista(item.query))} className={cn(clase, 'transition-colors hover:border-primary/60 hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary')}>{tema}</button> : <span className={clase}>{tema}</span>}</li>; })}</ul></div> : null}
          </section>
          {sinCasos && tenantSlug && user?.capabilities?.includes('settings.tenant.write') ? <PrimerosPasos tenantSlug={tenantSlug} lectura={readLifecycle} alcance={readCacheScope} /> : null}
          <EstadosCasos estados={estados} onAbrir={abrir.casos ? (status) => abrir.casos?.({ status }) : undefined} />
        </div>

        <div className="grid min-w-0 gap-3">
          {accesos}
          <section aria-label="Informes" className="rounded-2xl border border-border/70 bg-card p-3 shadow-sm">
            <h3 className="sr-only">Informes</h3>
            <div className="grid grid-cols-3 gap-2">
              <Button type="button" className="group h-auto min-h-11 flex-col gap-1 whitespace-normal px-2 py-2 text-[0.8125rem] leading-tight sm:flex-row sm:text-sm" onClick={requestAiSummary} disabled={isLoadingAi}>
                {isLoadingAi ? <Loader2 className="h-4 w-4 shrink-0 animate-spin sm:mr-1 motion-reduce:animate-none" aria-hidden="true" /> : <Brain className="h-4 w-4 shrink-0 transition-transform group-hover:scale-110 motion-reduce:transform-none" aria-hidden="true" />}
                Resumen IA
              </Button>
              <Button type="button" variant="outline" className="h-auto min-h-11 flex-col gap-1 whitespace-normal px-2 py-2 text-[0.8125rem] leading-tight sm:flex-row sm:text-sm" onClick={() => void requestExport('tickets', 'pdf')} disabled={exporting !== null || !canExport}>
                <Download className="h-4 w-4 shrink-0 sm:mr-1" aria-hidden="true" />
                PDF casos
              </Button>
              <Button type="button" variant="outline" className="h-auto min-h-11 flex-col gap-1 whitespace-normal px-2 py-2 text-[0.8125rem] leading-tight sm:flex-row sm:text-sm" onClick={() => void requestExport('contacts', 'csv')} disabled={exporting !== null || !canExport}>
                <Download className="h-4 w-4 shrink-0 sm:mr-1" aria-hidden="true" />
                CSV contactos
              </Button>
            </div>
            {!canExport ? <p role="status" className="mt-2 text-xs text-muted-foreground">
              Verificamos la organización seleccionada antes de habilitar la descarga de reportes.
            </p> : null}
            {exporting ? <Badge variant="secondary" role="status" className="mt-2">Preparando {exporting}</Badge> : null}
            {aiError ? <p role="alert" className="mt-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{aiError}</p> : null}
            {aiSummary ? (
              <div className="mt-2 grid max-h-60 gap-2 overflow-y-auto rounded-lg border bg-background px-3 py-3">
                {aiSummary.headline ? <p className="font-semibold text-foreground">{aiSummary.headline}</p> : null}
                {aiSummary.confidence !== undefined ? (
                  <Badge variant="outline" className="justify-self-start">Confianza: {String(aiSummary.confidence)}</Badge>
                ) : null}
                {Array.isArray(aiSummary.data_quality_notes) && aiSummary.data_quality_notes.length > 0 ? (
                  <div className="space-y-1 text-sm text-muted-foreground">
                    {aiSummary.data_quality_notes.map((note, index) => (
                      <p key={`${String(note)}-${index}`}>{String(note)}</p>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </section>
  );
}

const ICONO_PENDIENTE: Record<string, React.ComponentType<{ className?: string }>> = { sla_risk: AlertTriangle, unassigned: UserX, unread: MailOpen };
