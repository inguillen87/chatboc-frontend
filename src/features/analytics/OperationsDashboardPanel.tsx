import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Minus,
  TrendingDown,
  TrendingUp,
  DatabaseZap,
  ExternalLink,
  Gauge,
  Layers,
  MapPin,
  Radio,
  RefreshCw,
  Route,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  Users,
  X,
} from 'lucide-react';

import { ViewState } from '@/components/app-shell/ViewState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useSocket } from '@/context/SocketContext';
import { usePrivateAnalyticsScope } from './usePrivateAnalyticsScope';
import type { PrivateAnalyticsScope } from './privateAnalyticsScope';
import { useCapabilities } from '@/context/CapabilitiesContext';
import { useUser } from '@/hooks/useUser';
import { cn } from '@/lib/utils';
import { getErrorMessage } from '@/utils/api';
import { BASE_API_URL } from '@/config';
import { withBackendReadTimeout } from '@/utils/backendReadTimeout';
import { captureChatbocSessionRevision, isChatbocSessionRevisionCurrent } from '@/utils/chatbocSessionRevision';
import { operationsEventMatchesTenant, assertOperationsResponseScope, visibleOperationsQuery } from './operationsReadState';
import { isTerritorialTenantScopeCompatible } from '@/utils/territorialTicketIdentity';
import { useOperationsRefresh } from './useOperationsRefresh';
import { OPERATIONS_PANEL_ID, OPERATIONS_PARTS, OPERATIONS_MAP_SCOPE, OperationsWorkspaceStatus } from './OperationsWorkspaceStatus';
import { formatTicketStatusLabel } from '@/utils/ticketStatus';
import { AntiguedadDeCasos } from './AntiguedadDeCasos';
import { IaParaElEquipo } from './IaParaElEquipo';
import { hrefDePendiente, juntarPendientes, PendientesDeHoy } from './PendientesDeHoy';
import { idSolapa, SolapasPanel } from '@/components/ui/solapas-panel';
import { TicketBreakdownCard } from './TicketBreakdownCard';

import {
  getOperationsAIBriefV2,
  getOperationsAIOpsQueueV2,
  getOperationsAIProviderStatusV2,
  getOperationsActionCenterV2,
  getOperationsDashboardV2,
  getOperationsFreshnessV2,
  getOperationsHeatmapV2,
  getPublicMapConfigV1,
} from './analyticsApi';
import { PremiumTerritoryHeatmap } from './PremiumTerritoryMap';
import type {
  OperationsAIOpsQueueItem,
  OperationsAIOpsQueueV1,
  OperationsActionItem,
  OperationsAIBriefV1,
  OperationsAIProviderStatusItem,
  OperationsAIProviderStatusV1,
  OperationsOpenAICapabilityKey,
  OperationsOpenAISuiteReadiness,
  OperationsBucketItem,
  OperationsDashboardV1,
  OperationsFreshnessSource,
  OperationsFreshnessV1,
  OperationsHeatmapPoint,
  OperationsHeatmapV1,
  OperationsQueueLinkKey,
  PublicMapConfigV1,
} from './analyticsTypes';

const numberFormatter = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });
const OPENAI_PROVIDER_VERIFICATION_MAX_AGE_MS = 168 * 60 * 60 * 1000;
const OPERATIONS_QUERY_TIMEOUT_MS = 9_000;
const OPERATIONS_SECONDARY_QUERY_TIMEOUT_MS = 7_000;

const withOperationsTimeout = async <T,>(
  read: (isCurrent: () => boolean) => Promise<T>,
  label: string,
  timeoutMs = OPERATIONS_QUERY_TIMEOUT_MS,
  signal?: AbortSignal,
): Promise<T> => {
  const sessionRevision = captureChatbocSessionRevision();
  const isCurrent = () => !signal?.aborted && isChatbocSessionRevisionCurrent(sessionRevision);
  const payload = await withBackendReadTimeout(() => read(isCurrent), timeoutMs, label, BASE_API_URL, isCurrent);
  if (!isCurrent()) throw new DOMException('Private operations scope expired', 'AbortError');
  return payload;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const asNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
};

const asBoolean = (value: unknown): boolean | undefined => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'yes', 'si'].includes(normalized)) return true;
    if (['false', '0', 'no'].includes(normalized)) return false;
  }
  return undefined;
};

const asString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
};

const formatNumber = (value: unknown, suffix = '') => {
  const parsed = asNumber(value);
  if (parsed === undefined) return '--';
  return `${numberFormatter.format(parsed)}${suffix}`;
};

const formatCurrency = (value: unknown, currency = 'ARS') => {
  const parsed = asNumber(value);
  if (parsed === undefined) return '--';
  const safeCurrency = /^[A-Z]{3}$/.test(currency) ? currency : 'ARS';
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: safeCurrency,
    maximumFractionDigits: 0,
  }).format(parsed);
};

const readNumber = (...values: unknown[]) => {
  for (const value of values) {
    const parsed = asNumber(value);
    if (parsed !== undefined) return parsed;
  }
  return undefined;
};

const itemValue = (item: OperationsBucketItem) =>
  readNumber(item.value, item.count, item.total, item.current);

const itemLabel = (item: OperationsBucketItem) =>
  asString(item.label) ?? asString(item.title) ?? asString(item.key) ?? asString(item.id) ?? '--';

/** «filtraciones_y_humedad» or «web» as somebody would write it. */
const sentence = (value: string) => {
  const text = value.replace(/[_]+/g, ' ').trim();
  return /^(whatsapp|web)$/i.test(text) ? ({ whatsapp: 'WhatsApp', web: 'Web' } as Record<string, string>)[text.toLowerCase()] : text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
};

const TREND_LABELS: Record<string, string> = {
  survey_responses: 'Respuestas a encuestas', chat_messages: 'Mensajes en el chat', whatsapp_messages: 'Mensajes de WhatsApp', orders: 'Pedidos',
  assisted_orders: 'Pedidos asistidos', orders_needing_review: 'Pedidos para revisar', heatmap_points: 'Casos en el mapa',
};
const trendLabel = (item: OperationsBucketItem) => {
  const label = itemLabel(item);
  return TREND_LABELS[label] ?? sentence(label);
};

const bucketItemKey = (item: OperationsBucketItem, index: number) =>
  [
    asString(item.id),
    asString(item.key),
    asString(item.label),
    asString(item.title),
    asString((item as Record<string, unknown>).categoria),
    asString((item as Record<string, unknown>).category),
    asString((item as Record<string, unknown>).coordinates),
    asString((item as Record<string, unknown>).lat),
    asString((item as Record<string, unknown>).lng),
    String(index),
  ]
    .filter(Boolean)
    .join(':');

const hasItems = (items?: OperationsBucketItem[]) => Array.isArray(items) && items.length > 0;

const mergeByIdentity = <T extends { id?: string; title?: string; reason_code?: string }>(items: T[]) => {
  const seen = new Set<string>();
  return items.filter((item, index) => {
    const identity = item.id || item.reason_code || item.title || String(index);
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
};

const priorityVariant = (priority?: string): 'default' | 'secondary' | 'destructive' | 'outline' => {
  const normalized = (priority || '').toLowerCase();
  if (normalized === 'high' || normalized === 'critical' || normalized === 'breached') return 'destructive';
  if (normalized === 'medium' || normalized === 'warning') return 'secondary';
  return 'outline';
};

const statusVariant = (status?: string): 'default' | 'secondary' | 'destructive' | 'outline' => {
  const normalized = (status || '').toLowerCase();
  if (normalized === 'fresh' || normalized === 'ready') return 'default';
  if (normalized === 'degraded' || normalized === 'stale') return 'secondary';
  if (normalized === 'empty' || normalized === 'error') return 'destructive';
  return 'outline';
};

const statusLabel = (status?: string) => {
  const normalized = (status || '').toLowerCase();
  if (normalized === 'fresh' || normalized === 'ready') return 'al día';
  if (normalized === 'degraded' || normalized === 'stale') return 'requiere revisión';
  if (normalized === 'empty') return 'sin actividad';
  if (normalized === 'error') return 'con error';
  if (normalized === 'pending') return 'pendiente';
  if (normalized === 'partial') return 'parcial';
  return status || 'sin estado';
};

const operationsDashboardErrorMessage = (error: unknown): string => {
  const message = getErrorMessage(error, 'El resumen ejecutivo tardo mas de lo esperado.');
  if (/operations_dashboard_timeout|timeout|timed out/i.test(message)) {
    return 'El resumen ejecutivo tardo mas de lo esperado';
  }
  if (/html|json|proxy|aplicacion web|frontend/i.test(message)) {
    return 'El backend operativo no entrego datos completos en este intento';
  }
  return message;
};

const priorityLabel = (priority?: string) => {
  const normalized = (priority || '').toLowerCase();
  if (normalized === 'critical') return 'crítico';
  if (normalized === 'high') return 'alta';
  if (normalized === 'medium' || normalized === 'warning') return 'media';
  if (normalized === 'low') return 'baja';
  return priority || 'prioridad';
};

const resolveLabel = (data: OperationsDashboardV1 | undefined, key: string, fallback: string) => {
  const labels = data?.frontend_contract?.labels;
  const backendLabel = labels && typeof labels[key] === 'string' ? labels[key].trim() : '';
  return backendLabel || fallback;
};

const getRefreshSeconds = (...values: Array<number | undefined>) => {
  const candidates = values.filter(
    (value): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0,
  );
  if (!candidates.length) return undefined;
  return Math.min(...candidates);
};

type OperationsFocusCard = {
  id: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'default' | 'warning' | 'success';
};

const focusCardToneClass: Record<OperationsFocusCard['tone'], string> = {
  default: 'border-primary/20 bg-primary/5 text-primary',
  warning: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300',
  success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
};

type HeatmapFilterKey = 'categoria' | 'rango_edad' | 'genero' | 'canal' | 'source' | 'barrio' | 'estado' | 'distrito';
type HeatmapQueryKey = HeatmapFilterKey | 'range' | 'scope' | 'days';
type HeatmapFilterState = Partial<Record<HeatmapQueryKey, string>>;
type OperationsPeriodState = Partial<Record<'range' | 'scope' | 'days', string>>;

type HeatmapFilterConfig = {
  key: HeatmapFilterKey;
  queryParam: keyof HeatmapFilterState;
  labelKey: string;
  fallbackLabel: string;
  pointFields: string[];
};

type HeatmapFilterOption = {
  value: string;
  label: string;
  count?: number;
};

const HEATMAP_FILTERS: HeatmapFilterConfig[] = [
  {
    key: 'categoria',
    queryParam: 'categoria',
    labelKey: 'filter_categoria',
    fallbackLabel: 'Categoría',
    pointFields: ['categoria', 'category'],
  },
  {
    key: 'rango_edad',
    queryParam: 'rango_edad',
    labelKey: 'filter_rango_edad',
    fallbackLabel: 'Edad',
    pointFields: ['rango_edad', 'age_range', 'ageRange', 'edad', 'age'],
  },
  {
    key: 'genero',
    queryParam: 'genero',
    labelKey: 'filter_genero',
    fallbackLabel: 'Género',
    pointFields: ['genero', 'gender', 'sexo'],
  },
  {
    key: 'canal',
    queryParam: 'canal',
    labelKey: 'filter_canal',
    fallbackLabel: 'Canal',
    pointFields: ['canal', 'channel'],
  },
  {
    key: 'source',
    queryParam: 'source',
    labelKey: 'filter_source',
    fallbackLabel: 'Fuente',
    pointFields: ['source', 'type', 'layer'],
  },
  {
    key: 'barrio',
    queryParam: 'barrio',
    labelKey: 'filter_zone',
    fallbackLabel: 'Zona declarada',
    pointFields: ['zone', 'zona', 'barrio', 'neighborhood', 'distrito', 'district'],
  },
  {
    key: 'distrito',
    queryParam: 'distrito',
    labelKey: 'filter_distrito',
    fallbackLabel: 'Distrito',
    pointFields: ['distrito', 'district'],
  },
  {
    key: 'estado',
    queryParam: 'estado',
    labelKey: 'filter_estado',
    fallbackLabel: 'Estado',
    pointFields: ['estado', 'status'],
  },
];

const HEATMAP_FILTER_ALIASES: Record<string, HeatmapFilterKey> = {
  category: 'categoria',
  categories: 'categoria',
  categoria: 'categoria',
  categorias: 'categoria',
  age: 'rango_edad',
  edad: 'rango_edad',
  age_range: 'rango_edad',
  agerange: 'rango_edad',
  rango_edad: 'rango_edad',
  gender: 'genero',
  genero: 'genero',
  sexo: 'genero',
  channel: 'canal',
  canal: 'canal',
  source: 'source',
  fuente: 'source',
  layer: 'source',
  type: 'source',
  barrio: 'barrio',
  neighborhood: 'barrio',
  zone: 'barrio',
  zones: 'barrio',
  zona: 'barrio',
  zonas: 'barrio',
  distrito: 'distrito',
  district: 'distrito',
  status: 'estado',
  estado: 'estado',
};

const TERRITORY_HEATMAP_FILTER_KEYS = new Set<HeatmapFilterKey>(['barrio', 'distrito']);
const TERRITORY_PLACEHOLDER_VALUES = new Set([
  'desconocida',
  'desconocido',
  'n_a',
  'na',
  'no_asignada',
  'no_asignado',
  'no_informada',
  'no_informado',
  'not_provided',
  'null',
  'sin_asignar',
  'sin_asignacion',
  'sin_barrio',
  'sin_dato',
  'sin_datos',
  'sin_distrito',
  'sin_informacion',
  'sin_sector',
  'sin_zona',
  'unassigned',
  'undefined',
  'unknown',
  'unknown_zone',
]);

const normalizeTerritoryFilterValue = (value: unknown) =>
  asString(value)
    ?.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const isNamedTerritoryFilterValue = (value: unknown) => {
  const normalized = normalizeTerritoryFilterValue(value);
  return Boolean(normalized && !TERRITORY_PLACEHOLDER_VALUES.has(normalized));
};

const normalizeHeatmapFilterKey = (value: unknown): HeatmapFilterKey | null => {
  const normalized = asString(value)?.toLowerCase().replace(/[\s-]+/g, '_');
  if (!normalized) return null;
  return HEATMAP_FILTER_ALIASES[normalized] ?? null;
};

const readItemOptionValue = (item: OperationsBucketItem): string | undefined =>
  asString(item.value) ??
  asString(item.key) ??
  asString(item.id) ??
  asString(item.label) ??
  asString(item.title) ??
  asString(item.name);

const readPointField = (point: OperationsHeatmapPoint, config: HeatmapFilterConfig): string | undefined => {
  for (const field of config.pointFields) {
    const value = (point as Record<string, unknown>)[field];
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    const parsed = asString(value);
    if (parsed) return parsed;
  }
  return undefined;
};

const heatmapDisplayLabel = (value: unknown, fallback?: unknown): string => {
  const parsed = asString(value) ?? asString(fallback) ?? '';
  const normalized = parsed.toLowerCase().replace(/[\s-]+/g, '_');
  if (['unknown', 'sin_dato', 'sin_datos', 'no_informado', 'no_informada', 'null', 'undefined'].includes(normalized)) {
    return 'Sin dato';
  }
  return parsed || 'Sin dato';
};

const humanizeHeatmapToken = (value: unknown, fallback = 'Capa') => {
  const parsed = asString(value);
  if (!parsed) return fallback;
  return parsed
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (char) => char.toUpperCase());
};

const describeHeatmapLayer = (layer: string) => {
  const normalized = layer.toLowerCase();
  if (normalized.includes('ai') || normalized.includes('risk') || normalized.includes('riesgo')) {
    return 'riesgo y prioridad IA';
  }
  if (normalized.includes('whatsapp') || normalized.includes('chat')) {
    return 'actividad conversacional';
  }
  if (normalized.includes('survey') || normalized.includes('encuesta') || normalized.includes('vote')) {
    return 'participación y voto';
  }
  if (normalized.includes('geo') || normalized.includes('base') || normalized.includes('heat')) {
    return 'base territorial';
  }
  if (normalized.includes('ticket') || normalized.includes('reclamo')) {
    return 'reclamos y casos';
  }
  return 'capa operativa';
};

const formatEndpoint = (action?: OperationsActionItem) =>
  asString(action?.endpoint) ?? asString(action?.endpoint_template);

const actionHref = (action?: OperationsActionItem) =>
  asString(action?.href) ?? asString(action?.frontend_path) ?? asString(action?.route);

const ticketQueueHref = (href: unknown, tenantSlug: string): string | undefined => {
  // An absent destination may use the verified workspace route. A supplied,
  // invalid destination must stay unavailable rather than silently falling back.
  const destination = href === undefined || href === null ? '/perfil?tab=tickets' : href;
  if (typeof destination !== 'string' || !destination.startsWith('/perfil?') || /[\\\u0000-\u0020]/.test(destination)) return undefined;
  try {
    const url = new URL(destination, 'https://private.invalid');
    if (url.origin !== 'https://private.invalid' || url.pathname !== '/perfil' || url.hash
      || url.searchParams.getAll('tab').length !== 1 || url.searchParams.get('tab') !== 'tickets') return undefined;
    const allowed = new Set(['tab', 'focus', 'tenant_slug', 'tenant', 'tenantSlug']);
    if ([...url.searchParams.keys()].some((key) => !allowed.has(key))) return undefined;
    if (url.searchParams.getAll('focus').length > 1 || (url.searchParams.has('focus') && url.searchParams.get('focus') !== 'open_queue')) return undefined;
    for (const key of ['tenant_slug', 'tenant', 'tenantSlug']) {
      const values = url.searchParams.getAll(key);
      if (values.length > 1 || values.some((value) => value !== tenantSlug)) return undefined;
    }
    url.searchParams.set('tenant_slug', tenantSlug);
    return `${url.pathname}?${url.searchParams.toString()}`;
  } catch {
    return undefined;
  }
};

const geocodingQueueHref = (
  action: OperationsActionItem | undefined,
  tenantSlug: string,
  filters: HeatmapFilterState,
): string | undefined => {
  if (!action || action.id !== 'open_geocoding_queue' || action.enabled !== true
    || action.action_type !== 'open_queue' || action.writes_enabled !== false
    || action.ui_hint !== 'open_geocoding_queue' || asString(action.tenant_slug) !== tenantSlug
    || !isTerritorialTenantScopeCompatible(action, tenantSlug)) return undefined;
  const href = actionHref(action);
  if (!href?.startsWith('/perfil?') || /[\\\u0000-\u0020]/.test(href)) return undefined;
  try {
    const url = new URL(href, 'https://private.invalid');
    if (url.origin !== 'https://private.invalid' || url.pathname !== '/perfil' || url.hash
      || url.searchParams.getAll('tab').length !== 1 || url.searchParams.get('tab') !== 'tickets'
      || url.searchParams.getAll('focus').length !== 1 || url.searchParams.get('focus') !== 'open_geocoding_queue'
      || url.searchParams.getAll('tenant_slug').length !== 1 || url.searchParams.get('tenant_slug') !== tenantSlug) return undefined;
    const allowed = new Set(['tab', 'focus', 'tenant_slug', 'categoria', 'zona']);
    if ([...url.searchParams.keys()].some((key) => !allowed.has(key))) return undefined;
    const activeValues = {
      categoria: filters.categoria,
      zona: [filters.barrio, filters.distrito].filter(Boolean).join(','),
    };
    for (const key of ['categoria', 'zona'] as const) {
      if (url.searchParams.getAll(key).length > 1) return undefined;
      if (activeValues[key]) url.searchParams.set(key, activeValues[key]);
      else url.searchParams.delete(key);
    }
    return `${url.pathname}?${url.searchParams.toString()}`;
  } catch {
    return undefined;
  }
};

const isExternalHref = (href: string) => /^https?:\/\//i.test(href);

const appendInternalQueryParam = (href: string, key: string, value: string) => {
  if (!href || isExternalHref(href)) return href;
  const [withoutHash, hash = ''] = href.split('#');
  const [path, query = ''] = withoutHash.split('?');
  const params = new URLSearchParams(query);
  if (!params.has(key)) {
    params.set(key, value);
  }
  const nextQuery = params.toString();
  return `${path}${nextQuery ? `?${nextQuery}` : ''}${hash ? `#${hash}` : ''}`;
};

const inferAiOpsSurveyFocus = (item: OperationsAIOpsQueueItem): 'live' | 'comments' | null => {
  const source = `${item.source ?? ''} ${item.source_model ?? ''}`.toLowerCase();
  if (!source.includes('survey') && !source.includes('encuesta') && !source.includes('vote')) {
    return null;
  }

  const action = item.recommended_action;
  const signals = item.signals ?? {};
  const haystack = [
    item.id,
    item.title,
    item.priority,
    action?.id,
    action?.label,
    action?.title,
    action?.endpoint,
    action?.href,
    action?.route,
    action?.ui_hint,
    ...((item.reason_codes ?? []) as string[]),
    ...Object.keys(signals),
    ...Object.values(signals).map((value) => String(value ?? '')),
  ]
    .join(' ')
    .toLowerCase();

  if (haystack.includes('comment') || haystack.includes('comentario') || haystack.includes('debate')) {
    return 'comments';
  }
  if (
    haystack.includes('live') ||
    haystack.includes('votacion') ||
    haystack.includes('votación') ||
    haystack.includes('vote') ||
    haystack.includes('realtime') ||
    haystack.includes('resultado')
  ) {
    return 'live';
  }

  return null;
};

const aiOpsActionHref = (item: OperationsAIOpsQueueItem) => {
  const href = actionHref(item.recommended_action);
  const focus = inferAiOpsSurveyFocus(item);
  if (!href || !focus || isExternalHref(href) || !href.startsWith('/admin/encuestas')) {
    return href;
  }
  return appendInternalQueryParam(href, 'focus', focus);
};

const cleanHeatmapFilters = (filters: HeatmapFilterState): HeatmapFilterState =>
  Object.fromEntries(
    Object.entries(filters)
      .map(([key, value]) => [key, asString(value)] as const)
      .filter(
        ([key, value]) =>
          Boolean(value) &&
          (!TERRITORY_HEATMAP_FILTER_KEYS.has(key as HeatmapFilterKey) || isNamedTerritoryFilterValue(value)),
      ),
  ) as HeatmapFilterState;

const DEFAULT_HEATMAP_FILTERS: HeatmapFilterState = {
  days: '7',
};

const OPERATIONS_DASHBOARD_FALLBACK: OperationsDashboardV1 = {
  contract_version: 'operations.dashboard.v1',
  summary: {},
  trends: { items: [] },
  tickets: { summary: {} },
  surveys: { summary: {} },
  chats: { summary: {} },
  commerce: {
    summary: {},
    by_state: [],
    by_origin: [],
    by_source_model: [],
    by_request_kind: [],
    totals_by_currency: [],
    review_items: [],
  },
  live_chat: { summary: {}, items: [] },
  employees: { summary: {}, items: [], coverage: { uncovered_categories: [], uncovered_channels: [] } },
  maps: { heatmap: { hotspots: [], points: [] } },
  alerts: [],
  next_best_actions: [],
  frontend_contract: {
    render_as: 'degraded_operations_dashboard',
    empty_state_behavior: 'keep_operational_modules_visible',
  },
};

const HEATMAP_PERIOD_KEYS = new Set<HeatmapQueryKey>(['range', 'scope', 'days']);
const OPERATIONS_REALTIME_FALLBACK_EVENTS = [
  'ticket.updated',
  'ticket_update',
  'ticket.status.changed',
  'ticket.assignment.changed',
  'survey.vote.created',
  'survey_update_v2',
  'whatsapp.message.created',
  'new_chat_message',
  'analytics.event.created',
] as const;

const keepHeatmapPeriodFilters = (filters: HeatmapFilterState): OperationsPeriodState => {
  const next = Object.fromEntries(
    Object.entries(filters).filter(([key]) => HEATMAP_PERIOD_KEYS.has(key as HeatmapQueryKey)),
  ) as HeatmapFilterState;
  return Object.keys(next).length ? next : DEFAULT_HEATMAP_FILTERS;
};

interface OperationsDashboardPanelProps {
  className?: string;
}

function OperationsDisclosure({ id, label, abierta = false, children }: { id?: string; label: string; /** When it is the only thing in its part, there is nothing to gain by hiding it. */ abierta?: boolean; children: React.ReactNode }) {
  return (
    <details id={id} open={abierta || undefined} className="operations-secondary-details rounded-xl border border-border/70 bg-card px-4 py-1.5 shadow-sm">
      <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm font-semibold text-foreground">
        <span>{label}</span>
        <ChevronDown className="operations-secondary-chevron h-4 w-4 shrink-0" aria-hidden="true" />
      </summary>
      <div className="mb-3 mt-2 space-y-4">{children}</div>
    </details>
  );
}

/** The part to open first: the one in the address (#operations-…, or the old «view=mapas»), or the summary. */
const parteInicial = () => {
  const hash = typeof window === 'undefined' ? '' : window.location.hash.slice(1);
  if (OPERATIONS_PARTS.includes(hash)) return hash;
  const vista = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('view');
  return vista === 'mapas' ? 'operations-heatmap' : 'operations-overview';
};

const revealOperationsTarget = (id: string) => {
  if (!id.startsWith('operations-')) return;
  let disclosure = document.getElementById(id)?.closest('details');
  while (disclosure) {
    disclosure.open = true;
    disclosure = disclosure.parentElement?.closest('details') ?? null;
  }
};

const hasCommerceActivity = (data: OperationsDashboardV1) => {
  const commerce = data.commerce;
  const summary = commerce?.summary ?? {};
  return [
    summary.orders, summary.source_records, summary.assisted_orders, summary.orders_needing_review,
    summary.unmatched_items, summary.total_monetary,
    data.summary.assisted_orders, data.summary.orders_needing_review, data.summary.unmatched_order_items,
  ].some((value) => (asNumber(value) ?? 0) > 0)
    || Boolean(commerce?.review_items?.length)
    || [commerce?.by_origin, commerce?.by_source_model, commerce?.by_request_kind, commerce?.totals_by_currency]
      .some((items) => items?.some((item) => (itemValue(item) ?? 0) > 0 || (asNumber(item.amount) ?? 0) > 0));
};

export function OperationsDashboardPanel({ className }: OperationsDashboardPanelProps) {
  const { scope, pending, sessionRevision, key } = usePrivateAnalyticsScope();
  if (pending) return <ViewState status="loading" title="Validando acceso" className={className} />;
  if (!scope) return <ViewState status="empty" title="Seleccioná una organización" description="El centro de decisiones necesita un perfil y una organización verificados." className={className} />;
  return <ScopedOperationsDashboard key={key} tenantSlug={scope.tenantSlug} organizationKind={scope.kind} sessionScopeKey={scope.scopeKey} sessionRevision={sessionRevision} tecnico={scope.platformAdmin} className={className} />;
}
function ScopedOperationsDashboard({ tenantSlug, organizationKind, sessionScopeKey, sessionRevision, tecnico, className }: OperationsDashboardPanelProps & { /** Whoever runs the platform also sees how the providers are set up. */ tecnico: boolean; tenantSlug: string; organizationKind: PrivateAnalyticsScope['kind']; sessionScopeKey: string; sessionRevision: number }) {
  const { socket, isConnected: socketConnected } = useSocket();
  const [heatmapFilters, setHeatmapFilters] = useState<HeatmapFilterState>(DEFAULT_HEATMAP_FILTERS);
  const [parte, setParte] = useState(parteInicial);
  const [mapaAbierto, setMapaAbierto] = useState(parte === 'operations-heatmap');
  const abrirParte = useCallback((id: string) => {
    setParte(id);
    if (id === 'operations-heatmap') setMapaAbierto(true);
  }, []);
  /** Opens the part that holds a target (and any fold around it), so a link to it always lands on something visible. */
  const revelar = useCallback((id: string) => {
    if (!id.startsWith('operations-')) return;
    const destino = OPERATIONS_PARTS.includes(id) ? id : document.getElementById(id)?.closest<HTMLElement>('[data-operations-part]')?.dataset.operationsPart;
    if (destino) flushSync(() => abrirParte(destino));
    revealOperationsTarget(id);
  }, [abrirParte]);
  const deParte = (id: string) => ({ 'data-operations-part': id, hidden: parte !== id, className: 'space-y-5' });
  const activeHeatmapFilters = useMemo(() => cleanHeatmapFilters(heatmapFilters), [heatmapFilters]);
  const activeOperationsPeriod = useMemo(
    () => keepHeatmapPeriodFilters(activeHeatmapFilters),
    [activeHeatmapFilters],
  );

  const dashboardQuery = visibleOperationsQuery(useQuery({
    queryKey: ['v2-operations-dashboard', tenantSlug, sessionScopeKey, sessionRevision, activeOperationsPeriod],
    queryFn: ({ signal }) => withOperationsTimeout(
      (isCurrent) => getOperationsDashboardV2({ tenantSlug, ...activeOperationsPeriod, isCurrent }).then((response) => assertOperationsResponseScope(response, tenantSlug)),
      'operations_dashboard_timeout',
      OPERATIONS_QUERY_TIMEOUT_MS,
      signal,
    ),
    retry: 0,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  }));

  const heatmapQuery = visibleOperationsQuery(useQuery({
    queryKey: ['v2-operations-heatmap', tenantSlug, sessionScopeKey, sessionRevision, activeHeatmapFilters],
    queryFn: ({ signal }) => withOperationsTimeout(
      (isCurrent) => getOperationsHeatmapV2({ tenantSlug, include_ai: 0, ...activeHeatmapFilters, isCurrent }).then((response) => assertOperationsResponseScope(response, tenantSlug)),
      'operations_heatmap_timeout',
      OPERATIONS_SECONDARY_QUERY_TIMEOUT_MS,
      signal,
    ),
    retry: 0,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  }));

  const mapConfigQuery = visibleOperationsQuery(useQuery({
    queryKey: ['public-map-config-v1', tenantSlug, sessionScopeKey, sessionRevision],
    queryFn: ({ signal }) => withOperationsTimeout(
      (isCurrent) => getPublicMapConfigV1({ tenantSlug, isCurrent }).then((response) => assertOperationsResponseScope(response, tenantSlug)),
      'public_map_config_timeout',
      OPERATIONS_SECONDARY_QUERY_TIMEOUT_MS,
      signal,
    ),
    retry: 0,
    refetchOnWindowFocus: false,
    staleTime: 10 * 60_000,
  }));

  const actionCenterQuery = visibleOperationsQuery(useQuery({
    queryKey: ['v2-operations-action-center', tenantSlug, sessionScopeKey, sessionRevision, activeOperationsPeriod],
    queryFn: ({ signal }) => withOperationsTimeout(
      (isCurrent) => getOperationsActionCenterV2({ tenantSlug, ...activeOperationsPeriod, isCurrent }).then((response) => assertOperationsResponseScope(response, tenantSlug)),
      'operations_action_center_timeout',
      OPERATIONS_SECONDARY_QUERY_TIMEOUT_MS,
      signal,
    ),
    retry: 0,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  }));
  const aiBriefQuery = visibleOperationsQuery(useQuery({
    queryKey: ['v2-operations-ai-brief', tenantSlug, sessionScopeKey, sessionRevision, activeOperationsPeriod],
    queryFn: ({ signal }) => withOperationsTimeout(
      (isCurrent) => getOperationsAIBriefV2({ tenantSlug, ...activeOperationsPeriod, isCurrent }).then((response) => assertOperationsResponseScope(response, tenantSlug)),
      'operations_ai_brief_timeout',
      OPERATIONS_SECONDARY_QUERY_TIMEOUT_MS,
      signal,
    ),
    retry: 0,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  }));
  const aiOpsQueueQuery = visibleOperationsQuery(useQuery({
    queryKey: ['v2-operations-ai-ops-queue', tenantSlug, sessionScopeKey, sessionRevision, activeOperationsPeriod],
    queryFn: ({ signal }) => withOperationsTimeout(
      (isCurrent) => getOperationsAIOpsQueueV2({ tenantSlug, limit: 12, ...activeOperationsPeriod, isCurrent }).then((response) => assertOperationsResponseScope(response, tenantSlug)),
      'operations_ai_ops_queue_timeout',
      OPERATIONS_SECONDARY_QUERY_TIMEOUT_MS,
      signal,
    ),
    retry: 0,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  }));
  const aiProviderStatusQuery = visibleOperationsQuery(useQuery({
    queryKey: ['v2-operations-ai-provider-status', tenantSlug, sessionScopeKey, sessionRevision],
    queryFn: ({ signal }) => withOperationsTimeout(
      (isCurrent) => getOperationsAIProviderStatusV2({ tenantSlug, isCurrent }).then((response) => assertOperationsResponseScope(response, tenantSlug)),
      'operations_ai_provider_status_timeout',
      OPERATIONS_SECONDARY_QUERY_TIMEOUT_MS,
      signal,
    ),
    retry: 0,
    refetchOnWindowFocus: false,
    staleTime: 60_000,
  }));
  const freshnessQuery = visibleOperationsQuery(useQuery({
    queryKey: ['v2-operations-freshness', tenantSlug, sessionScopeKey, sessionRevision, activeOperationsPeriod],
    queryFn: ({ signal }) => withOperationsTimeout(
      (isCurrent) => getOperationsFreshnessV2({ tenantSlug, ...activeOperationsPeriod, isCurrent }).then((response) => assertOperationsResponseScope(response, tenantSlug)),
      'operations_freshness_timeout',
      OPERATIONS_SECONDARY_QUERY_TIMEOUT_MS,
      signal,
    ),
    retry: 0,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  }));
  const refetchDashboard = dashboardQuery.refetch;
  const refetchHeatmap = heatmapQuery.refetch;
  const refetchActionCenter = actionCenterQuery.refetch;
  const refetchAIBrief = aiBriefQuery.refetch;
  const refetchAIOpsQueue = aiOpsQueueQuery.refetch;
  const refetchAIProviderStatus = aiProviderStatusQuery.refetch;
  const refetchFreshness = freshnessQuery.refetch;

  const refreshSeconds = getRefreshSeconds(
    heatmapQuery.data?.realtime?.poll_seconds,
    dashboardQuery.data?.frontend_contract?.primary_refresh_seconds,
    actionCenterQuery.data?.frontend_contract?.primary_refresh_seconds,
    aiBriefQuery.data?.frontend_contract?.primary_refresh_seconds,
    aiOpsQueueQuery.data?.frontend_contract?.primary_refresh_seconds,
    aiProviderStatusQuery.data?.frontend_contract?.primary_refresh_seconds,
    freshnessQuery.data?.frontend_contract?.primary_refresh_seconds,
  );

  const realtimeEvents = useMemo(() => Array.from(new Set([
    ...(heatmapQuery.data?.realtime?.socket_events ?? []), ...OPERATIONS_REALTIME_FALLBACK_EVENTS,
  ])), [heatmapQuery.data?.realtime?.socket_events]);
  const liveRefresh = useOperationsRefresh({
    tenantSlug, scopeKey: JSON.stringify([tenantSlug, activeHeatmapFilters]),
    pollSeconds: refreshSeconds, socket, connected: Boolean(socketConnected), eventNames: realtimeEvents,
    run: async (mode) => {
      const options = { cancelRefetch: false };
      const reads: Promise<unknown>[] = [refetchDashboard(options), refetchHeatmap(options), refetchActionCenter(options), refetchFreshness(options)];
      if (mode === 'all') {
        reads.push(refetchAIBrief(options), refetchAIOpsQueue(options), refetchAIProviderStatus(options));
        if (mapConfigQuery.isError) reads.push(mapConfigQuery.refetch(options));
      }
      await Promise.allSettled(reads);
    },
  });

  const dashboardData = dashboardQuery.data;
  const dashboardFallbackActive = dashboardQuery.isError && !dashboardData;
  const dashboardErrorMessage = dashboardFallbackActive
    ? operationsDashboardErrorMessage(dashboardQuery.error)
    : undefined;
  const data = dashboardData ?? OPERATIONS_DASHBOARD_FALLBACK;
  useEffect(() => {
    const revealHashTarget = () => revelar(window.location.hash.slice(1));
    // After this render: opening a part is a state change of its own.
    const primera = window.setTimeout(revealHashTarget, 0);
    window.addEventListener('hashchange', revealHashTarget);
    return () => { window.clearTimeout(primera); window.removeEventListener('hashchange', revealHashTarget); };
  }, [dashboardQuery.isLoading, revelar]);
  const actionCenter = actionCenterQuery.data;
  const aiBrief = aiBriefQuery.data ?? (data?.ai_brief as OperationsAIBriefV1 | undefined);
  const aiOpsQueue = aiOpsQueueQuery.data;
  const aiProviderStatus = aiProviderStatusQuery.data;
  const freshness = freshnessQuery.data;
  const alerts = useMemo(
    () => mergeByIdentity([...(data?.alerts ?? []), ...(actionCenter?.alerts ?? [])]),
    [actionCenter?.alerts, data?.alerts],
  );
  const actions = useMemo(
    () => mergeByIdentity([...(data?.next_best_actions ?? []), ...(actionCenter?.items ?? [])]),
    [actionCenter?.items, data?.next_best_actions],
  );
  const pendientes = useMemo(() => juntarPendientes(actions, alerts, tenantSlug), [actions, alerts, tenantSlug]);
  const heatmapContractCanRender = heatmapQuery.data?.render_contract?.can_render_heatmap;
  const heatmapQualityCanRender = heatmapQuery.data?.quality?.can_render_heatmap;
  const canRenderHeatmap =
    heatmapContractCanRender === false || heatmapQualityCanRender === false || freshness?.summary?.can_render_heatmap === false
      ? false
      : heatmapContractCanRender ?? heatmapQualityCanRender ?? freshness?.summary?.can_render_heatmap;
  const canRenderDashboard = freshness?.summary?.can_render_dashboard;
  const readSources = [
    { id: 'dashboard', label: 'Resumen y reclamos', ...dashboardQuery },
    { id: 'heatmap', label: 'Mapa de calor', ...heatmapQuery },
    { id: 'mapConfig', label: 'Configuración del mapa', ...mapConfigQuery },
    { id: 'actions', label: 'Centro de acciones', ...actionCenterQuery },
    { id: 'brief', label: 'Resumen IA', ...aiBriefQuery },
    { id: 'queue', label: 'Cola IA', ...aiOpsQueueQuery },
    { id: 'providers', label: 'Integraciones IA', ...aiProviderStatusQuery },
    { id: 'freshness', label: 'Actualidad de fuentes', ...freshnessQuery },
  ];
  const mapFilterCount = Object.keys(activeHeatmapFilters).filter((key) => !HEATMAP_PERIOD_KEYS.has(key as HeatmapQueryKey)).length;
  const anyFetching = readSources.some((source) => source.isFetching);
  const focusCards: OperationsFocusCard[] = [
    {
      id: 'health',
      title: dashboardFallbackActive ? 'continuidad activa' : freshness?.status ? statusLabel(freshness.status) : 'datos cargados',
      description: dashboardFallbackActive
        ? 'El tablero mantiene mapa, IA, acciones y reclamos disponibles mientras se refresca el resumen.'
        : 'Estado general de las fuentes que alimentan el tablero.',
      icon: Gauge,
      tone: dashboardFallbackActive ? 'warning' : freshness?.status === 'fresh' || freshness?.status === 'ready' ? 'success' : 'default',
    },
    {
      id: 'actions',
      title: actions.length ? `${actions.length} acciones sugeridas` : dashboardData || actionCenter ? 'sin acciones publicadas' : 'acciones no verificadas',
      description: actions.length ? 'Revisar primero el centro de acciones.' : dashboardData || actionCenter ? 'Las fuentes recibidas no publican acciones.' : 'Revisá el estado de las fuentes antes de tomar decisiones.',
      icon: CheckCircle2,
      tone: actions.length || (!dashboardData && !actionCenter) ? 'warning' : 'default',
    },
    {
      id: 'territory',
      title: heatmapQuery.isError ? 'mapa no verificado' : canRenderHeatmap === false ? 'mapa sin datos' : heatmapQuery.data ? 'mapa disponible' : 'mapa pendiente',
      description: 'Zonas calientes y segmentos territoriales cuando backend publica puntos.',
      icon: MapPin,
      tone: canRenderHeatmap === false ? 'warning' : 'default',
    },
  ];

  if (dashboardQuery.isLoading && !dashboardData) {
    return <ViewState status="loading" description="Cargando actividad operativa." className={className} />;
  }

  if (dashboardQuery.isError && !data) {
    return (
      <ViewState
        status="partial"
        title="Estadísticas no disponibles"
        description={getErrorMessage(dashboardQuery.error, 'No se pudo cargar la actividad operativa.')}
        action={
          <Button type="button" variant="outline" onClick={() => void dashboardQuery.refetch()}>
            <RefreshCw className="h-4 w-4" />
            Reintentar
          </Button>
        }
        className={className}
      />
    );
  }

  if (!data) {
    return <ViewState status="empty" description="Todavía no hay datos operativos para mostrar." className={className} />;
  }

  return (
    <section className={cn('operations-live-workspace space-y-5', className)} onClickCapture={(event) => {
      const anchor = (event.target as Element).closest('a[href^="#operations-"]');
      if (anchor) revelar(anchor.getAttribute('href')!.slice(1));
    }}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-xl font-semibold tracking-tight">Actividad y decisiones</h2>
        <div className="flex flex-wrap items-center gap-2">
          {dashboardFallbackActive ? <Badge variant="secondary">Continuidad operativa</Badge> : null}
          {freshness?.status ? <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground" title={refreshSeconds ? `Se actualiza solo cada ${refreshSeconds} segundos` : undefined}>
            <span aria-hidden="true" className={cn('h-2 w-2 rounded-full', anyFetching ? 'animate-pulse bg-sky-500 motion-reduce:animate-none' : statusVariant(freshness.status) === 'default' ? 'bg-emerald-500' : 'bg-amber-500')} />
            <span className="first-letter:uppercase">{anyFetching ? 'actualizando' : statusLabel(freshness.status)}</span></span> : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="operations-global-refresh"
            disabled={anyFetching || liveRefresh.busy}
            onClick={liveRefresh.refreshNow}
          >
            <RefreshCw className={cn('h-4 w-4', anyFetching && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
            <span className="max-sm:sr-only">Actualizar</span>
          </Button>
        </div>
      </div>

      <OperationsWorkspaceStatus tenantSlug={tenantSlug} sources={readSources} paused={liveRefresh.paused} labels={data.frontend_contract?.labels} activa={parte} onCambiar={abrirParte}
        avisos={{ 'operations-actions': actions.length ? String(actions.length) : null }} />
      {dashboardFallbackActive ? (
        <div
          data-testid="operations-dashboard-degraded"
          className="flex flex-col gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-950 shadow-sm dark:text-amber-100 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <p className="font-semibold">Tablero en continuidad operativa</p>
              <p className="mt-1 text-amber-900/80 dark:text-amber-100/80">
                {dashboardErrorMessage}. Mantenemos accesibles mapa de calor, cola IA, acciones y reclamos para no cortar la operacion.
              </p>
            </div>
          </div>
          <Button type="button" size="sm" variant="outline" className="shrink-0" onClick={() => void dashboardQuery.refetch()}>
            <RefreshCw className="h-4 w-4" />
            Refrescar resumen
          </Button>
        </div>
      ) : null}

      <div id={OPERATIONS_PANEL_ID} role="tabpanel" aria-labelledby={idSolapa(OPERATIONS_PANEL_ID, parte)} data-testid="operations-primary-workspace">
        <div id="operations-overview" {...deParte('operations-overview')}>
      <PendientesDeHoy pendientes={pendientes} cargando={dashboardQuery.isLoading || actionCenterQuery.isLoading} onVerTodos={() => abrirParte('operations-actions')} />
      <OperationsCommandCockpit
        tenantSlug={tenantSlug}
        organizationKind={organizationKind}
        data={data}
        heatmap={heatmapQuery.data}
        aiOpsQueue={aiOpsQueue}
        canRenderHeatmap={canRenderHeatmap}
        tecnico={tecnico}
      />
      {canRenderDashboard === false ? (
        <ViewState
          status="partial"
          title="Datos operativos no disponibles"
          description="No hay datos suficientes para dibujar esta vista en el periodo seleccionado."
          className="min-h-[140px]"
        />
      ) : null}
      <div className="grid items-start gap-3 lg:grid-cols-2 [&>details[open]]:lg:col-span-2">
      <KpiGrid data={data} heatmap={heatmapQuery.data} alertsCount={alerts.length} />
      <OperationsDisclosure label={resolveLabel(data, 'priority_details', 'Estado y prioridades')}>
        {aiBrief ? <AIBriefBanner brief={aiBrief} /> : null}
        {freshness ? <FreshnessBanner freshness={freshness} /> : null}
        <div className="grid gap-3 lg:grid-cols-3">
          {focusCards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.id} className="rounded-xl border border-border/70 bg-card p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border', focusCardToneClass[card.tone])}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{card.title}</p>
                    <p className="mt-1 text-sm leading-5 text-muted-foreground">{card.description}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </OperationsDisclosure>
      </div>
        </div>
        <div id="operations-actions" {...deParte('operations-actions')}>
          <ActionCenterPanel
            items={actions}
            tenantSlug={tenantSlug}
            loading={actionCenterQuery.isLoading}
            error={actionCenterQuery.error}
            refetch={() => void refetchActionCenter()}
          />
          <div className="grid gap-5 xl:grid-cols-2">
          {tecnico || aiOpsQueue?.enabled !== false ? <AIOpsQueuePanel
            queue={aiOpsQueue}
            loading={aiOpsQueueQuery.isLoading}
            error={aiOpsQueueQuery.error}
            refetch={() => void refetchAIOpsQueue()}
          /> : null}
          {organizationKind === 'pyme' ? <CommerceOpsPanel data={data} /> : null}
          <HotspotsPanel data={data} heatmap={heatmapQuery.data} mapFiltered={mapFilterCount > 0} />
          </div>
        </div>
        <div id="operations-tickets" {...deParte('operations-tickets')}>
          <QueueTruthPanel data={data} tenantSlug={tenantSlug} tecnico={tecnico} />
          <TrendsPanel data={data} />
          <TicketBreakdowns data={data} />
        </div>
        {/* The map measures its space when it is created: it waits until someone opens it. */}
        <div {...deParte('operations-heatmap')}>
          {mapaAbierto ? <>
          <OperationsHeatmapPanel
            tenantSlug={tenantSlug}
            heatmap={heatmapQuery.data}
            freshness={freshness}
            loading={heatmapQuery.isLoading}
            error={heatmapQuery.error}
            canRenderHeatmap={canRenderHeatmap}
            filters={activeHeatmapFilters}
            onFiltersChange={setHeatmapFilters}
            mapConfig={mapConfigQuery.data}
            tecnico={tecnico}
            refetch={() => void refetchHeatmap()}
          />
          </> : null}
        </div>
        <div {...deParte('operations-engagement')}><EngagementPanel data={data} tenantSlug={tenantSlug} /></div>
        <div id="operations-team" {...deParte('operations-team')}><EmployeePanel data={data} tenantSlug={tenantSlug} /></div>
        <div {...deParte('operations-ai-provider-status')}>
          {tecnico ? <AIProviderStatusPanel
            status={aiProviderStatus}
            loading={aiProviderStatusQuery.isLoading}
            error={aiProviderStatusQuery.error}
            refetch={() => void refetchAIProviderStatus()}
          /> : <IaParaElEquipo status={aiProviderStatus} loading={aiProviderStatusQuery.isLoading} error={aiProviderStatusQuery.error} refetch={() => void refetchAIProviderStatus()} />}
        </div>
      </div>
    </section>
  );
}

function QueueTruthPanel({ data, tenantSlug, tecnico }: { data: OperationsDashboardV1; tenantSlug: string; tecnico: boolean }) {
  const truth = data.queue_truth;
  const snapshot = truth?.queue_snapshot;
  if (!truth || !snapshot) return null;

  const summary = snapshot.summary ?? {};
  const sla = snapshot.sla ?? {};
  const ownership = snapshot.ownership ?? {};
  const links = snapshot.links ?? {};
  const linkContract = snapshot.link_contract;
  const linkNotice = asString(linkContract?.notice);
  const membershipQuality = truth.membership_quality;
  const futureCreatedAtExcluded = readNumber(membershipQuality?.future_created_at?.excluded_records) ?? 0;
  const nullCreatedAtIncluded = readNumber(membershipQuality?.null_created_at?.included_records) ?? 0;
  const isExactQueueLink = (key: OperationsQueueLinkKey) => {
    const metadata = linkContract?.[key];
    return metadata?.exact_filter === true && metadata.semantics === 'exact_filter';
  };
  const periodFlow = truth.period_flow?.summary ?? {};
  const openTotal = readNumber(summary.open_total) ?? 0;
  const breached = readNumber(sla.breached, summary.sla_breached) ?? 0;
  const atRisk = readNumber(sla.at_risk, summary.sla_at_risk) ?? 0;
  const known = readNumber(sla.known, truth.coverage?.sla?.known) ?? 0;
  const unknown = readNumber(sla.unknown, truth.coverage?.sla?.unknown) ?? 0;
  const unassigned = readNumber(ownership.unassigned, summary.unassigned) ?? 0;
  const assignmentRate = readNumber(ownership.assignment_rate_pct);
  const atRiskWindowSeconds = readNumber(sla.at_risk_window_seconds);
  const atRiskWindowHours = atRiskWindowSeconds === undefined ? undefined : atRiskWindowSeconds / 3600;
  const asOf = asString(snapshot.as_of) ?? asString(truth.as_of);
  const parsedAsOf = asOf ? new Date(asOf) : null;
  const asOfLabel = parsedAsOf && !Number.isNaN(parsedAsOf.getTime())
    ? parsedAsOf.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })
    : 'Sin hora de lectura';
  const ageBuckets = snapshot.age_buckets ?? [];

  // The tray opens with the same filter when the service says which one it is.
  const filtro = (href: unknown) => {
    const destino = hrefDePendiente(href, tenantSlug);
    return destino && /[?&](sla|agent)=/.test(destino) ? destino : undefined;
  };
  const enlace = (key: OperationsQueueLinkKey, href: unknown) => (isExactQueueLink(key) ? hrefDePendiente(href, tenantSlug) : filtro(href));
  const cards: Array<{ key: string; label: string; value: number; detail: string; href?: string; tono: string }> = [
    { key: 'open', label: 'Abiertos', value: openTotal, detail: `${formatNumber(periodFlow.created_total)} entraron en el período`, href: ticketQueueHref(links.open, tenantSlug), tono: 'border-l-primary' },
    { key: 'breached', label: 'Fuera de plazo', value: breached, detail: known ? `de ${formatNumber(known)} con plazo cargado` : 'Ninguno tiene plazo cargado', href: enlace('sla_breached', links.sla_breached), tono: 'border-l-red-500' },
    { key: 'risk', label: 'Por vencer', value: atRisk, detail: atRiskWindowHours === undefined ? 'Vencen pronto' : `en las próximas ${formatNumber(atRiskWindowHours)} h`, href: enlace('sla_at_risk', links.sla_at_risk), tono: 'border-l-amber-500' },
    { key: 'ownership', label: 'Sin responsable', value: unassigned, detail: assignmentRate === undefined ? 'Nadie los tiene a cargo' : `${formatNumber(assignmentRate, '%')} con alguien a cargo`, href: enlace('unassigned', links.unassigned), tono: 'border-l-violet-500' },
  ];
  const ages = ageBuckets.map((bucket, index) => ({
    id: bucketItemKey(bucket, index), label: itemLabel(bucket), count: itemValue(bucket) ?? 0,
    href: bucket.exact_filter === true && bucket.link_semantics === 'exact_filter' ? hrefDePendiente(bucket.href, tenantSlug) : undefined,
  }));
  const notes = [
    unknown > 0 ? `${formatNumber(unknown)} ${unknown === 1 ? 'caso no tiene' : 'casos no tienen'} plazo de respuesta cargado: no sabemos si ${unknown === 1 ? 'está atrasado' : 'están atrasados'}.` : null,
    futureCreatedAtExcluded > 0 ? `${formatNumber(futureCreatedAtExcluded)} ${futureCreatedAtExcluded === 1 ? 'caso con fecha futura no se cuenta' : 'casos con fecha futura no se cuentan'}: conviene corregir la fecha.` : null,
    nullCreatedAtIncluded > 0 ? `${formatNumber(nullCreatedAtIncluded)} ${nullCreatedAtIncluded === 1 ? 'caso se cuenta aunque no tiene' : 'casos se cuentan aunque no tienen'} fecha de creación.` : null,
  ].filter((note): note is string => Boolean(note));

  return (
    <section data-testid="operations-queue-truth" aria-labelledby="operations-queue-title" className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="operations-queue-title" className="text-lg font-semibold">Casos abiertos ahora</h3>
        <p className="text-sm text-muted-foreground">{asOfLabel}</p>
      </div>
      <div className="mt-3 grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4 xl:grid-cols-2">
          {cards.map((card) => {
            const caja = cn('group flex h-full flex-col rounded-xl border border-l-4 border-border/70 bg-background p-3', card.tono);
            const cuerpo = (
              <>
                <span className="flex items-center justify-between gap-2 text-sm font-semibold text-foreground">{card.label}
                  {card.href && card.value > 0 ? <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 motion-reduce:transform-none" aria-hidden="true" /> : null}</span>
                <span className="mt-1 block text-2xl font-bold tabular-nums">{formatNumber(card.value)}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{card.detail}</span>
              </>
            );
            return <li key={card.key}>{card.href && card.value > 0
              ? <Link to={card.href} className={cn(caja, 'transition-colors hover:bg-muted/60')}>{cuerpo}</Link> : <div className={caja}>{cuerpo}</div>}</li>;
          })}
        </ul>
        {ages.length ? <AntiguedadDeCasos filas={ages} /> : null}
      </div>
      {notes.length ? (
        <ul className="mt-3 grid gap-1 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-100">
          {notes.map((note) => <li key={note} className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{note}</li>)}
        </ul>
      ) : null}
      {tecnico && linkNotice ? <p role="note" className="mt-2 text-xs text-muted-foreground">{linkNotice}</p> : null}
    </section>
  );
}

function OperationsCommandCockpit({
  tenantSlug,
  organizationKind,
  data,
  heatmap,
  aiOpsQueue,
  canRenderHeatmap,
  tecnico,
}: {
  tenantSlug: string;
  organizationKind: PrivateAnalyticsScope['kind'];
  data: OperationsDashboardV1;
  heatmap?: OperationsHeatmapV1;
  aiOpsQueue?: OperationsAIOpsQueueV1;
  canRenderHeatmap?: boolean;
  tecnico: boolean;
}) {
  const { user, organizationProfileVerified } = useUser();
  const { hasCapability } = useCapabilities();
  const ordersHref = organizationProfileVerified && user?.id && hasCapability('market.orders.read') && operationsEventMatchesTenant(data, tenantSlug)
    ? `/pedidos?focus=assisted&tenant_slug=${encodeURIComponent(tenantSlug)}`
    : null;
  const surveysHref = organizationProfileVerified && user?.id && operationsEventMatchesTenant(data, tenantSlug)
    ? `/admin/encuestas?tenant=${encodeURIComponent(tenantSlug)}`
    : null;
  const ticketsSummary = data.tickets?.summary ?? {};
  const queueSnapshot = data.queue_truth?.queue_snapshot;
  const queueSummary = queueSnapshot?.summary ?? {};
  const queueSla = queueSnapshot?.sla ?? {};
  const queueLinks = queueSnapshot?.links ?? {};
  const ticketsHref = organizationProfileVerified && user?.id && operationsEventMatchesTenant(data, tenantSlug)
    && isTerritorialTenantScopeCompatible(queueSnapshot ?? {}, tenantSlug)
    ? ticketQueueHref(queueLinks.open, tenantSlug)
    : undefined;
  const surveysSummary = data.surveys?.summary ?? {};
  const commerceSummary = data.commerce?.summary ?? {};
  const openTickets = readNumber(queueSummary.open_total, data.summary.open_tickets, ticketsSummary.open_tickets, ticketsSummary.open, ticketsSummary.abiertos);
  const overdueTickets = readNumber(queueSla.breached, queueSummary.sla_breached, data.summary.overdue_tickets, ticketsSummary.overdue_tickets, ticketsSummary.overdue, ticketsSummary.vencidos);
  const slaKnown = readNumber(queueSla.known);
  const slaUnknown = readNumber(queueSla.unknown, queueSummary.sla_unknown);
  const surveyResponses = readNumber(data.summary.survey_responses, surveysSummary.responses, surveysSummary.respuestas);
  const acceptingSurveys = readNumber(surveysSummary.accepting_responses);
  const assistedOrders = readNumber(data.summary.assisted_orders, commerceSummary.assisted_orders);
  const ordersNeedingReview = readNumber(data.summary.orders_needing_review, commerceSummary.orders_needing_review);
  const unmatchedItems = readNumber(data.summary.unmatched_order_items, commerceSummary.unmatched_items);
  const heatmapSummary = heatmap?.summary ?? {};
  const coverageRaw = readNumber(
    heatmap?.quality?.coverage_percent,
    heatmapSummary.coverage_percent,
    heatmapSummary.coordinate_coverage_pct,
    heatmap?.quality?.coverage_rate,
  );
  const coveragePercent = coverageRaw !== undefined && coverageRaw <= 1 ? coverageRaw * 100 : coverageRaw;
  const mapPoints = readNumber(
    heatmap?.quality?.visible_points,
    heatmapSummary.points,
    heatmap?.points.length,
    data.summary.map_points,
    data.summary.geo_points,
  );
  const pendingGeocode = readNumber(
    heatmap?.quality?.pending_geocode,
    heatmapSummary.pending_geocode,
    heatmap?.geocoding?.candidate_count,
    data.summary.pending_geocode,
  );
  const aiSummary = aiOpsQueue?.summary ?? {};
  const aiTotal = readNumber(aiSummary.total) ?? aiOpsQueue?.items?.length ?? 0;
  const aiHigh = readNumber(aiSummary.high) ?? 0;
  const canMapRender = canRenderHeatmap !== false;
  const ticketDetail = queueSnapshot
    ? [`${formatNumber(overdueTickets ?? 0)} fuera de plazo`, slaUnknown ? `${formatNumber(slaUnknown)} sin plazo cargado` : null].filter(Boolean).join(' · ')
    : overdueTickets
      ? `${formatNumber(overdueTickets)} fuera de plazo o por vencer`
      : 'Todavía sin datos de plazos';

  const cards = [
    {
      key: 'tickets',
      title: resolveLabel(data, 'open_tickets', 'Reclamos abiertos'),
      value: formatNumber(openTickets),
      detail: ticketDetail,
      icon: Ticket,
      tone: !queueSnapshot || overdueTickets || slaUnknown ? 'warning' : 'success',
      href: ticketsHref,
      action: 'Abrir bandeja de reclamos',
    },
    {
      key: 'commerce',
      title: resolveLabel(data, 'assisted_orders', 'Pedidos asistidos'),
      value: formatNumber(assistedOrders),
      detail: ordersNeedingReview
        ? `${formatNumber(ordersNeedingReview)} a revisar · ${formatNumber(unmatchedItems)} productos sin identificar`
        : resolveLabel(data, 'orders_review_empty', 'Ninguno espera revisión'),
      icon: ShoppingCart,
      tone: ordersNeedingReview ? 'warning' : 'success',
      href: ordersHref,
      action: 'Abrir pedidos asistidos',
    },
    {
      key: 'heatmap',
      title: 'Casos en el mapa',
      value: formatNumber(mapPoints),
      detail: [pendingGeocode ? `${formatNumber(pendingGeocode)} ${pendingGeocode === 1 ? 'dirección' : 'direcciones'} por ubicar` : null, coveragePercent !== undefined && canMapRender ? `${formatNumber(coveragePercent, '%')} con ubicación` : null].filter(Boolean).join(' · ')
        || (canMapRender ? 'Dónde se concentran los casos' : 'Sin ubicaciones todavía'),
      icon: MapPin,
      tone: canMapRender ? 'default' : 'warning',
      href: '#operations-heatmap',
      action: 'Ver mapa de calor',
    },
    {
      key: 'ai',
      title: 'Sugeridos para mirar',
      value: formatNumber(aiTotal),
      detail: aiHigh ? `${formatNumber(aiHigh)} con prioridad alta` : `Ordenados por urgencia${aiOpsQueue?.agent_display_name ? ` por ${aiOpsQueue.agent_display_name}` : ''}`,
      icon: Sparkles,
      tone: aiHigh ? 'warning' : 'success',
      href: '#operations-ai-queue',
      action: 'Revisar cola IA',
    },
    {
      key: 'surveys',
      title: 'Encuestas y votos',
      value: formatNumber(surveyResponses),
      detail: acceptingSurveys === undefined
        ? 'Respuestas recibidas'
        : acceptingSurveys === 1 ? '1 encuesta abierta' : `${formatNumber(acceptingSurveys)} encuestas abiertas`,
      icon: Activity,
      tone: acceptingSurveys ? 'default' : 'neutral',
      href: surveysHref,
      action: 'Ver encuestas',
    },
  ] as const;
  const primaryCards = cards.filter((card) => (card.key !== 'commerce' || organizationKind === 'pyme') && (card.key !== 'ai' || tecnico || aiOpsQueue?.enabled !== false));

  return (
    <div
      data-testid="operations-command-cockpit"
      className="space-y-3"
    >
      <h3 className="sr-only">{resolveLabel(data, 'cockpit_headline', 'Cómo viene el período')}</h3>
      <ul data-testid="operations-cockpit-metrics" className={cn('grid grid-cols-2 gap-3', ({ 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5' } as Record<number, string>)[primaryCards.length])}>
        {primaryCards.map((card, index) => {
          const Icon = card.icon;
          const toneClass =
            card.tone === 'warning'
              ? 'text-amber-700 bg-amber-500/15 dark:text-amber-300'
              : card.tone === 'success'
                ? 'text-emerald-700 bg-emerald-500/15 dark:text-emerald-300'
                : card.tone === 'neutral'
                  ? 'text-foreground bg-muted'
                  : 'text-primary bg-primary/10';
          const caja = 'group flex h-full flex-col rounded-2xl border border-border/70 bg-card p-3 shadow-sm sm:p-4';
          const viva = 'transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md motion-reduce:transform-none';
          const cuerpo = (
            <>
              <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-transform duration-200 group-hover:scale-110 motion-reduce:transform-none', toneClass)} aria-hidden="true"><Icon className="h-4 w-4" /></span>
                <span className="min-w-0">{card.title}</span>
              </span>
              <span className="mt-2 block text-3xl font-bold tabular-nums tracking-tight text-foreground">{card.value}</span>
              <span className="mt-0.5 block text-sm leading-5 text-muted-foreground">{card.detail}</span>
              {card.href ? <span className="mt-auto inline-flex items-center gap-1 pt-2 text-sm font-semibold text-primary">{card.action}<ChevronRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transform-none" aria-hidden="true" /></span>
                : <span className="mt-auto pt-2 text-xs text-muted-foreground">Acceso no habilitado</span>}
            </>
          );
          return (
            <li key={card.key} className={primaryCards.length % 2 && index === primaryCards.length - 1 ? 'max-lg:col-span-2' : undefined}>
              {!card.href ? <div className={caja}>{cuerpo}</div>
                : card.href.startsWith('#') ? <a href={card.href} className={cn(caja, viva)}>{cuerpo}</a>
                  : <Link to={card.href} className={cn(caja, viva)}>{cuerpo}</Link>}
            </li>
          );
        })}
      </ul>
      {organizationKind !== 'pyme' && hasCommerceActivity(data) ? (
        <div>
          <OperationsDisclosure label={resolveLabel(data, 'commerce_secondary_title', 'Actividad adicional')}>
            {ordersHref ? (
              <Button asChild variant="outline" size="sm">
                <Link to={ordersHref}>{resolveLabel(data, 'open_assisted_orders', 'Abrir pedidos asistidos')}</Link>
              </Button>
            ) : null}
            <CommerceOpsPanel data={data} />
          </OperationsDisclosure>
        </div>
      ) : null}
    </div>
  );
}

const aiOpsSourceLabel = (source?: string) => {
  const normalized = (source || '').toLowerCase();
  if (normalized === 'ticket') return 'Reclamo';
  if (normalized === 'order') return 'Pedido';
  if (normalized === 'survey') return 'Encuesta';
  return source || 'Operación';
};

const aiOpsReasonLabel = (reason: string) =>
  reason
    .replace(/_/g, ' ')
    .replace(/\bsla\b/i, 'SLA')
    .replace(/\bia\b/i, 'IA');

const providerLabel = (provider?: string) => {
  const normalized = (provider || '').toLowerCase();
  if (normalized === 'openai') return 'OpenAI';
  if (normalized === 'gemini') return 'Gemini';
  if (normalized === 'huggingface') return 'Hugging Face';
  if (normalized === 'ollama') return 'Ollama';
  if (normalized === 'cohere') return 'Cohere';
  if (normalized === 'docling') return 'Docling';
  return provider || 'Proveedor';
};

const providerRuntimeLabel = (provider: OperationsAIProviderStatusItem) => {
  const normalized = (provider.runtime_status || '').toLowerCase();
  if (normalized === 'live_verified') return 'verificado en vivo';
  if (normalized === 'configured_unverified') return 'configurado, sin verificar';
  if (normalized === 'not_configured') return 'sin configurar';
  if (provider.runtime_status) return provider.runtime_status.replace(/_/g, ' ');
  if (provider.configured || provider.installed || provider.enabled) return 'configurado';
  return 'sin configurar';
};

const providerReadinessLabel = (status: string) => {
  if (status === 'ready') return 'configuración disponible';
  if (status === 'warning') return 'revisión operativa';
  if (status === 'blocked') return 'bloqueado';
  if (status === 'loading') return 'leyendo configuración';
  return 'estado no verificado';
};

const openAICapabilityLabels: Record<OperationsOpenAICapabilityKey, string> = {
  chat_responses: 'Chat / Responses',
  vision: 'Visión',
  stt: 'Audio a texto (STT)',
  tts: 'Texto a voz (TTS)',
  realtime_voice: 'Realtime / llamadas',
};

const openAIReasonLabels: Record<string, string> = {
  openai_api_key_missing: 'Falta la credencial de OpenAI',
  openai_sdk_missing: 'Falta el SDK de OpenAI en el runtime',
  openai_not_in_provider_order: 'OpenAI no está habilitado en el orden de proveedores',
  websocket_client_missing: 'Falta el cliente WebSocket',
  flask_sock_missing: 'Falta el servidor WebSocket',
  twilio_request_auth_missing: 'Falta autenticar los webhooks de Twilio',
  voice_stream_signing_missing: 'Falta la firma segura de Media Streams',
  voice_stream_replay_store_missing: 'Falta Redis compartido para impedir replays',
  capability_live_verification_missing: 'Falta una prueba controlada de esta modalidad',
};

const openAICapabilityStatusLabel = (status: string) => {
  if (status === 'live_verified') return 'verificado en vivo';
  if (status === 'unverified') return 'configurado · sin verificar';
  return 'bloqueado';
};

const formatVerificationTimestamp = (value?: string | null) => {
  if (!value) return null;
  const parsed = new Date(value);
  if (
    Number.isNaN(parsed.getTime())
    || parsed.getTime() > Date.now() + 5 * 60 * 1000
    || parsed.getTime() < Date.now() - OPENAI_PROVIDER_VERIFICATION_MAX_AGE_MS
  ) return null;
  return parsed.toISOString().replace('T', ' ').replace('.000Z', ' UTC');
};

function OpenAISuiteReadinessPanel({
  suite,
  configurationScope,
}: {
  suite: OperationsOpenAISuiteReadiness;
  configurationScope?: string;
}) {
  const providerEvidenceAt = formatVerificationTimestamp(suite.provider_verification.live_verified_at);
  const providerVerified = suite.provider_verification.live_verified && Boolean(providerEvidenceAt);
  const capabilityEntries = Object.entries(suite.capabilities) as Array<[
    OperationsOpenAICapabilityKey,
    OperationsOpenAISuiteReadiness['capabilities'][OperationsOpenAICapabilityKey],
  ]>;

  return (
    <section
      aria-labelledby="openai-suite-readiness-title"
      data-testid="openai-suite-readiness"
      className="rounded-xl border border-primary/20 bg-primary/[0.04] p-3.5"
      style={{
        borderColor: 'color-mix(in srgb, var(--brand-accent-3, #06b6d4) 28%, transparent)',
        backgroundColor: 'color-mix(in srgb, var(--brand-accent-3, #06b6d4) 5%, transparent)',
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p id="openai-suite-readiness-title" className="text-sm font-semibold text-foreground">Suite OpenAI</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Configuración y evidencia se informan por separado. Una credencial presente no prueba que una modalidad funcione.
          </p>
          {configurationScope === 'platform_runtime' ? (
            <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-foreground">
              <span
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: 'var(--brand-accent-3, #06b6d4)' }}
                aria-hidden="true"
              />
              <span>
                Configuración compartida de la plataforma Chatboc; no es una credencial ni integración propia de este tenant. La vista sí respeta sus permisos tenant.
              </span>
            </p>
          ) : null}
        </div>
        <Badge variant={suite.status === 'blocked' ? 'destructive' : 'secondary'}>
          {suite.status === 'partially_verified'
            ? 'verificación parcial'
            : suite.status === 'unverified'
              ? 'sin verificar'
              : suite.status === 'live_verified'
                ? 'verificado en vivo'
                : 'bloqueado'}
        </Badge>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-border/70 bg-background/75 p-3">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Credencial</p>
          <p className="mt-1 text-sm font-semibold text-foreground">
            {suite.key_configured ? 'Configurada' : 'No configurada'}
          </p>
          <code className="mt-1 block text-[11px] text-muted-foreground">OPENAI_API_KEY</code>
        </div>
        <div className="rounded-lg border border-border/70 bg-background/75 p-3">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Evidencia del proveedor</p>
          <p className="mt-1 text-sm font-semibold text-foreground">
            {providerVerified ? 'Conectividad verificada' : 'Sin verificación fechada'}
          </p>
          {providerVerified ? (
            <time dateTime={suite.provider_verification.live_verified_at ?? undefined} className="mt-1 block text-[11px] text-muted-foreground">
              {providerEvidenceAt}
            </time>
          ) : (
            <p className="mt-1 text-[11px] text-muted-foreground">
              Registrar un smoke controlado en OPENAI_PROVIDER_LIVE_VERIFIED y OPENAI_PROVIDER_LIVE_VERIFIED_AT.
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 grid gap-2">
        {capabilityEntries.map(([key, capability]) => {
          const primaryReason = capability.reason_codes.find((reason) => reason !== 'capability_live_verification_missing');
          return (
            <div key={key} data-testid={`openai-capability-${key}`} className="rounded-lg border border-border/70 bg-background/75 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{openAICapabilityLabels[key]}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {capability.status === 'unverified'
                      ? 'Runtime configurado; falta una prueba controlada y específica.'
                      : capability.status === 'live_verified'
                        ? 'Prueba específica registrada con fecha.'
                        : openAIReasonLabels[primaryReason || ''] || 'Configuración incompleta.'}
                  </p>
                </div>
                <Badge variant={capability.status === 'blocked' ? 'destructive' : capability.status === 'live_verified' ? 'default' : 'outline'}>
                  {openAICapabilityStatusLabel(capability.status)}
                </Badge>
              </div>
              {capability.status === 'blocked' && capability.configuration_env.length ? (
                <p className="mt-2 break-words text-[11px] text-muted-foreground">
                  Revisar: {capability.configuration_env.join(' · ')}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function AIProviderStatusPanel({
  status,
  loading,
  error,
  refetch,
}: {
  status?: OperationsAIProviderStatusV1;
  loading?: boolean;
  error?: unknown;
  refetch: () => void;
}) {
  const readiness = status?.readiness;
  const providerEntries = Object.entries(status?.providers ?? {});
  const orderedProviderEntries = [
    ...(status?.llm_provider_order ?? [])
      .map((key) => providerEntries.find(([providerKey]) => providerKey === key))
      .filter((entry): entry is [string, OperationsAIProviderStatusItem] => Boolean(entry)),
    ...providerEntries.filter(([key]) => !(status?.llm_provider_order ?? []).includes(key)),
  ];
  const configuredProviders = providerEntries.filter(([, provider]) => provider.configured || provider.enabled || provider.installed).length;
  const advisoryOnly = asBoolean(status?.frontend_contract?.advisory_only) !== false;
  const warnings = readiness?.warnings ?? [];
  const selectedProvider = asString(status?.model_policy?.selected_provider);
  const primaryProvider = asString(status?.model_policy?.primary_provider);
  const fallbackProvider = providerEntries.find(([, provider]) => provider.fallback_behavior)?.[1];
  const statusText = readiness?.status || (error ? 'error' : loading ? 'loading' : 'unknown');

  return (
    <Card
      id="operations-ai-provider-status"
      data-testid="operations-ai-provider-status"
      className="overflow-hidden border-border/80 bg-card shadow-sm"
      style={{
        borderColor: 'color-mix(in srgb, var(--brand-accent-3, #06b6d4) 26%, hsl(var(--border)))',
        backgroundImage:
          'linear-gradient(135deg, hsl(var(--card)) 0%, color-mix(in srgb, var(--brand-accent-3, #06b6d4) 7%, hsl(var(--card))) 100%)',
      }}
    >
      <CardHeader className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-base">
              <Brain className="h-4 w-4" style={{ color: 'var(--brand-accent-3, #06b6d4)' }} aria-hidden="true" />
              IA operacional
            </CardTitle>
            <CardDescription>
              Estado seguro de proveedores para analytics, mapas, reclamos y automatización.
            </CardDescription>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={refetch} disabled={loading} aria-label={status?.frontend_contract?.labels?.refresh_ai_providers || 'Actualizar integraciones IA'} className="h-8 shrink-0">
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant={statusVariant(statusText)}>
            {error ? 'Estado IA no disponible' : providerReadinessLabel(statusText)}
          </Badge>
          <Badge variant={readiness?.chat_ready ? 'default' : 'outline'}>
            {readiness?.chat_ready
              ? 'chat verificado'
              : readiness?.chat_runtime_configured
                ? 'chat configurado · sin verificar'
                : 'chat sin runtime'}
          </Badge>
          <Badge variant={readiness?.specialized_ai_ready ? 'default' : 'outline'}>
            {readiness?.specialized_ai_ready
              ? 'IA especializada verificada'
              : readiness?.specialized_ai_runtime_configured
                ? 'IA especializada · sin verificar'
                : 'IA especializada no configurada'}
          </Badge>
          {advisoryOnly ? <Badge variant="secondary">solo lectura</Badge> : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-100">
            No pudimos leer el estado de proveedores. El tablero sigue operando con datos y fallback seguro.
          </div>
        ) : null}

        {!status && !error ? (
          <div className="rounded-lg border border-border/70 bg-muted/20 p-3 text-sm text-muted-foreground">
            {loading ? 'Verificando proveedores IA...' : 'Sin estado IA publicado todavia.'}
          </div>
        ) : null}

        {status ? (
          <>
            {status.openai_suite ? (
              <OpenAISuiteReadinessPanel
                suite={status.openai_suite}
                configurationScope={asString(status.frontend_contract?.configuration_scope)}
              />
            ) : (
              <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-sm text-amber-950 dark:text-amber-100">
                El backend todavía no publica readiness por modalidad para OpenAI. Estado no verificado.
              </div>
            )}

            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-border/70 bg-background/70 p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Proveedor</p>
                <p className="mt-1 text-sm font-semibold text-foreground">{providerLabel(primaryProvider || selectedProvider || status.llm_provider_order[0])}</p>
              </div>
              <div className="rounded-lg border border-border/70 bg-background/70 p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Modo</p>
                <p className="mt-1 text-sm font-semibold text-foreground">{providerLabel(selectedProvider) || statusText}</p>
              </div>
              <div className="rounded-lg border border-border/70 bg-background/70 p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Configurados</p>
                <p className="mt-1 text-sm font-semibold text-foreground">{configuredProviders} proveedores</p>
              </div>
            </div>

            {fallbackProvider?.fallback_behavior ? (
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-900 dark:text-emerald-100">
                Fallback local seguro: {String(fallbackProvider.fallback_behavior).replace(/_/g, ' ')}.
              </div>
            ) : null}

            {warnings.length ? (
              <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3">
                <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">Atención operativa</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {warnings.slice(0, 4).map((warning) => (
                    <span key={warning} className="rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {aiOpsReasonLabel(warning)}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="grid gap-2">
              {orderedProviderEntries.slice(0, 6).map(([key, provider]) => (
                <div key={key} className="flex items-start justify-between gap-3 rounded-lg border border-border/70 bg-background/70 p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{providerLabel(key)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{providerRuntimeLabel(provider)}</p>
                    {provider.last_failure?.reason_code ? (
                      <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                        {aiOpsReasonLabel(provider.last_failure.reason_code)}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                    {provider.live_verified ? <Badge variant="default">verificado</Badge> : provider.configured || provider.enabled || provider.installed ? <Badge variant="outline">configurado</Badge> : <Badge variant="outline">pendiente</Badge>}
                    {provider.quota_depleted ? <Badge variant="destructive">cuota</Badge> : null}
                    {provider.provider_order_enabled ? <Badge variant="secondary">orden</Badge> : null}
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

const commerceSourceLabel = (item: OperationsBucketItem) => {
  const raw = asString(item.label) ?? asString(item.key) ?? '';
  const labels: Record<string, string> = {
    PedidoConversacional: 'Pedidos asistidos',
    MarketOrder: 'Marketplace',
    PymePedido: 'WhatsApp y pedidos historicos',
    Order: 'Widget y checkout',
  };
  return labels[raw] ?? raw.replace(/([a-z])([A-Z])/g, '$1 $2');
};

function CommerceOpsPanel({ data }: { data: OperationsDashboardV1 }) {
  const commerce = data.commerce;
  const summary = commerce?.summary ?? {};
  const totalOrders = readNumber(summary.orders);
  const assistedOrders = readNumber(data.summary.assisted_orders, summary.assisted_orders);
  const reviewCount = readNumber(data.summary.orders_needing_review, summary.orders_needing_review);
  const unmatchedItems = readNumber(data.summary.unmatched_order_items, summary.unmatched_items);
  const sourceRecords = readNumber(summary.source_records, totalOrders);
  const deduplicatedMirrors = readNumber(summary.deduplicated_mirrors, 0);
  const totalMonetary = readNumber(summary.total_monetary);
  const currency = asString(summary.currency) ?? 'ARS';
  const currencyCount = readNumber(summary.currencies, 0) ?? 0;
  const reviewItems = commerce?.review_items ?? [];
  const origins = commerce?.by_origin ?? [];
  const sourceModels = commerce?.by_source_model ?? [];
  const requestKinds = commerce?.by_request_kind ?? [];
  const currencyTotals = commerce?.totals_by_currency ?? [];
  const hasSignal =
    (totalOrders ?? 0) > 0 ||
    (assistedOrders ?? 0) > 0 ||
    (reviewCount ?? 0) > 0 ||
    reviewItems.length > 0 ||
    origins.length > 0 ||
    sourceModels.length > 0;

  return (
    <Card id="operations-commerce" data-testid="operations-commerce" className="overflow-hidden border-primary/15 bg-gradient-to-br from-card via-card to-emerald-500/5">
      <CardHeader className="space-y-3">
        <div className="flex flex-col gap-3">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShoppingCart className="h-4 w-4 text-primary" />
              {resolveLabel(data, 'commerce', 'Pedidos y ventas')}
            </CardTitle>
            <CardDescription>
              {resolveLabel(data, 'commerce_description', 'Actividad publicada de pedidos, importes y pendientes de revisión.')}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {deduplicatedMirrors ? (
              <Badge variant="outline">
                {formatNumber(deduplicatedMirrors)} {deduplicatedMirrors === 1 ? 'espejo unificado' : 'espejos unificados'}
              </Badge>
            ) : null}
            <Badge variant={reviewCount ? 'secondary' : 'outline'}>
              {reviewCount ? `${formatNumber(reviewCount)} a revisar` : 'sin cola critica'}
            </Badge>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Pedidos</p>
            <p className="mt-1 text-lg font-semibold">{formatNumber(totalOrders)}</p>
            <p className="text-[11px] text-muted-foreground">{formatNumber(sourceRecords)} registros fuente</p>
          </div>
          <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Ventas</p>
            <p className="mt-1 text-lg font-semibold">
              {currencyCount > 1 ? `${formatNumber(currencyCount)} monedas` : formatCurrency(totalMonetary, currency)}
            </p>
            <p className="text-[11px] text-muted-foreground">importe del periodo</p>
          </div>
          <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Asistidos</p>
            <p className="mt-1 text-lg font-semibold">{formatNumber(assistedOrders)}</p>
          </div>
          <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">A revisar</p>
            <p className="mt-1 text-lg font-semibold">{formatNumber(reviewCount)}</p>
            <p className="text-[11px] text-muted-foreground">{formatNumber(unmatchedItems)} items sin resolver</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {!hasSignal ? (
          <div className="rounded-lg border border-dashed border-border bg-muted/20 p-3">
            <p className="text-sm font-semibold text-foreground">Sin pedidos ni ventas en este periodo</p>
            <p className="mt-1 text-sm leading-5 text-muted-foreground">
              Los pedidos de WhatsApp, widget, marketplace e integraciones aparecen aca con estado, origen y trazabilidad.
            </p>
          </div>
        ) : null}

        {reviewItems.length ? (
          <div className="space-y-2">
            {reviewItems.slice(0, 4).map((item, index) => {
              const href = asString(item.frontend_path) ?? asString(item.href) ?? asString(item.route);
              const title = asString(item.title) ?? asString(item.label) ?? `Pedido asistido ${index + 1}`;
              return (
                <div key={item.id || title} className="rounded-lg border border-border/70 bg-background/70 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant={priorityVariant(asString(item.priority))}>{priorityLabel(asString(item.priority))}</Badge>
                        {item.origin ? <Badge variant="outline">{String(item.origin)}</Badge> : null}
                      </div>
                      <p className="mt-2 text-sm font-semibold leading-5 text-foreground">{title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatNumber(item.detected)} detectados · {formatNumber(item.matched)} resueltos · {formatNumber(item.unmatched)} sin resolver
                      </p>
                    </div>
                    {href ? (
                      <Button asChild size="sm" variant="secondary" className="h-8 shrink-0 px-3">
                        {isExternalHref(href) ? (
                          <a href={href} target="_blank" rel="noreferrer">
                            <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                            Revisar
                          </a>
                        ) : (
                          <Link to={href}>
                            <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                            Revisar
                          </Link>
                        )}
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {origins.length || requestKinds.length || sourceModels.length ? (
          <div className="grid gap-2 text-xs">
            <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
              <p className="font-semibold uppercase tracking-[0.14em] text-muted-foreground">Origen</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {origins.slice(0, 4).map((item, index) => (
                  <Badge key={bucketItemKey(item, index)} variant="outline">
                    {itemLabel(item)} {formatNumber(itemValue(item))}
                  </Badge>
                ))}
              </div>
            </div>
            <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
              <p className="font-semibold uppercase tracking-[0.14em] text-muted-foreground">Tipo</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {requestKinds.slice(0, 4).map((item, index) => (
                  <Badge key={bucketItemKey(item, index)} variant="outline">
                    {itemLabel(item)} {formatNumber(itemValue(item))}
                  </Badge>
                ))}
              </div>
            </div>
            <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
              <p className="font-semibold uppercase tracking-[0.14em] text-muted-foreground">Fuentes</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {sourceModels.slice(0, 4).map((item, index) => (
                  <Badge key={bucketItemKey(item, index)} variant="outline">
                    {commerceSourceLabel(item)} {formatNumber(itemValue(item))}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {currencyTotals.length > 1 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-background/70 p-3 text-xs">
            <span className="font-semibold uppercase tracking-[0.14em] text-muted-foreground">Ventas por moneda</span>
            {currencyTotals.slice(0, 4).map((item, index) => {
              const itemCurrency = asString(item.currency) ?? asString(item.key) ?? 'ARS';
              return (
                <Badge key={bucketItemKey(item, index)} variant="secondary">
                  {formatCurrency(item.amount, itemCurrency)} · {formatNumber(item.count)} pedidos
                </Badge>
              );
            })}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function AIOpsQueuePanel({
  queue,
  loading,
  error,
  refetch,
}: {
  queue?: OperationsAIOpsQueueV1;
  loading?: boolean;
  error?: unknown;
  refetch: () => void;
}) {
  const items = queue?.items ?? [];
  const summary = queue?.summary ?? {};
  const enabled = queue?.enabled !== false;
  const total = readNumber(summary.total) ?? items.length;
  const high = readNumber(summary.high) ?? 0;
  const agentName = queue?.agent_display_name || 'Valeria IA-Analytics';
  return (
    <Card id="operations-ai-queue" data-testid="operations-ai-queue" className="overflow-hidden border-primary/15 bg-gradient-to-br from-card via-card to-primary/5">
      <CardHeader className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-primary" />
              Para mirar primero
            </CardTitle>
            <CardDescription>
              Reclamos, pedidos y encuestas ordenados por urgencia. Ver esta lista no cambia ningún caso.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refetch}
            disabled={loading}
            aria-label="Actualizar cola IA operativa"
            title="Actualizar cola IA operativa"
            className="h-9 min-w-[36px] shrink-0"
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} aria-hidden="true" />
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant={enabled ? 'default' : 'outline'}>
            {enabled ? `${formatNumber(total)} ${total === 1 ? 'caso' : 'casos'}` : 'apagada'}
          </Badge>
          {high ? <Badge variant="destructive">{formatNumber(high)} {high === 1 ? 'urgente' : 'urgentes'}</Badge> : null}
          <Badge variant="outline">{agentName}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <div className="rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive">
            No se pudo cargar la cola IA. El tablero principal sigue disponible.
          </div>
        ) : null}

        {!enabled ? (
          <div className="rounded-lg border border-dashed border-border bg-muted/20 p-3">
            <p className="text-sm font-semibold text-foreground">Listo para activar por flag</p>
            <p className="mt-1 text-sm leading-5 text-muted-foreground">
              El backend ya publica el contrato; cuando se habilite, esta bandeja muestra prioridades reales sin cambiar estados automáticamente.
            </p>
          </div>
        ) : null}

        {enabled && !items.length && !error ? (
          <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
            <p className="text-sm font-semibold text-foreground">Sin trabajo crítico sugerido</p>
            <p className="mt-1 text-sm leading-5 text-muted-foreground">
              No hay pedidos, reclamos o encuestas que requieran intervención prioritaria en este periodo.
            </p>
          </div>
        ) : null}

        {items.slice(0, 5).map((item) => (
          <AIOpsQueueItemCard key={item.id || `${item.source}-${item.record_id}`} item={item} />
        ))}
      </CardContent>
    </Card>
  );
}

function AIOpsQueueItemCard({ item }: { item: OperationsAIOpsQueueItem }) {
  const action = item.recommended_action;
  const actionLabel = action?.label || action?.title;
  const uiHref = aiOpsActionHref(item);
  const signals = item.signals ?? {};
  const reasonCodes = item.reason_codes ?? [];
  const signalPairs = Object.entries(signals)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .slice(0, 3);

  return (
    <div className="rounded-lg border border-border/70 bg-background/70 p-3 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">{aiOpsSourceLabel(item.source)}</Badge>
            <Badge variant={priorityVariant(item.priority)}>{priorityLabel(item.priority)}</Badge>
          </div>
          <p className="mt-2 text-sm font-semibold leading-5 text-foreground">
            {item.title || 'Operación requiere revisión'}
          </p>
        </div>
        {actionLabel && uiHref ? (
          <Button asChild size="sm" variant="secondary" className="h-8 shrink-0 px-3">
            {isExternalHref(uiHref) ? (
              <a href={uiHref} target="_blank" rel="noreferrer">
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                {actionLabel}
              </a>
            ) : (
              <Link to={uiHref}>
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                {actionLabel}
              </Link>
            )}
          </Button>
        ) : actionLabel ? (
          <Badge variant="secondary" className="shrink-0">
            {actionLabel}
          </Badge>
        ) : null}
      </div>
      {reasonCodes.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {reasonCodes.slice(0, 4).map((reason) => (
            <span key={reason} className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              {aiOpsReasonLabel(reason)}
            </span>
          ))}
        </div>
      ) : null}
      {signalPairs.length ? (
        <dl className="mt-3 grid grid-cols-1 gap-1.5 text-xs text-muted-foreground sm:grid-cols-3">
          {signalPairs.map(([key, value]) => (
            <div key={key} className="min-w-0 rounded-md bg-muted/40 px-2 py-1">
              <dt className="truncate uppercase tracking-[0.12em]">{aiOpsReasonLabel(key)}</dt>
              <dd className="truncate font-semibold text-foreground">{String(value)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

function AIBriefBanner({ brief }: { brief: OperationsAIBriefV1 }) {
  const severity = brief.severity || brief.risk_level || 'low';
  const topAction = brief.top_action;
  const focusItems = brief.focus_items ?? [];
  const modelPolicy = brief.model_policy ?? {};
  const providerOrder = Array.isArray(modelPolicy.provider_order)
    ? modelPolicy.provider_order.map((item) => String(item || '').trim()).filter(Boolean).join(' -> ')
    : '';
  const primaryProvider = asString(modelPolicy.primary_provider);
  const hfMode = asString(brief.signals?.hf_mode);
  const hfConfigured = brief.signals?.hf_configured === true;

  return (
    <div className="overflow-hidden rounded-xl border border-primary/15 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 text-white shadow-sm">
      <div className="grid gap-0 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 text-white">
              <Brain className="h-5 w-5" aria-hidden="true" />
            </span>
            <Badge variant={priorityVariant(severity)} className={priorityVariant(severity) === 'outline' ? 'border-white/40 text-white' : undefined}>Prioridad {priorityLabel(severity)}</Badge>
            {brief.dominant_intent_label ? <Badge variant="outline" className="border-white/20 text-white">{brief.dominant_intent_label}</Badge> : null}
            {brief.sentiment ? <Badge variant="outline" className="border-white/20 text-white">sentimiento {brief.sentiment}</Badge> : null}
          </div>
          <div>
            <h3 className="text-xl font-semibold tracking-tight">{brief.headline || 'Brief operativo IA'}</h3>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-200">
              {brief.narrative || 'El sistema consolido tickets, encuestas, WhatsApp, equipo y mapa para sugerir la proxima accion.'}
            </p>
          </div>
          {topAction ? (
            <div className="rounded-lg border border-white/10 bg-white/5 p-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-300">Siguiente acción</p>
              <p className="mt-1 text-sm font-semibold">{topAction.title || topAction.id || 'Revisar accion recomendada'}</p>
              {topAction.description ? <p className="mt-1 text-sm text-slate-300">{topAction.description}</p> : null}
            </div>
          ) : null}
        </div>
        <div className="border-t border-white/10 bg-white/5 p-5 lg:border-l lg:border-t-0">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-300">Foco del momento</p>
          <div className="mt-3 grid gap-2">
            {focusItems.slice(0, 5).map((item, index) => (
              <div key={item.id || item.key || item.label || index} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-slate-950/40 px-3 py-2">
                <span className="min-w-0 truncate text-sm">{item.label || item.title || item.key || 'Foco operativo'}</span>
                <span className="shrink-0 text-sm font-semibold">{formatNumber(item.value ?? item.count ?? item.total)}</span>
              </div>
            ))}
          </div>
          {primaryProvider || providerOrder || hfMode || hfConfigured ? <details className="operations-secondary-details mt-4 text-xs text-slate-300">
            <summary className="cursor-pointer font-semibold">{brief.frontend_contract?.labels?.ai_technical_details || 'Detalles de la lectura IA'}</summary>
          <div className="mt-2 flex flex-wrap gap-2">
            {primaryProvider ? <span className="rounded-full border border-white/10 px-2 py-1">IA {primaryProvider}</span> : null}
            {providerOrder ? <span className="rounded-full border border-white/10 px-2 py-1">{providerOrder}</span> : null}
            {hfMode ? <span className="rounded-full border border-white/10 px-2 py-1">HF {hfMode}</span> : null}
            {hfConfigured ? <span className="rounded-full border border-emerald-400/30 px-2 py-1 text-emerald-200">HF activo</span> : null}
          </div>
          </details> : null}
        </div>
      </div>
    </div>
  );
}

function FreshnessBanner({ freshness }: { freshness: OperationsFreshnessV1 }) {
  const staleOrEmpty = freshness.sources.filter((source) => {
    const normalized = (source.status || '').toLowerCase();
    return normalized === 'stale' || normalized === 'empty' || normalized === 'degraded';
  });
  const summary = freshness.summary ?? {};
  const latestAt = asString(summary.latest_at);

  return (
    <div className="rounded-lg border bg-muted/20 px-3 py-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          <DatabaseZap className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium">Estado de datos</p>
              {freshness.status ? <Badge variant={statusVariant(freshness.status)}>{statusLabel(freshness.status)}</Badge> : null}
            </div>
            <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
              <span>{formatNumber(summary.fresh_sources)} fuentes al día</span>
              <span>{formatNumber(summary.stale_sources)} por revisar</span>
              <span>{formatNumber(summary.empty_sources)} sin actividad</span>
              {latestAt ? <span>ultimo dato {latestAt}</span> : null}
            </div>
          </div>
        </div>
        {staleOrEmpty.length ? (
          <div className="flex max-w-full flex-wrap gap-2">
            {staleOrEmpty.slice(0, 5).map((source) => (
              <FreshnessSourceChip key={source.key || source.label || source.reason_code} source={source} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function FreshnessSourceChip({ source }: { source: OperationsFreshnessSource }) {
  const label = source.label || source.key || 'fuente';
  const action = source.recommended_action;
  const actionLabel = action?.title;

  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border bg-background px-2.5 py-1 text-xs">
      <span className="shrink-0 font-medium">{label}</span>
      {source.status ? <span className="text-muted-foreground">{statusLabel(source.status)}</span> : null}
      {actionLabel ? (
        <span className="shrink-0 text-muted-foreground">{actionLabel}</span>
      ) : null}
    </span>
  );
}

function KpiGrid({
  data,
  heatmap,
  alertsCount,
}: {
  data: OperationsDashboardV1;
  heatmap?: OperationsHeatmapV1;
  alertsCount: number;
}) {
  const ticketsSummary = data.tickets?.summary ?? {};
  const surveysSummary = data.surveys?.summary ?? {};
  const chatsSummary = data.chats?.summary ?? {};
  const commerceSummary = data.commerce?.summary ?? {};
  const employeesSummary = data.employees?.summary ?? {};
  const heatmapSummary = heatmap?.summary ?? {};

  const metrics = [
    {
      key: 'open_tickets',
      label: resolveLabel(data, 'open_tickets', 'Reclamos abiertos'),
      value: readNumber(data.summary.open_tickets, ticketsSummary.open_tickets, ticketsSummary.open, ticketsSummary.abiertos),
      icon: Ticket,
    },
    {
      key: 'overdue_tickets',
      label: resolveLabel(data, 'overdue_tickets', 'Reclamos vencidos'),
      value: readNumber(data.summary.overdue_tickets, ticketsSummary.overdue_tickets, ticketsSummary.overdue, ticketsSummary.vencidos),
      icon: AlertTriangle,
    },
    {
      key: 'survey_responses',
      label: resolveLabel(data, 'survey_responses', 'Respuestas'),
      value: readNumber(data.summary.survey_responses, surveysSummary.responses, surveysSummary.respuestas),
      icon: BarChart3,
    },
    {
      key: 'live_votes',
      label: resolveLabel(data, 'live_votes', 'Votos en vivo'),
      value: readNumber(data.summary.live_votes, surveysSummary.votaciones_live, surveysSummary.live_votes),
      icon: Activity,
    },
    {
      key: 'whatsapp_messages',
      label: resolveLabel(data, 'whatsapp_messages', 'WhatsApp'),
      value: readNumber(data.summary.whatsapp_messages, chatsSummary.whatsapp_messages),
      icon: Bell,
    },
    {
      key: 'assisted_orders',
      label: resolveLabel(data, 'assisted_orders', 'Pedidos asistidos'),
      value: readNumber(data.summary.assisted_orders, commerceSummary.assisted_orders),
      icon: ShoppingCart,
    },
    {
      key: 'orders_needing_review',
      label: resolveLabel(data, 'orders_needing_review', 'Pedidos a revisar'),
      value: readNumber(data.summary.orders_needing_review, commerceSummary.orders_needing_review),
      icon: AlertTriangle,
    },
    {
      key: 'employees',
      label: resolveLabel(data, 'employees', 'Equipo'),
      value: readNumber(data.summary.employees, employeesSummary.employees, employeesSummary.total, data.employees?.items?.length),
      icon: Users,
    },
    {
      key: 'map_points',
      label: resolveLabel(data, 'map_points', 'Puntos en mapa'),
      value: readNumber(data.summary.map_points, heatmapSummary.points, heatmap?.points.length),
      icon: MapPin,
    },
    {
      key: 'alerts',
      label: resolveLabel(data, 'alerts', 'Alertas'),
      value: readNumber(data.summary.alerts, alertsCount),
      icon: AlertTriangle,
    },
  ];

  return (
    <OperationsDisclosure label="Ver indicadores detallados">
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-5">
      {metrics.map((metric) => {
        const Icon = metric.icon;
        return (
          <div key={metric.key} className="rounded-xl border border-border/70 bg-background p-3">
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span className="min-w-0">{metric.label}</span></p>
            <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-foreground">{formatNumber(metric.value)}</p>
          </div>
        );
      })}
      </div>
    </OperationsDisclosure>
  );
}

function TrendsPanel({ data }: { data: OperationsDashboardV1 }) {
  const trends = data.trends?.items ?? [];
  // Two zeros say nothing: only what moved, now or before, is compared.
  const moved = trends.filter((trend) => (readNumber(trend.current) ?? 0) !== 0 || (readNumber(trend.previous) ?? 0) !== 0).slice(0, 8);
  if (!moved.length) return null;

  return (
    <section aria-labelledby="operations-trends-title" className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
      <h3 id="operations-trends-title" className="text-lg font-semibold">{resolveLabel(data, 'trends', 'Comparado con el período anterior')}</h3>
      <ul className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {moved.map((trend, index) => {
          const now = readNumber(trend.current) ?? 0;
          const before = readNumber(trend.previous) ?? 0;
          const Flecha = now > before ? TrendingUp : now < before ? TrendingDown : Minus;
          const top = Math.max(now, before, 1);
          return (
            <li key={trend.id || trend.key || index} className="rounded-xl border border-border/70 bg-background p-3">
              <p className="text-sm font-semibold">{trendLabel(trend)}</p>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-2"><span className="text-2xl font-bold tabular-nums">{formatNumber(now)}</span>
                <span className="inline-flex items-center gap-1 text-sm text-muted-foreground"><Flecha className="h-4 w-4" aria-hidden="true" />antes {formatNumber(before)}</span></p>
              <span aria-hidden="true" className="mt-2 grid gap-1">
                <span className="h-1.5 rounded-full bg-primary" style={{ width: `${(now / top) * 100}%` }} />
                <span className="h-1.5 rounded-full bg-muted-foreground/40" style={{ width: `${(before / top) * 100}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TicketBreakdowns({ data }: { data: OperationsDashboardV1 }) {
  const panelId = useId();
  const [elegido, setElegido] = useState<string | null>(null);
  const groups = [
    { key: 'by_category', solapa: 'Tema', title: resolveLabel(data, 'tickets_by_category', 'Reclamos por categoría'), items: data.tickets?.by_category },
    { key: 'by_channel', solapa: 'Canal', title: resolveLabel(data, 'tickets_by_channel', 'Reclamos por canal'), items: data.tickets?.by_channel },
    { key: 'by_status', solapa: 'Estado', title: resolveLabel(data, 'tickets_by_status', 'Reclamos por estado'), items: data.tickets?.by_status },
    { key: 'by_priority', solapa: 'Prioridad', title: resolveLabel(data, 'tickets_by_priority', 'Reclamos por prioridad'), items: data.tickets?.by_priority },
  ].filter((group) => hasItems(group.items));

  if (!groups.length) return null;
  const group = groups.find((item) => item.key === elegido) ?? groups[0];

  return (
    <section aria-label="Cómo se reparten los casos" className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">Cómo se reparten</h3>
        {groups.length > 1 ? <SolapasPanel nombre="Repartir los casos por" variante="secundaria" panelId={panelId} activa={group.key} onCambiar={setElegido}
          solapas={groups.map((item) => ({ id: item.key, label: item.solapa }))} /> : null}
      </div>
      <div {...(groups.length > 1 ? { id: panelId, role: 'tabpanel', 'aria-labelledby': idSolapa(panelId, group.key, 'secundaria') } : {})} className="mt-2">
        <TicketBreakdownCard
          key={group.key}
          title={group.title}
          rows={(group.items ?? []).map((item, index) => {
            const count = readNumber(item.count, item.value, item.total, item.current);
            return {
              id: bucketItemKey(item, index),
              label: group.key === 'by_status' ? formatTicketStatusLabel(itemLabel(item)) : sentence(itemLabel(item)),
              count: count !== undefined && Number.isSafeInteger(count) && count >= 0 ? count : undefined,
            };
          })}
        />
      </div>
    </section>
  );
}

const canReceiveSurveyResponses = (monitor: OperationsBucketItem, tenantSlug: string): boolean => {
  const access = isRecord(monitor.public_access) ? monitor.public_access : null;
  return isTerritorialTenantScopeCompatible(monitor, tenantSlug)
    && monitor.accepts_responses === true
    && monitor.can_share === true
    && access?.contract_version === 'surveys.public_access.v1'
    && access.allowed === true
    && ['collecting', 'live_voting'].includes(asString(monitor.phase) ?? '')
    && ['publicada', 'published'].includes(asString(monitor.status) ?? '');
};

const surveyMonitorStateLabel = (monitor: OperationsBucketItem, receiving: boolean): string => {
  const phase = asString(monitor.phase);
  const status = asString(monitor.status);
  if (phase === 'closed' || ['cerrada', 'closed'].includes(status ?? '')) return 'Participación finalizada';
  if (phase === 'archived' || ['archivada', 'archived'].includes(status ?? '')) return 'Archivada';
  if (phase === 'draft' || ['borrador', 'draft'].includes(status ?? '')) return 'Borrador';
  if (phase === 'scheduled') return 'Programada';
  if (phase === 'window_ended') return 'Participación finalizada';
  if (receiving) return phase === 'live_voting' ? 'Recibiendo votos' : 'Recibiendo respuestas';
  return 'Participación pendiente de habilitación';
};

const surveyPrivateAnalyticsHref = (monitor: OperationsBucketItem, tenantSlug: string): string | undefined => {
  const href = asString(monitor.admin_url);
  const id = typeof monitor.id === 'number' ? String(monitor.id) : asString(monitor.id);
  if (!href || !id || !/^[1-9]\d*$/.test(id) || !isTerritorialTenantScopeCompatible(monitor, tenantSlug)) return undefined;
  if (!href.startsWith(`/admin/encuestas/${id}/analytics`) || /[\\\u0000-\u0020]/.test(href)) return undefined;
  const url = new URL(href, 'https://private.invalid');
  if (url.pathname !== `/admin/encuestas/${id}/analytics`) return undefined;
  if (['tenant', 'tenant_slug', 'tenantSlug'].some((key) => url.searchParams.getAll(key).some((value) => value !== tenantSlug))) return undefined;
  return appendInternalQueryParam(href, 'tenant', tenantSlug);
};

function SurveyLiveControlRoom({ data, tenantSlug }: { data: OperationsDashboardV1; tenantSlug: string }) {
  const room = data.surveys?.live_control_room;
  if (!room || room.enabled === false) return null;

  const monitors = Array.isArray(room.monitors) ? room.monitors : [];
  const summary = room.summary ?? {};
  const realtime = isRecord(room.realtime) ? room.realtime : {};
  const scopeMatches = operationsEventMatchesTenant(data, tenantSlug);
  const receivingMonitors = scopeMatches ? monitors.filter((monitor) => canReceiveSurveyResponses(monitor, tenantSlug)) : [];
  const acceptingResponses = readNumber(summary.accepting_responses);
  const configuredMonitors = readNumber(summary.configured_monitors);
  const actions = (Array.isArray(room.actions) ? room.actions : []).filter((action) =>
    ['open_surveys_admin', 'open_operations_heatmap'].includes(action.id ?? '')
      || receivingMonitors.length > 0,
  );
  const refreshSeconds = readNumber(realtime.refresh_seconds);
  const channels = Array.isArray(summary.channels) ? (summary.channels as OperationsBucketItem[]) : [];

  return (
    <Card data-testid="operations-survey-control-room" className="overflow-hidden border-primary/20">
      <CardHeader className="border-b bg-primary/5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Activity className="h-5 w-5 text-primary" />
              Control de votaciones
            </CardTitle>
            <CardDescription>
              Recepción habilitada, instrumentos configurados y resultados del periodo.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={acceptingResponses ? 'default' : 'secondary'}>
              {acceptingResponses === undefined ? 'Recepción no informada' : acceptingResponses > 0 ? 'Recepción habilitada' : 'Sin recepción pública habilitada'}
            </Badge>
            {refreshSeconds !== undefined ? <Badge variant="outline">refresh {formatNumber(refreshSeconds)}s</Badge> : null}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-lg border bg-background p-3">
            <p className="text-xs text-muted-foreground">Habilitadas para participar</p>
            <p className="text-2xl font-semibold">{acceptingResponses === undefined ? 'No informadas' : formatNumber(acceptingResponses)}</p>
          </div>
          <div className="rounded-lg border bg-background p-3">
            <p className="text-xs text-muted-foreground">Votaciones configuradas</p>
            <p className="text-2xl font-semibold">{configuredMonitors === undefined ? 'No informadas' : formatNumber(configuredMonitors)}</p>
          </div>
          <div className="rounded-lg border bg-background p-3">
            <p className="text-xs text-muted-foreground">Respuestas</p>
            <p className="text-2xl font-semibold">{formatNumber(summary.responses)}</p>
          </div>
          <div className="rounded-lg border bg-background p-3">
            <p className="text-xs text-muted-foreground">Cobertura mapa</p>
            <p className="text-2xl font-semibold">{formatNumber(summary.geo_coverage_rate, '%')}</p>
          </div>
        </div>

        {monitors.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {monitors.slice(0, 4).map((monitor, index) => {
              const responses = readNumber(monitor.responses, monitor.value, monitor.count);
              const geoCoverage = readNumber(monitor.geo_coverage_rate);
              const receiving = scopeMatches && canReceiveSurveyResponses(monitor, tenantSlug);
              const liveResults = receiving && monitor.show_live_results === true ? asString(monitor.live_results_endpoint) : undefined;
              const publicUrl = receiving ? asString(monitor.public_url) : undefined;
              const adminUrl = scopeMatches ? surveyPrivateAnalyticsHref(monitor, tenantSlug) : undefined;
              return (
                <div key={String(monitor.id ?? monitor.slug ?? index)} className="rounded-xl border bg-muted/20 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">{itemLabel(monitor)}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {asString(monitor.slug) ?? 'encuesta'} · {statusLabel(asString(monitor.status))}
                      </p>
                    </div>
                    <Badge variant={receiving ? 'default' : 'secondary'}>
                      {surveyMonitorStateLabel(monitor, receiving)}
                    </Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <MetricMini label="Votos" value={formatNumber(responses)} />
                    <MetricMini label="Mapa" value={geoCoverage !== undefined ? formatNumber(geoCoverage, '%') : '--'} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {publicUrl ? (
                      <Button asChild size="sm" variant="outline">
                        <a href={publicUrl}>Abrir pública</a>
                      </Button>
                    ) : null}
                    {liveResults ? (
                      <Button asChild size="sm" variant="outline">
                        <a href={liveResults}>Resultados API</a>
                      </Button>
                    ) : null}
                    {adminUrl ? (
                      <Button asChild size="sm">
                        <a href={adminUrl}>Analítica</a>
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <ViewState status="empty" description="No hay votaciones configuradas para este periodo." className="min-h-[140px]" />
        )}

        {channels.length || actions.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {channels.length ? <MiniList title="Canales de participación" items={channels} /> : null}
            {actions.length ? (
              <div className="rounded-lg border bg-background p-3">
                <p className="text-sm font-medium">Acciones operativas</p>
                <div className="mt-3 space-y-2">
                  {actions.slice(0, 4).map((action, index) => (
                    <div key={action.id || action.title || index} className="flex items-start justify-between gap-3 rounded-md border bg-muted/20 px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{action.title || action.label || action.id}</p>
                        {action.endpoint ? <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">{action.endpoint}</p> : null}
                      </div>
                      {action.template_id ? <Badge variant="outline">{String(action.template_id)}</Badge> : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function EngagementPanel({ data, tenantSlug }: { data: OperationsDashboardV1; tenantSlug: string }) {
  const surveyItems = data.surveys?.items ?? [];
  const liveItems = Array.isArray(data.surveys?.live_items)
    ? (data.surveys?.live_items as OperationsBucketItem[])
    : [];
  const channelItems = data.chats?.by_channel ?? [];
  const liveChatItems = data.live_chat?.items ?? [];
  const surveyRows = [...liveItems, ...surveyItems].slice(0, 8);
  const channelRows = [...channelItems, ...liveChatItems].slice(0, 8);
  // «0 personas activas» is not activity: with nothing else, the part says plainly that there was none.
  const someoneThere = (readNumber(data.live_chat?.active_viewers) ?? 0) > 0;
  const hasDetails = Boolean(surveyRows.length || channelRows.length || someoneThere);
  const hasSignal = surveyItems.length || liveItems.length || channelItems.length || liveChatItems.length || someoneThere || Boolean(data.surveys?.live_control_room?.enabled);

  if (!hasSignal) return <div id="operations-engagement"><ViewState status="empty" title="Sin encuestas ni conversaciones en este período" description="Cuando haya respuestas o mensajes, los vas a ver acá." /></div>;

  return (
    <div id={hasDetails ? undefined : 'operations-engagement'} className="space-y-4">
      <SurveyLiveControlRoom data={data} tenantSlug={tenantSlug} />
      {hasDetails ? (
      <OperationsDisclosure id="operations-engagement" label={resolveLabel(data, 'engagement_details', 'Detalle de participación y canales')} abierta={!data.surveys?.live_control_room?.enabled && !liveItems.length}>
      <div className="grid gap-4 lg:grid-cols-2">
        {surveyRows.length ? (
          <BreakdownCard title={resolveLabel(data, 'surveys', 'Encuestas y votaciones')} items={surveyRows} />
        ) : null}
        {channelRows.length || data.live_chat?.active_viewers !== undefined ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">{resolveLabel(data, 'channels', 'Canales y live chat')}</CardTitle>
              <CardDescription>
                {data.live_chat?.active_viewers !== undefined
                  ? `${formatNumber(data.live_chat.active_viewers)} personas activas`
                  : 'Conversaciones y participación del periodo'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {channelRows.length ? (
                channelRows.map((item, index) => (
                  <BreakdownRow key={item.id || item.key || index} item={item} />
                ))
              ) : (
                <ViewState status="empty" description="Sin actividad de canales para este periodo." className="min-h-[120px]" />
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>
      </OperationsDisclosure>
      ) : null}
    </div>
  );
}

function EmployeePanel({ data, tenantSlug }: { data: OperationsDashboardV1; tenantSlug: string }) {
  const employees = data.employees?.items ?? [];
  const uncoveredCategories = data.employees?.coverage?.uncovered_categories ?? [];
  const uncoveredChannels = data.employees?.coverage?.uncovered_channels ?? [];
  const coverageRate = readNumber(data.employees?.summary?.coverage_rate);
  const teamHref = hrefDePendiente('/perfil?tab=empleados', tenantSlug);

  if (!employees.length && !uncoveredCategories.length && !uncoveredChannels.length && coverageRate === undefined) {
    return <ViewState status="empty" title="Todavía no hay datos del equipo" description="Cuando cargues a las personas que atienden, vas a ver quién cubre cada tema." />;
  }

  return (
    <section aria-labelledby="operations-team-title" className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <h3 id="operations-team-title" className="text-lg font-semibold">{resolveLabel(data, 'employees', 'Quién atiende cada tema')}</h3>
          {coverageRate !== undefined ? (
            <div className="mt-2 flex max-w-md items-center gap-3">
              <span aria-hidden="true" className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted"><span className={cn('block h-full rounded-full', coverageRate >= 80 ? 'bg-emerald-500' : coverageRate >= 40 ? 'bg-amber-500' : 'bg-red-500')} style={{ width: `${Math.max(0, Math.min(100, coverageRate))}%` }} /></span>
              <span className="text-sm"><strong className="tabular-nums">{formatNumber(coverageRate, '%')}</strong> de los temas con alguien a cargo</span>
            </div>
          ) : null}
        </div>
        {teamHref ? <Button asChild className="min-h-11 shrink-0"><Link to={teamHref}>{employees.length ? 'Ver el equipo' : 'Cargar el equipo'}<ChevronRight className="h-4 w-4" aria-hidden="true" /></Link></Button> : null}
      </div>
      <div className={cn('mt-4 grid gap-4', employees.length && 'lg:grid-cols-2')}>
        {employees.length ? (
          <div className="space-y-2">
            {employees.slice(0, 6).map((item, index) => (
              <BreakdownRow key={item.id || item.key || index} item={item} />
            ))}
          </div>
        ) : null}
        <div className={cn('grid content-start gap-3', !employees.length && 'sm:grid-cols-2')}>
          <SinCubrir title={resolveLabel(data, 'uncovered_categories', 'Temas sin nadie a cargo')} items={uncoveredCategories} />
          <SinCubrir title={resolveLabel(data, 'uncovered_channels', 'Canales sin nadie a cargo')} items={uncoveredChannels} />
        </div>
      </div>
    </section>
  );
}

function OperationsHeatmapPanel({
  tenantSlug,
  heatmap,
  freshness,
  loading,
  error,
  canRenderHeatmap,
  filters,
  onFiltersChange,
  mapConfig,
  tecnico,
  refetch,
}: {
  tenantSlug: string;
  heatmap?: OperationsHeatmapV1;
  freshness?: OperationsFreshnessV1;
  loading: boolean;
  error: unknown;
  canRenderHeatmap?: boolean;
  filters: HeatmapFilterState;
  onFiltersChange: React.Dispatch<React.SetStateAction<HeatmapFilterState>>;
  mapConfig?: PublicMapConfigV1;
  tecnico: boolean;
  refetch: () => void;
}) {
  const periodFilterId = useId();
  const layers = heatmap?.render_contract?.layers ?? [];
  const layersKey = layers.join('|');
  const [enabledLayers, setEnabledLayers] = useState<string[]>(layers);

  useEffect(() => {
    setEnabledLayers(layers);
  }, [layersKey]);

  const uiLabels = heatmap?.ui?.labels ?? heatmap?.frontend_contract?.labels ?? {};
  const privacySuppressed = heatmap?.privacy?.suppressed;
  const territoryPrivacyProtected =
    privacySuppressed === true ||
    (isRecord(privacySuppressed) &&
      ['zones', 'zone', 'neighborhoods', 'neighborhood', 'districts', 'district'].some(
        (key) => asBoolean(privacySuppressed[key]) === true,
      ));
  const categoriesPrivacyProtected = privacySuppressed === true
    || (isRecord(privacySuppressed)
      && ['categories', 'category'].some((key) => privacySuppressed[key] === true));
  const trustedCategoryFacets = heatmap?.territorial_facets?.contract_version === 'operations.heatmap.territorial_facets.v1'
    && operationsEventMatchesTenant(heatmap, tenantSlug)
    && isTerritorialTenantScopeCompatible(heatmap.territorial_facets, tenantSlug);
  const filterControls = useMemo(() => {
    const byKey = new Map<HeatmapFilterKey, Map<string, HeatmapFilterOption>>();
    const encounteredKeys = new Set<HeatmapFilterKey>();
    const ensureGroup = (key: HeatmapFilterKey) => {
      const existing = byKey.get(key);
      if (existing) return existing;
      const next = new Map<string, HeatmapFilterOption>();
      byKey.set(key, next);
      return next;
    };
    const addOption = (key: HeatmapFilterKey, value: unknown, labelCandidate?: unknown, countCandidate?: unknown, exactLabel = false) => {
      if (key === 'categoria' && categoriesPrivacyProtected) return;
      const parsedValue = typeof value === 'number' && Number.isFinite(value) ? String(value) : asString(value);
      if (!parsedValue) return;
      const rawLabel =
        (typeof labelCandidate === 'number' && Number.isFinite(labelCandidate) ? String(labelCandidate) : asString(labelCandidate)) ??
        parsedValue;
      encounteredKeys.add(key);
      if (
        TERRITORY_HEATMAP_FILTER_KEYS.has(key) &&
        (territoryPrivacyProtected ||
          !isNamedTerritoryFilterValue(parsedValue) ||
          !isNamedTerritoryFilterValue(rawLabel))
      ) {
        return;
      }
      const label = exactLabel ? rawLabel : heatmapDisplayLabel(rawLabel, parsedValue);
      const group = ensureGroup(key);
      const previous = group.get(parsedValue);
      const count = readNumber(countCandidate);
      group.set(parsedValue, {
        value: parsedValue,
        label,
        count: count !== undefined ? count : previous?.count,
      });
    };

    (heatmap?.facets ?? []).forEach((facet) => {
      const key = normalizeHeatmapFilterKey(facet.key ?? facet.field ?? facet.query_param);
      if (!key || (key === 'categoria' && trustedCategoryFacets)) return;
      facet.items.forEach((item) => {
        addOption(key, readItemOptionValue(item), itemLabel(item), itemValue(item));
      });
    });

    Object.entries(heatmap?.segments ?? {}).forEach(([segmentKey, items]) => {
      const key = normalizeHeatmapFilterKey(segmentKey);
      if (!key || (key === 'categoria' && trustedCategoryFacets)) return;
      items.forEach((item) => {
        addOption(key, readItemOptionValue(item), itemLabel(item), itemValue(item));
      });
    });

    (heatmap?.points ?? []).forEach((point) => {
      HEATMAP_FILTERS.forEach((config) => {
        if (config.key === 'categoria' && trustedCategoryFacets) return;
        addOption(config.key, readPointField(point, config));
      });
    });

    if (trustedCategoryFacets && Array.isArray(heatmap?.territorial_facets?.categories)) {
      heatmap.territorial_facets.categories.forEach((facet) => {
        if (!isRecord(facet) || !isTerritorialTenantScopeCompatible(facet, tenantSlug)) return;
        addOption('categoria', facet.key, facet.label, facet.count, true);
      });
    }

    return HEATMAP_FILTERS.map((config) => {
      const options = Array.from(byKey.get(config.key)?.values() ?? [])
        .sort((a, b) => {
          const countDelta = (b.count ?? 0) - (a.count ?? 0);
          if (countDelta) return countDelta;
          return a.label.localeCompare(b.label, 'es');
        })
        .slice(0, 60);

      return {
        ...config,
        label: uiLabels[config.labelKey] || config.fallbackLabel,
        options,
        unavailableReason:
          TERRITORY_HEATMAP_FILTER_KEYS.has(config.key) &&
          options.length === 0 &&
          (encounteredKeys.has(config.key) || (config.key === 'barrio' && territoryPrivacyProtected))
            ? territoryPrivacyProtected
              ? 'privacy'
              : 'unverified'
            : undefined,
      };
    }).filter((config) => config.options.length > 0 || Boolean(config.unavailableReason));
  }, [heatmap?.facets, heatmap?.points, heatmap?.segments, heatmap?.territorial_facets, tenantSlug, trustedCategoryFacets, categoriesPrivacyProtected, territoryPrivacyProtected, uiLabels]);

  const hasActiveSegmentFilters = Object.keys(filters).some((key) => !HEATMAP_PERIOD_KEYS.has(key as HeatmapQueryKey));
  const clearFiltersLabel = uiLabels.clear_filters || 'Limpiar filtros';
  const allLabel = uiLabels.filter_all || 'Todos';
  const periodLabel = uiLabels.period_filter || 'Periodo';
  const selectedPeriod =
    filters.range === 'all' || filters.scope === 'historical'
      ? 'historical'
      : asString(filters.days) ?? '365';

  const filteredPoints = useMemo(() => {
    if (!heatmap?.points.length) return [] as OperationsHeatmapPoint[];
    const layerFiltered = (() => {
      if (!layers.length || enabledLayers.length === layers.length) return heatmap.points;

      const enabled = new Set(enabledLayers.map((layer) => layer.toLowerCase()));
      return heatmap.points.filter((point) => {
        const pointLayer = String(point.layer ?? point.source ?? point.type ?? '').trim().toLowerCase();
        return !pointLayer || enabled.has(pointLayer);
      });
    })();

    const activeFilters = Object.entries(filters)
      .map(([key, value]) => {
        const config = HEATMAP_FILTERS.find((candidate) => candidate.key === key);
        const parsedValue = asString(value);
        return config && parsedValue ? { config, value: parsedValue } : null;
      })
      .filter((item): item is { config: HeatmapFilterConfig; value: string } => item !== null);

    if (!activeFilters.length) return layerFiltered;

    return layerFiltered.filter((point) =>
      activeFilters.every(({ config, value }) => {
        const pointValue = readPointField(point, config);
        if (!pointValue) return false;
        return pointValue === value;
      }),
    );
  }, [enabledLayers, filters, heatmap?.points, layers]);

  const segmentBreakdowns = useMemo(() => {
    if (!filteredPoints.length) return [] as Array<{ key: HeatmapFilterKey; label: string; items: OperationsBucketItem[] }>;

    return filterControls
      .map((config) => {
        const acc = new Map<string, { label: string; count: number; weight: number }>();
        filteredPoints.forEach((point) => {
          const value = readPointField(point, config);
          if (!value) return;
          const previous = acc.get(value) ?? { label: value, count: 0, weight: 0 };
          previous.count += 1;
          previous.weight += readNumber(point.weight) ?? 1;
          acc.set(value, previous);
        });
        const items = Array.from(acc.entries())
          .map(([value, item]) => ({
            key: value,
            label: heatmapDisplayLabel(item.label, value),
            count: item.count,
            value: Number(item.weight.toFixed(2)),
          }))
          .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
          .slice(0, 5);
        return { key: config.key, label: config.label, items };
      })
      .filter((group) => group.items.length > 0);
  }, [filterControls, filteredPoints]);

  const activeFilterSummaries = useMemo(
    () =>
      filterControls
        .map((config) => {
          const value = filters[config.queryParam];
          if (!value) return null;
          const option = config.options.find((candidate) => candidate.value === value);
          return {
            key: config.key,
            queryParam: config.queryParam,
            label: config.label,
            value,
            optionLabel: option?.label ?? value,
          };
        })
        .filter(
          (item): item is {
            key: HeatmapFilterKey;
            queryParam: keyof HeatmapFilterState;
            label: string;
            value: string;
            optionLabel: string;
          } => item !== null,
        ),
    [filterControls, filters],
  );

  const demographicItems = useMemo(() => {
    const summary = heatmap?.summary ?? {};
    return [
      {
        key: 'known_gender_points',
        label: uiLabels.known_gender_points || 'Género conocido',
        value: readNumber(heatmap?.demographics?.known_gender_points) ?? readNumber(summary.points_with_gender),
      },
      {
        key: 'unknown_gender_points',
        label: uiLabels.unknown_gender_points || 'Género sin dato',
        value: readNumber(heatmap?.demographics?.unknown_gender_points) ?? readNumber(summary.unknown_gender_points),
      },
      {
        key: 'known_age_points',
        label: uiLabels.known_age_points || 'Edad conocida',
        value: readNumber(heatmap?.demographics?.known_age_points) ?? readNumber(summary.points_with_age),
      },
      {
        key: 'unknown_age_points',
        label: uiLabels.unknown_age_points || 'Edad sin dato',
        value: readNumber(heatmap?.demographics?.unknown_age_points) ?? readNumber(summary.unknown_age_points),
      },
    ].filter((item): item is { key: string; label: string; value: number } => item.value !== undefined);
  }, [heatmap?.demographics, heatmap?.summary, uiLabels]);

  const demographicBreakdowns = useMemo(() => {
    const groups = [
      {
        key: 'gender',
        label: uiLabels.demographic_gender || 'Género',
        items: heatmap?.demographics?.gender ?? [],
      },
      {
        key: 'age_ranges',
        label: uiLabels.demographic_age_ranges || 'Rangos de edad',
        items: heatmap?.demographics?.age_ranges ?? [],
      },
    ];

    return groups
      .map((group) => ({
        ...group,
        items: group.items.map((item) => ({
          ...item,
          label: heatmapDisplayLabel(itemLabel(item), readItemOptionValue(item)),
        })),
      }))
      .filter((group) => group.items.length > 0);
  }, [heatmap?.demographics, uiLabels]);

  const categoryLayerItems = useMemo(
    () =>
      (heatmap?.category_layers ?? [])
        .map((item) => ({
          ...item,
          label: heatmapDisplayLabel(itemLabel(item), readItemOptionValue(item)),
          key: readItemOptionValue(item) ?? item.key,
        }))
        .filter((item) => asString(item.key)),
    [heatmap?.category_layers],
  );

  const aiInsights = heatmap?.ai_insights;
  const aiLayers = heatmap?.ai_layers;
  const aiStatus = heatmap?.ai_status;
  const aiSummary = aiInsights?.summary ?? aiLayers?.summary ?? {};
  const aiCollection = aiInsights?.collection ?? {};
  const hfStatus = aiInsights?.hf_status ?? aiLayers?.hf_status ?? {};
  const aiLayerItems = [...(aiLayers?.layers ?? []), ...(aiLayers?.risk_layers ?? [])];
  const aiRecommendedActions = [...(aiInsights?.recommended_actions ?? []), ...(aiLayers?.recommendations ?? [])].slice(0, 3);
  const aiLayerHints = [
    ...(aiStatus?.map_layer_hints ?? []),
    ...aiLayerItems.map((item) => itemLabel(item)),
  ]
    .map((hint) => humanizeHeatmapToken(hint, hint))
    .filter((hint, index, arr) => arr.indexOf(hint) === index)
    .slice(0, 5);
  const aiProvider = humanizeHeatmapToken(
    aiStatus?.provider_family ?? aiInsights?.provider_family ?? aiLayers?.provider_family,
    'IA operativa',
  );
  const aiMode = humanizeHeatmapToken(aiStatus?.mode ?? aiInsights?.mode ?? aiLayers?.mode, 'análisis operativo');
  const aiState = aiStatus?.status ?? aiLayers?.status ?? aiInsights?.mode;
  const aiStateLabel = humanizeHeatmapToken(aiState, 'sin estado IA');
  const aiUsedHf = aiStatus?.used_hf ?? asBoolean(hfStatus.used);
  const aiConfigured = aiStatus?.configured ?? asBoolean(hfStatus.configured);
  const aiZeroShotEnabled = aiStatus?.zero_shot_enabled ?? asBoolean(hfStatus.zero_shot_enabled);
  const aiSafeFallback = aiStatus?.safe_to_render_without_hf_token ?? asBoolean(aiInsights?.frontend_contract?.safe_to_render_without_hf_token);
  const aiAdvisoryOnly =
    asBoolean(aiInsights?.advisory_policy?.mutates_operational_state) === false ||
    asBoolean(aiInsights?.frontend_contract?.advisory_only) === true ||
    asBoolean(aiLayers?.frontend_contract?.advisory_only) === true;
  const aiRiskLabel = humanizeHeatmapToken(aiSummary.risk_level ?? aiSummary.risk_signal, 'riesgo normal');
  const aiIntentLabel = humanizeHeatmapToken(
    aiSummary.dominant_intent_label ?? aiSummary.dominant_intent,
    'consulta general',
  );
  const aiSentimentLabel = humanizeHeatmapToken(aiSummary.sentiment, 'neutral');
  const aiItemsAnalyzed = readNumber(aiCollection.items_analyzed, aiCollection.text_items_analyzed);
  const hasAiCockpit = Boolean(aiInsights || aiLayers || aiStatus || aiLayerHints.length || aiRecommendedActions.length);
  const aiMetricCards: Array<{
    key: string;
    label: string;
    value: string;
    detail: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      key: 'provider',
      label: 'Proveedor IA',
      value: aiProvider,
      detail: aiUsedHf ? 'clasificación HF activa' : aiConfigured ? 'token listo, fallback disponible' : 'fallback local seguro',
      icon: Brain,
    },
    {
      key: 'intent',
      label: 'Intención dominante',
      value: aiIntentLabel,
      detail: aiSentimentLabel,
      icon: Sparkles,
    },
    {
      key: 'risk',
      label: 'Riesgo detectado',
      value: aiRiskLabel,
      detail: aiSummary.requires_human_attention ? 'requiere revisión humana' : 'sin alerta crítica',
      icon: AlertTriangle,
    },
    {
      key: 'sample',
      label: 'Muestra analizada',
      value: aiItemsAnalyzed !== undefined ? formatNumber(aiItemsAnalyzed) : formatNumber(aiLayerItems.length),
      detail: aiLayerItems.length ? `${formatNumber(aiLayerItems.length)} capas IA` : 'sin capas IA publicadas',
      icon: DatabaseZap,
    },
  ];

  const quality = heatmap?.quality;
  const realtime = heatmap?.realtime;
  const mapExperience = heatmap?.map_experience;
  const geocoding = heatmap?.geocoding;
  const rawCoverageRate = readNumber(quality?.coverage_rate, heatmap?.summary?.coverage_rate);
  const normalizedCoverageRate =
    rawCoverageRate !== undefined ? (rawCoverageRate <= 1 ? rawCoverageRate * 100 : rawCoverageRate) : undefined;
  const qualityState = asString(quality?.state) ?? asString(heatmap?.summary?.quality_state);
  const qualityLabel =
    asString(quality?.label) ??
    (qualityState ? uiLabels[`quality_${qualityState}`] : undefined) ??
    'Calidad pendiente';
  const qualityReason = (quality?.reason_code ? uiLabels[`reason_${quality.reason_code}`] : undefined)
    ?? uiLabels.quality_reason_unavailable;
  const coveragePercent =
    readNumber(quality?.coverage_percent, heatmap?.summary?.coverage_percent, heatmap?.summary?.coordinate_coverage_pct) ??
    normalizedCoverageRate;
  const geocodingCandidateCount = readNumber(geocoding?.candidate_count, geocoding?.candidates?.length);
  const pendingGeocode = readNumber(quality?.pending_geocode, heatmap?.summary?.pending_geocode, geocodingCandidateCount);
  const visiblePoints = readNumber(quality?.visible_points, heatmap?.summary?.points, heatmap?.points.length);
  const totalTicketRecords = readNumber(
    quality?.total_ticket_records,
    heatmap?.summary?.total_ticket_records,
    heatmap?.summary?.records_total,
  );
  const coordinateRecords = readNumber(
    quality?.ticket_records_with_coordinates,
    heatmap?.summary?.ticket_records_with_coordinates,
    heatmap?.summary?.points_with_coordinates,
  );
  const recordsWithoutCoordinates = readNumber(
    quality?.ticket_records_without_coordinates,
    heatmap?.summary?.ticket_records_without_coordinates,
    pendingGeocode,
  );
  const coverageDetail =
    coordinateRecords !== undefined && totalTicketRecords !== undefined
      ? `${formatNumber(coordinateRecords)} de ${formatNumber(totalTicketRecords)} registros con GPS`
      : coordinateRecords !== undefined
        ? `${formatNumber(coordinateRecords)} registros con GPS`
        : 'esperando resumen de coordenadas';
  const geocodeDetail =
    recordsWithoutCoordinates !== undefined
      ? `${formatNumber(recordsWithoutCoordinates)} registros sin coordenadas`
      : 'sin cola publicada';
  const periodicReadsConfigured = Boolean(realtime?.poll_seconds && realtime.poll_seconds > 0);
  const realtimeDetail = uiLabels.realtime_poll_description ?? '';
  const mapEngines = mapExperience?.map_engines ?? [];
  const layerGroups = mapExperience?.layer_groups ?? [];
  const preferredVisualizationRaw = asString(mapExperience?.preferred_visualization);
  const preferredVisualization = humanizeHeatmapToken(preferredVisualizationRaw, 'Mapa operativo interactivo');
  const enabledLayerCount = layers.length ? enabledLayers.length : layerGroups.length;
  const mapStateCards: Array<{
    key: string;
    label: string;
    value: string;
    detail: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    badgeVariant?: 'default' | 'secondary' | 'destructive' | 'outline';
  }> = [
    {
      key: 'quality',
      label: uiLabels.map_quality || 'Calidad del mapa',
      value: qualityLabel,
      detail: qualityReason ?? '',
      icon: Gauge,
      badge: qualityState ? statusLabel(qualityState) : undefined,
      badgeVariant: qualityState ? statusVariant(qualityState) : undefined,
    },
    {
      key: 'coverage',
      label: uiLabels.coverage || 'Cobertura GPS',
      value: coveragePercent !== undefined ? `${formatNumber(coveragePercent, '%')}` : '--',
      detail: coverageDetail,
      icon: MapPin,
    },
    {
      key: 'geocode_queue',
      label: uiLabels.pending_geocode || 'Pendientes de geocodificar',
      value: formatNumber(pendingGeocode),
      detail: geocodeDetail,
      icon: Route,
    },
    {
      key: 'realtime',
      label: uiLabels.realtime ?? '',
      value: realtime?.poll_seconds ? `${formatNumber(realtime.poll_seconds)}s` : '--',
      detail: realtimeDetail,
      icon: Radio,
      badge: periodicReadsConfigured ? uiLabels.realtime_polling_status : uiLabels.realtime_unavailable,
      badgeVariant: 'outline',
    },
  ];
  const mainHotspot = heatmap?.hotspots?.[0] ?? heatmap?.cells?.[0];
  const mainHotspotLabel = mainHotspot
    ? itemLabel(mainHotspot)
    : activeFilterSummaries[0]?.optionLabel ?? categoryLayerItems[0]?.label ?? 'Sin foco definido';
  const mainHotspotValue = mainHotspot ? itemValue(mainHotspot) : filteredPoints.length;
  const mainSegment =
    activeFilterSummaries[0]?.optionLabel ??
    segmentBreakdowns[0]?.items?.[0]?.label ??
    categoryLayerItems[0]?.label ??
    aiIntentLabel;
  const mainAction = aiRecommendedActions[0];
  const mainActionTitle =
    asString(mainAction?.title) ??
    asString(mainAction?.label) ??
    asString(geocoding?.recommended_action?.title) ??
    asString(geocoding?.recommended_action?.label) ??
    (pendingGeocode ? 'Validar ubicaciones pendientes' : 'Monitorear operaciones');
  const mainActionDetail =
    asString(mainAction?.description) ??
    (pendingGeocode
      ? `${formatNumber(pendingGeocode)} direcciones para mejorar el mapa`
      : aiSummary.requires_human_attention
        ? 'requiere revision humana'
        : 'sin bloqueo critico publicado');
  const territorialDecisionCards = [
    {
      key: 'territory_priority',
      label: 'Prioridad territorial',
      value: mainHotspotLabel,
      detail:
        mainHotspotValue !== undefined
          ? `${formatNumber(mainHotspotValue)} eventos o peso operativo`
          : `${formatNumber(filteredPoints.length)} puntos visibles`,
      icon: MapPin,
    },
    {
      key: 'territory_ai',
      label: 'Lectura IA',
      value: aiRiskLabel,
      detail: `${aiIntentLabel} - ${aiSentimentLabel}`,
      icon: Brain,
    },
    {
      key: 'territory_action',
      label: 'Que hacer ahora',
      value: mainActionTitle,
      detail: mainActionDetail,
      icon: CheckCircle2,
    },
  ];
  const geocodingCandidates = (geocoding?.candidates ?? []).slice(0, 4);
  const geocodingStatus = asString(geocoding?.status);
  const geocodingAction = geocoding?.recommended_action;
  const geocodingActionTitle =
    asString(geocodingAction?.title) ?? asString(geocodingAction?.label) ?? asString(geocodingAction?.id);
  const geocodingActionEndpoint = formatEndpoint(geocodingAction);
  const geocodingActionMethod = asString(geocodingAction?.method) ?? (geocodingActionEndpoint ? 'PATCH' : undefined);
  const openGeocodingAction = geocoding?.guidance?.recommended_actions?.find((action) => action.id === 'open_geocoding_queue');
  const openGeocodingHref = geocodingQueueHref(openGeocodingAction, tenantSlug, filters);
  const openGeocodingLabel = asString(openGeocodingAction?.title) ?? asString(openGeocodingAction?.label);
  const candidateCountLabel =
    geocodingCandidateCount === 1 ? '1 pendiente' : `${formatNumber(geocodingCandidateCount)} pendientes`;
  const hasLayerSignals = Boolean(
    layers.length ||
      layerGroups.length ||
      mapEngines.length ||
      preferredVisualizationRaw ||
      mapExperience?.supports_reduced_motion,
  );
  const layerStatusLabel = layers.length
    ? `${formatNumber(enabledLayerCount)} de ${formatNumber(layers.length)} capas activas`
    : layerGroups.length
      ? `${formatNumber(layerGroups.length)} grupos publicados`
      : 'sin capas publicadas';

  const renderState = heatmap?.render_contract?.state;
  const isFreshnessBlocked = canRenderHeatmap === false;
  const allowDemoFallback = import.meta.env.DEV && !isFreshnessBlocked && renderState !== 'empty';
  const usesDemoFallback = allowDemoFallback && !filteredPoints.length;
  const isEmpty = isFreshnessBlocked || renderState === 'empty' || (!filteredPoints.length && !allowDemoFallback);
  // Cases that have a place but cannot be drawn yet: saying «there are none» would be false.
  const waitingForBoundary = asString(heatmap?.jurisdiction?.map_eligibility_state) === 'blocked'
    ? readNumber(heatmap?.jurisdiction?.unverified_coordinate_records, heatmap?.jurisdiction?.excluded_coordinate_records) ?? 0
    : 0;
  const addressesToConfirm = pendingGeocode
    ? pendingGeocode === 1 ? '1 dirección espera que alguien confirme dónde queda.' : `${formatNumber(pendingGeocode)} direcciones esperan que alguien confirme dónde quedan.`
    : null;
  const emptyTitle = waitingForBoundary ? 'El mapa todavía no está habilitado' : 'Todavía no hay casos con ubicación en este período';
  const emptyDescription = [
    waitingForBoundary ? `Hay ${waitingForBoundary === 1 ? '1 caso' : `${formatNumber(waitingForBoundary)} casos`} con ubicación. Para mostrarlos falta cargar el límite oficial de la localidad: lo hace el equipo de la plataforma.` : null,
    addressesToConfirm,
  ].filter(Boolean).join(' ') || (isFreshnessBlocked ? 'Cuando entren casos con una ubicación, los vas a ver acá.' : 'Probá con otro período o quitá algún filtro.');
  const tenantVertical = asString(heatmap?.tenant?.vertical ?? heatmap?.tenant?.tipo ?? heatmap?.tenant?.sector);
  const demoProfile =
    tenantVertical === 'educacion' || tenantVertical === 'colegio'
      ? 'colegio'
      : tenantVertical === 'empresa' || tenantVertical === 'empresas' || tenantVertical === 'pyme'
        ? 'empresa'
        : tenantVertical === 'gobierno' || tenantVertical === 'municipio'
          ? 'gobierno'
          : 'general';

  if (loading && !heatmap) {
    return (
      <Card id="operations-heatmap" data-testid="operations-heatmap" className="overflow-hidden">
        <ViewState status="loading" description="Cargando mapa operativo." />
      </Card>
    );
  }

  if (error && !heatmap) {
    const errorMessage = getErrorMessage(error, 'No se pudo cargar el mapa operativo.');
    const recoveryHeatmap: OperationsHeatmapV1 = {
      contract_version: 'operations.heatmap.recovery.v1',
      render_contract: {
        state: 'degraded',
        layers: ['recovery', 'geocoding', 'operations'],
        can_render_heatmap: true,
      },
      summary: { points: 0 },
      points: [],
      cells: [],
      hotspots: [],
      facets: [],
      category_layers: [],
      quality: {
        state: 'degraded',
        label: 'Mapa en recuperación',
        coverage_percent: 0,
        visible_points: 0,
        pending_geocode: 0,
        can_render_heatmap: true,
      },
      realtime: {
        sources: ['dashboard'],
        socket_events: ['operations.heatmap.retry_required'],
      },
      map_experience: {
        preferred_visualization: 'continuity_atlas',
        layer_groups: ['diagnostico', 'geocoding', 'acciones'],
        empty_state_behavior: 'render_safe_recovery_map',
        supports_reduced_motion: true,
      },
      map_narrative: {
        headline: 'Mapa temporalmente no disponible',
        operator_summary: errorMessage,
        primary_cta: {
          id: 'retry_heatmap',
          label: 'Reintentar mapa',
          ui_hint: 'retry_heatmap',
        },
      },
      hotspot_actions: {
        safe_by_default: true,
        writes_enabled: false,
        playbook: [],
        actions: [
          {
            id: 'retry_heatmap',
            label: 'Reintentar mapa',
            ui_hint: 'retry_heatmap',
          },
        ],
      },
      ai_status: {
        status: 'safe_recovery',
        mode: 'map_continuity',
        safe_to_render_without_hf_token: true,
        ai_layers_ready: false,
      },
    };
    return (
      <Card id="operations-heatmap" data-testid="operations-heatmap" className="overflow-hidden border-amber-500/25">
        <CardHeader className="border-b bg-[linear-gradient(135deg,rgba(245,158,11,0.12),hsl(var(--background)),hsl(var(--primary)/0.07))]">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <MapPin className="h-5 w-5" />
                  Mapa de casos
                </CardTitle>
                <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-200">
                  mapa en recuperación
                </Badge>
              </div>
              <CardDescription className="mt-1">
                No ocultamos el problema: el mapa no respondió, pero el operador conserva el diagnóstico y puede reintentar sin perder el panel.
              </CardDescription>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={refetch}>
              <RefreshCw className="h-4 w-4" />
              Reintentar mapa
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-background/80 text-amber-600 dark:text-amber-300">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold">Mapa temporalmente no disponible</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{errorMessage}</p>
              </div>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border bg-background p-3 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                <DatabaseZap className="h-3.5 w-3.5 text-primary" />
                Contrato
              </div>
              <p className="mt-2 text-sm font-medium">Esperando heatmap operativo</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">Dashboard, KPIs y acciones siguen visibles mientras se recupera la capa geo.</p>
            </div>
            <div className="rounded-xl border bg-background p-3 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                <Route className="h-3.5 w-3.5 text-primary" />
                Geocoding
              </div>
              <p className="mt-2 text-sm font-medium">Sin cambios automáticos</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">No se inventan puntos ni zonas hasta que backend publique coordenadas confiables.</p>
            </div>
            <div className="rounded-xl border bg-background p-3 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                <Radio className="h-3.5 w-3.5 text-primary" />
                Operación
              </div>
              <p className="mt-2 text-sm font-medium">Reintento manual disponible</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">El equipo puede refrescar sin abandonar reclamos, encuestas ni acciones recomendadas.</p>
            </div>
          </div>
          <PremiumTerritoryHeatmap
            points={[]}
            heatmap={recoveryHeatmap}
            labels={{
              premium_heatmap_title: 'Mapa territorial en recuperacion',
              premium_heatmap_description:
                'Continuidad visual sin puntos inventados: se mantiene el command loop y el equipo puede reintentar la capa geografica.',
            }}
            mapConfig={mapConfig}
            allowDemoFallback={false}
            demoProfile="general"
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card id="operations-heatmap" data-testid="operations-heatmap" className="overflow-hidden">
      <div className="flex items-start justify-between gap-2 px-4 pt-4">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="flex items-center gap-2 text-lg font-semibold"><MapPin className="h-5 w-5 text-primary" aria-hidden="true" />Mapa de casos</h3>
          <p className="text-sm text-muted-foreground"><strong className="tabular-nums text-foreground">{formatNumber(filteredPoints.length)}</strong> {filteredPoints.length === 1 ? 'caso en el mapa' : 'casos en el mapa'}{visiblePoints !== undefined && visiblePoints > filteredPoints.length ? ` de ${formatNumber(visiblePoints)}` : ''}</p>
          {usesDemoFallback ? <Badge variant="outline">demo local</Badge> : null}
        </div>
        <Button type="button" size="sm" variant="outline" className="min-h-11 sm:min-h-9" onClick={refetch}>
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
          <span className="max-sm:sr-only">Actualizar mapa</span>
        </Button>
      </div>
      <CardContent className="space-y-4 p-4">
        <section data-testid="operations-map-filters" aria-label={uiLabels.segment_filters || 'Filtros del mapa'} className="rounded-xl bg-muted/30 p-3">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
              <label htmlFor={periodFilterId} className="block space-y-1 text-sm font-medium text-muted-foreground">
                <span>{periodLabel}</span>
                <select
                  id={periodFilterId}
                  value={selectedPeriod}
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    onFiltersChange((current) => {
                      const next = { ...current };
                      delete next.range;
                      delete next.scope;
                      delete next.days;
                      if (nextValue === 'historical') {
                        next.range = 'all';
                        next.scope = 'historical';
                      } else {
                        next.days = nextValue;
                      }
                      return next;
                    });
                  }}
                  className="h-11 w-full rounded-lg border border-input bg-background sm:h-10 px-2 text-sm text-foreground shadow-sm transition focus:border-primary"
                >
                  <option value="historical">{uiLabels.period_historical || 'Histórico completo'}</option>
                  <option value="365">{uiLabels.period_365 || 'Últimos 365 días'}</option>
                  <option value="90">{uiLabels.period_90 || 'Últimos 90 días'}</option>
                  <option value="30">{uiLabels.period_30 || 'Últimos 30 días'}</option>
                  <option value="7">{uiLabels.period_7 || 'Últimos 7 días'}</option>
                </select>
              </label>

              {filterControls.length ? (
                <>
                  {filterControls.map((config) => (
                    <label
                      key={config.key}
                      htmlFor={`heatmap-filter-${config.key}`}
                      className="block space-y-1 text-sm font-medium text-muted-foreground"
                    >
                      <span>{config.label}</span>
                      <select
                        aria-label={config.label}
                        aria-describedby={config.unavailableReason ? `heatmap-filter-${config.key}-status` : undefined}
                        disabled={Boolean(config.unavailableReason)}
                        id={`heatmap-filter-${config.key}`}
                        value={filters[config.queryParam] ?? ''}
                        onChange={(event) => {
                          const nextValue = event.target.value.trim();
                          onFiltersChange((current) => {
                            const next = { ...current };
                            if (nextValue) {
                              next[config.queryParam] = nextValue;
                            } else {
                              delete next[config.queryParam];
                            }
                            return next;
                          });
                        }}
                        className="h-11 w-full rounded-lg border border-input bg-background sm:h-10 px-2 text-sm text-foreground shadow-sm transition focus:border-primary"
                      >
                        <option value="">{allLabel}</option>
                        {config.options.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.count !== undefined ? `${option.label} (${formatNumber(option.count)})` : option.label}
                          </option>
                        ))}
                      </select>
                      {config.unavailableReason ? (
                        <span id={`heatmap-filter-${config.key}-status`} className="block text-xs leading-4 text-muted-foreground">
                          {config.unavailableReason === 'privacy'
                            ? 'Segmentación territorial protegida por privacidad.'
                            : 'Sin zonas verificadas. Las ubicaciones pendientes no se ofrecen como zonas.'}
                        </span>
                      ) : null}
                    </label>
                  ))}
                </>
              ) : null}

          </div>
          {activeFilterSummaries.length || hasActiveSegmentFilters ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
                {activeFilterSummaries.map((filter) => (
                  <Button
                    key={`${filter.queryParam}-${filter.value}`}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-11 gap-1 rounded-full px-3 text-sm sm:min-h-9"
                    aria-label={`Quitar filtro ${filter.label} ${filter.optionLabel}`}
                    onClick={() =>
                      onFiltersChange((current) => {
                        const next = { ...current };
                        delete next[filter.queryParam];
                        return next;
                      })
                    }
                  >
                    <span className="font-medium">{filter.label}</span>
                    <span>{filter.optionLabel}</span>
                    <X className="h-3 w-3" />
                  </Button>
                ))}
              {hasActiveSegmentFilters ? <Button type="button" size="sm" variant="ghost" className="min-h-11 sm:min-h-9" onClick={() => onFiltersChange((current) => keepHeatmapPeriodFilters(current))}><X className="h-4 w-4" aria-hidden="true" />{clearFiltersLabel}</Button> : null}
            </div>
          ) : null}
          <p className="mt-2 text-sm text-muted-foreground">{OPERATIONS_MAP_SCOPE}</p>
        </section>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4">
            {isEmpty ? (
              <ViewState
                status="empty"
                title={emptyTitle}
                description={emptyDescription}
                action={openGeocodingHref ? (
                  <Button asChild><Link to={openGeocodingHref}><MapPin className="h-4 w-4" aria-hidden="true" />Ubicar las direcciones</Link></Button>
                ) : undefined}
                className="min-h-[300px] rounded-xl border bg-background"
              />
            ) : (
              <>
                {usesDemoFallback ? (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-100">
                    Esta visualización usa datos demo solo en desarrollo. En un tenant real, Chatboc debe mostrar cobertura, pendientes de geocodificación o el motivo de ausencia de puntos, no inventar geografía.
                  </div>
                ) : null}
                <PremiumTerritoryHeatmap
                  points={filteredPoints}
                  heatmap={heatmap}
                  labels={uiLabels}
                  mapConfig={mapConfig}
                  allowDemoFallback={allowDemoFallback}
                  demoProfile={demoProfile}
                  activeFilters={activeFilterSummaries.map((filter) => ({
                    key: String(filter.queryParam),
                    label: filter.label,
                    value: filter.optionLabel,
                    onClear: () =>
                      onFiltersChange((current) => {
                        const next = { ...current };
                        delete next[filter.queryParam];
                        return next;
                      }),
                  }))}
                />
              </>
            )}

            {segmentBreakdowns.length ? (
              <OperationsDisclosure label={uiLabels.segment_reading || 'Cómo se reparten los casos del mapa'}>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {segmentBreakdowns.slice(0, 6).map((group) => (
                    <MiniList key={group.key} title={group.label} items={group.items} />
                  ))}
                </div>
              </OperationsDisclosure>
            ) : null}
          </div>

          <aside className="space-y-3">
            <div className="rounded-xl border bg-background p-3 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <DatabaseZap className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{uiLabels.geocoding_queue || 'Cola de geocodificación'}</p>
                    <p className="text-lg font-semibold">{candidateCountLabel}</p>
                  </div>
                </div>
                {geocodingStatus && geocodingStatus !== 'pending' ? <Badge variant={statusVariant(geocodingStatus)}>{statusLabel(geocodingStatus)}</Badge> : null}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {geocodingCandidates.length
                  ? uiLabels.geocoding_queue_description
                  : geocoding
                    ? uiLabels.geocoding_queue_empty
                    : uiLabels.geocoding_queue_unavailable}
              </p>

              {geocodingCandidates.length ? (
                <div className="mt-3 space-y-2">
                  {geocodingCandidates.slice(0, 3).map((candidate, index) => {
                    const key = String(candidate.record_id ?? candidate.ticket_id ?? candidate.address ?? index);
                    return (
                      <div key={key} className="rounded-lg bg-muted/40 px-3 py-2">
                        <p className="line-clamp-1 text-sm font-medium">
                          {candidate.address || candidate.label || 'Dirección pendiente'}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          {candidate.category ? <Badge variant="outline">{candidate.category}</Badge> : null}
                          {candidate.source ? <Badge variant="outline">{candidate.source}</Badge> : null}
                          {candidate.reason_code && uiLabels[`reason_${candidate.reason_code}`]
                            ? <span>{uiLabels[`reason_${candidate.reason_code}`]}</span> : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {tecnico && (geocodingActionTitle || geocodingActionEndpoint) ? (
                <div className="mt-3 rounded-lg border border-dashed bg-muted/20 p-3">
                  <div className="flex items-start gap-2">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">
                        {geocodingActionTitle || 'Acción de geocodificación disponible'}
                      </p>
                      {geocodingActionEndpoint && uiLabels.geocoding_technical_details ? (
                        <details className="mt-1 text-xs text-muted-foreground">
                          <summary className="cursor-pointer">{uiLabels.geocoding_technical_details}</summary>
                          <p className="mt-1 break-all font-mono text-[11px]">
                            {geocodingActionMethod ?? 'PATCH'} {geocodingActionEndpoint}
                          </p>
                        </details>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              {openGeocodingHref && openGeocodingLabel ? (
                <Button asChild size="sm" variant="outline" className="mt-3 w-full justify-start">
                  <Link to={openGeocodingHref}>
                    <Route className="h-4 w-4" />
                    {openGeocodingLabel}
                  </Link>
                </Button>
              ) : null}
            </div>

            <OperationsDisclosure label={uiLabels.map_stack || 'Capas y motor'}>
            <div className="rounded-xl border bg-background p-3 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Layers className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{uiLabels.map_stack || 'Capas y motor'}</p>
                    <p className="text-xs text-muted-foreground">
                      {uiLabels.map_stack_description ||
                        'Activa calor territorial, riesgo IA, WhatsApp, encuestas y geocodificación.'}
                    </p>
                  </div>
                </div>
                <Badge variant="outline">{layerStatusLabel}</Badge>
              </div>

              {hasLayerSignals ? (
                <>
                  <div className="mt-3 rounded-lg border bg-muted/20 p-3">
                    <p className="text-sm font-medium">{preferredVisualization}</p>
                    <div className="mt-2 flex flex-wrap gap-1 text-xs text-muted-foreground">
                      {mapEngines.length ? (
                        <span>Motor: {mapEngines.map((engine) => humanizeHeatmapToken(engine, 'motor')).join(', ')}</span>
                      ) : (
                        <span>Motor no informado</span>
                      )}
                      {mapExperience?.supports_reduced_motion ? <Badge variant="outline">motion seguro</Badge> : null}
                    </div>
                  </div>

                  {layers.length ? (
                    <div className="mt-3 space-y-2">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Capas renderizadas</p>
                      <div className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-1">
                        {layers.map((layer) => {
                          const active = enabledLayers.includes(layer);
                          return (
                            <Button
                              key={layer}
                              type="button"
                              size="sm"
                              variant={active ? 'default' : 'outline'}
                              aria-pressed={active}
                              className="h-auto justify-start gap-2 px-3 py-2 text-left"
                              onClick={() => {
                                setEnabledLayers((current) =>
                                  current.includes(layer)
                                    ? current.filter((item) => item !== layer)
                                    : [...current, layer],
                                );
                              }}
                            >
                              <Layers className="h-4 w-4 shrink-0" />
                              <span className="min-w-0">
                                <span className="block truncate">{humanizeHeatmapToken(layer)}</span>
                                <span className={cn('block text-[11px] font-normal', active ? 'text-primary-foreground' : 'text-muted-foreground')}>{describeHeatmapLayer(layer)}</span>
                              </span>
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {layerGroups.length ? (
                    <div className="mt-3 space-y-2">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Capas disponibles</p>
                      <div className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-1">
                        {layerGroups.slice(0, 6).map((layer) => (
                          <div key={layer} className="rounded-lg border bg-muted/20 px-3 py-2">
                            <p className="text-sm font-medium">{humanizeHeatmapToken(layer)}</p>
                            <p className="text-xs text-muted-foreground">{describeHeatmapLayer(layer)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {categoryLayerItems.length ? (
                    <div className="mt-3 rounded-lg border bg-muted/20 p-3">
                      <p className="text-sm font-medium">{uiLabels.category_layers || 'Capas por categoria'}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {categoryLayerItems.map((item) => {
                          const value = asString(item.key) ?? '';
                          const active = filters.categoria === value;
                          return (
                            <Button
                              key={value}
                              type="button"
                              size="sm"
                              variant={active ? 'default' : 'outline'}
                              onClick={() =>
                                onFiltersChange((current) => {
                                  const next = { ...current };
                                  if (active) {
                                    delete next.categoria;
                                  } else {
                                    next.categoria = value;
                                  }
                                  return next;
                                })
                              }
                            >
                              {item.label}
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <ViewState
                  status="empty"
                  title="Sin capas publicadas"
                  description="El backend aún no publicó contrato de capas para este mapa."
                  className="mt-3 min-h-[130px]"
                />
              )}
            </div>
            </OperationsDisclosure>

            {demographicItems.some((item) => (readNumber(item.value) ?? 0) > 0) || demographicBreakdowns.length ? (
              <OperationsDisclosure label="Edad y género">
              <div>
                <div className="flex min-w-0 items-start gap-2">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Users className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{uiLabels.demographics_title || 'Cobertura demografica'}</p>
                    <p className="text-xs text-muted-foreground">
                      {uiLabels.demographics_description ||
                        'Solo se muestran rangos publicados por backend; los valores unknown se tratan como sin dato.'}
                    </p>
                  </div>
                </div>
                {demographicItems.length ? (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 2xl:grid-cols-2">
                    {demographicItems.map((item) => (
                      <div key={item.key} className="rounded-md border bg-muted/20 p-2">
                        <p className="text-xs text-muted-foreground">{item.label}</p>
                        <p className="text-lg font-semibold">{formatNumber(item.value)}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
                {demographicBreakdowns.length ? (
                  <div className="mt-3 grid gap-2">
                    {demographicBreakdowns.map((group) => (
                      <MiniList key={group.key} title={group.label} items={group.items} />
                    ))}
                  </div>
                ) : null}
              </div>
              </OperationsDisclosure>
            ) : null}
          </aside>
        </div>

        <OperationsDisclosure label={uiLabels.map_reading || 'Calidad del mapa y lectura del territorio'}>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {mapStateCards.map((metric) => {
            const Icon = metric.icon;
            return (
              <div key={metric.key} className="rounded-lg border bg-background/85 p-3 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </span>
                  {metric.badge ? <Badge variant={metric.badgeVariant ?? 'outline'}>{metric.badge}</Badge> : null}
                </div>
                <p className="mt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{metric.label}</p>
                <p className="mt-1 text-lg font-semibold leading-tight">{metric.value}</p>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{metric.detail}</p>
              </div>
            );
          })}
        </div>

        <div
          data-testid="territorial-decision-brief"
          className="overflow-hidden rounded-xl border border-primary/20 bg-[linear-gradient(135deg,hsl(var(--background)),hsl(var(--primary)/0.08),hsl(var(--background)))] shadow-sm"
        >
          <div className="flex flex-col gap-2 border-b bg-background/55 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Mesa territorial inteligente</p>
              <h3 className="mt-1 text-lg font-semibold tracking-tight">Donde actuar, por que y con que prioridad</h3>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
                Resume calor territorial, senales IA, geocodificación y filtros para que el equipo no tenga que interpretar el mapa desde cero.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">{mainSegment}</Badge>
              {coveragePercent !== undefined ? <Badge variant="outline">GPS {formatNumber(coveragePercent, '%')}</Badge> : null}
            </div>
          </div>
          <div className="grid divide-y divide-border/70 md:grid-cols-3 md:divide-x md:divide-y-0">
            {territorialDecisionCards.map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.key} className="min-w-0 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-primary" />
                    <span className="truncate">{card.label}</span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-base font-semibold leading-snug">{card.value}</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{card.detail}</p>
                </div>
              );
            })}
          </div>
        </div>

        {hasAiCockpit ? (
          <OperationsDisclosure label={uiLabels.ai_technical_details || 'Detalles de la lectura territorial IA'}>
          <div
            data-testid="territorial-ai-cockpit"
            className="overflow-hidden rounded-xl border border-primary/20 shadow-sm"
            style={{
              backgroundImage:
                'linear-gradient(135deg, color-mix(in srgb, var(--brand-accent-1, #2563eb) 9%, transparent), hsl(var(--background)), color-mix(in srgb, var(--brand-accent-4, #14b8a6) 8%, transparent))',
            }}
          >
            <div className="flex flex-col gap-3 border-b bg-background/45 p-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <span className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
                  <Brain className="h-5 w-5" />
                  <span className={cn(
                    'absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full',
                    aiUsedHf ? 'bg-emerald-400 shadow-[0_0_0_4px_rgba(52,211,153,0.18)]' : 'bg-amber-400 shadow-[0_0_0_4px_rgba(251,191,36,0.18)]',
                  )} />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">IA territorial</p>
                    <Badge variant={aiUsedHf ? 'default' : 'secondary'}>{aiUsedHf ? 'Hugging Face activo' : 'fallback local'}</Badge>
                    {aiAdvisoryOnly ? <Badge variant="outline">solo recomendaciones</Badge> : null}
                  </div>
                  <h3 className="mt-1 text-lg font-semibold leading-tight">Lectura automática de reclamos, encuestas y WhatsApp</h3>
                  <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
                    El CRM cruza intención, riesgo, participación y actividad conversacional para priorizar sin exponer claves ni cambiar estados automáticamente.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={statusVariant(aiState)}>{aiStateLabel}</Badge>
                <Badge variant="outline">{aiMode}</Badge>
                {aiZeroShotEnabled ? <Badge variant="secondary">zero-shot listo</Badge> : null}
                {aiSafeFallback ? <Badge variant="outline">safe fallback</Badge> : null}
              </div>
            </div>
            <div className="grid gap-0 divide-y divide-border/70 sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
              {aiMetricCards.map((metric) => {
                const Icon = metric.icon;
                return (
                  <div key={metric.key} className="min-w-0 p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <span className="truncate">{metric.label}</span>
                    </div>
                    <p className="mt-2 truncate text-base font-semibold">{metric.value}</p>
                    <p className="mt-1 truncate text-xs text-muted-foreground">{metric.detail}</p>
                  </div>
                );
              })}
            </div>
            {aiLayerHints.length || aiRecommendedActions.length ? (
              <div className="grid gap-3 border-t bg-background/35 p-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
                {aiLayerHints.length ? (
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Capas IA sugeridas</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {aiLayerHints.map((hint) => (
                        <Badge key={hint} variant="secondary" className="max-w-full truncate">
                          {hint}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}
                {aiRecommendedActions.length ? (
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Siguiente acción IA</p>
                    <div className="mt-2 grid gap-2 md:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                      {aiRecommendedActions.map((action, index) => (
                        <ActionItemRow key={action.id || action.reason_code || action.title || index} item={action} />
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
          </OperationsDisclosure>
        ) : null}
        </OperationsDisclosure>
      </CardContent>
    </Card>
  );
}

function ActionCenterPanel({
  items,
  tenantSlug,
  loading,
  error,
  refetch,
}: {
  items: OperationsActionItem[];
  tenantSlug: string;
  loading: boolean;
  error: unknown;
  refetch: () => void;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <CheckCircle2 className="h-5 w-5" />
              Acciones recomendadas
            </CardTitle>
            <CardDescription>Prioridades para resolver ahora y equilibrar el trabajo.</CardDescription>
          </div>
          <Button type="button" size="icon" variant="ghost" onClick={refetch} aria-label="Actualizar acciones">
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && !items.length ? (
          <ViewState status="partial" description={getErrorMessage(error, 'No se pudieron cargar las recomendaciones.')} className="min-h-[180px]" />
        ) : null}

        {!loading && !items.length && !error ? (
          <ViewState status="empty" title="Sin acciones pendientes" description="No hay recomendaciones para este periodo." className="min-h-[180px]" />
        ) : null}

        {items.slice(0, 8).map((item, index) => (
          <ActionItemRow key={item.id || item.reason_code || item.title || index} item={item} tenantSlug={tenantSlug} />
        ))}
      </CardContent>
    </Card>
  );
}

function HotspotsPanel({ data, heatmap, mapFiltered = false }: { data: OperationsDashboardV1; heatmap?: OperationsHeatmapV1; mapFiltered?: boolean }) {
  const hotspots = [...(mapFiltered ? [] : (data.maps?.heatmap?.hotspots ?? [])), ...(heatmap?.hotspots ?? [])].slice(0, 8);
  if (!hotspots.length) return null;

  return <BreakdownCard title={resolveLabel(data, 'hotspots', 'Zonas calientes')} items={hotspots} />;
}

function BreakdownCard({ title, items }: { title: string; items: OperationsBucketItem[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.slice(0, 8).map((item, index) => (
          <BreakdownRow key={bucketItemKey(item, index)} item={item} />
        ))}
      </CardContent>
    </Card>
  );
}

function BreakdownRow({ item }: { item: OperationsBucketItem }) {
  const value = itemValue(item);
  const percentage = readNumber(item.percentage, item.percent);
  const width = percentage !== undefined ? Math.max(0, Math.min(100, percentage)) : undefined;

  return (
    <div className="space-y-1 rounded-lg border px-3 py-2">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="min-w-0 truncate text-muted-foreground">{itemLabel(item)}</span>
        <span className="shrink-0 font-semibold">{formatNumber(value)}</span>
      </div>
      {width !== undefined ? (
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
        </div>
      ) : null}
    </div>
  );
}

/** Without an organization to check the destination against, the action is only described. */
function ActionItemRow({ item, tenantSlug }: { item: OperationsActionItem; tenantSlug?: string }) {
  const href = tenantSlug ? hrefDePendiente(actionHref(item), tenantSlug) : undefined;
  const title = asString(item.title) ?? asString(item.label) ?? 'Acción recomendada';
  const description = asString(item.description);
  const impact = asString(item.impact);

  return (
    <div className="rounded-lg border px-3 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{title}</p>
          {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {item.priority ? <Badge variant={priorityVariant(item.priority)}>{priorityLabel(item.priority)}</Badge> : null}
      </div>
      {impact || href ? <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        {href ? <Button asChild size="sm" variant="outline" className="min-h-11 sm:min-h-9"><Link to={href}>{asString(item.action_label) ?? 'Abrir'}<ChevronRight className="h-4 w-4" aria-hidden="true" /></Link></Button> : null}
        {impact ? <Badge variant="secondary">{impact}</Badge> : null}
      </div> : null}
    </div>
  );
}

function MiniList({ title, items }: { title: string; items: OperationsBucketItem[] }) {
  if (!items.length) return null;
  return (
    <div className="rounded-lg border px-3 py-2">
      <p className="text-sm font-medium">{title}</p>
      <div className="mt-2 space-y-1">
        {items.slice(0, 4).map((item, index) => (
          <div key={item.id || item.key || index} className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
            <span className="truncate">{sentence(itemLabel(item))}</span>
            <span className="font-semibold tabular-nums text-foreground">{formatNumber(itemValue(item))}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SinCubrir({ title, items }: { title: string; items: OperationsBucketItem[] }) {
  if (!items.length) return null;
  return (
    <div className="rounded-xl border border-border/70 bg-background p-3">
      <p className="text-sm font-semibold">{title}</p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {items.slice(0, 12).map((item, index) => {
          const cases = readNumber(item.count, item.value, item.total);
          return <li key={item.id || item.key || index} className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card px-2.5 py-1 text-sm">{sentence(itemLabel(item))}{cases !== undefined ? <strong className="tabular-nums">{formatNumber(cases)}</strong> : null}</li>;
        })}
      </ul>
    </div>
  );
}

function MetricMini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border bg-muted/20 px-2 py-1">
      <p className="truncate text-muted-foreground">{humanizeMetricLabel(label)}</p>
      <p className="font-semibold">{value}</p>
    </div>
  );
}

function humanizeMetricLabel(label: string) {
  const normalized = label.replace(/[_-]+/g, ' ').trim();
  if (!normalized) return 'Indicador';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export default OperationsDashboardPanel;
