import AbandonedCartRecoveryPanel from '@/components/cart/AbandonedCartRecoveryPanel';
import React, { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { apiClient } from '@/api/client';
import { AdminOrdersResponse, CrmOperatorAction, CrmReviewCard, Order, OrderOperationalSummary } from '@/types/unified';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ChevronDown, ChevronUp, Loader2, Maximize2, Package, Printer, Sparkles, Truck, CheckCircle, XCircle, Search, ShoppingBag, ShoppingCart, MessageCircle, Globe, ExternalLink, Plus, RefreshCw, Upload } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { getCommercialStageLabel, getCommercialStageTone, getCommercialToneClassName, normalizeChannelLabel } from '@/utils/orderCommercial';
import { AssistedRequestPanel } from '@/components/orders/AssistedRequestPanel';
import { OrderAmountBreakdown } from '@/components/orders/OrderAmountBreakdown';
import { formatOrderTotal } from '@/features/orders/orderAmounts';
import UploadOrderFromFile from '@/components/cart/UploadOrderFromFile';
import { buildTenantPath } from '@/utils/tenantPaths';
import { cn } from '@/lib/utils';
import IdentityAvatar from '@/components/identity/IdentityAvatar';
import { useUser } from '@/hooks/useUser';
import { readVerifiedOrganizationIdentity } from '@/utils/verifiedOrganizationIdentity';
import {captureChatbocSessionRevision,isChatbocSessionRevisionCurrent,subscribeChatbocSessionRevision} from '@/utils/chatbocSessionRevision';
import {ApiError,getErrorMessage} from '@/utils/api';
import {ViewState} from '@/components/app-shell/ViewState';
import { SolapasPanel, idSolapa } from '@/components/ui/solapas-panel';
import { EstadoPedido } from './EstadoPedido';
import { FilaPedido } from './FilaPedido';
import { DiaDePedidos } from './DiaDePedidos';
import { numeroDePedido } from './numeroDePedido';
import { colorDelEstado, momentoDe, nombreDelEstado, type Momento } from '@/features/orders/momentoDelPedido';

const CHANNEL_ICONS: Record<string, any> = {
  mercadolibre: ShoppingBag, // Represents a bag/store
  whatsapp: MessageCircle,
  tiendanube: Globe, // Represents a web store
  web: Globe,
  marketplace: ShoppingBag,
};

const CHANNEL_LABELS: Record<string, string> = {
  mercadolibre: "Mercado Libre",
  whatsapp: "WhatsApp",
  tiendanube: "Tienda Nube",
  web: "Tu web",
  marketplace: "Tienda pública",
  manual_admin: "Cargado a mano",
  phone: "Teléfono",
};

/** The day of whoever sells, in order: what came in, what has to leave, what is on its way. */
const MOMENTOS: Array<{ id: Momento; nombre: string }> = [
  { id: 'nuevos', nombre: 'Nuevos' },
  { id: 'despachar', nombre: 'Por despachar' },
  { id: 'camino', nombre: 'En camino' },
  { id: 'entregados', nombre: 'Entregados' },
  { id: 'cancelados', nombre: 'Cancelados' },
];

const ORDER_SUMMARY_ACTION_LABELS: Record<string, string> = {
  resolve_operator_review: 'Revisar lo que quedó pendiente',
  create_ready_orders: 'Crear pedidos listos',
  review_assisted_requests: 'Revisar lo que leyó el asistente',
  create_orders_from_assisted_requests: 'Crear los pedidos que leyó el asistente',
  reply_ready_assisted_requests: 'Responder los que están listos',
  monitor_orders: 'Seguir los pedidos en curso',
};

const AI_FILTER_VALUES = new Set(['all', 'assisted', 'needs_review', 'ready']);
const CHANNEL_FILTER_VALUES = new Set([
  'all',
  'mercadolibre',
  'whatsapp',
  'tiendanube',
  'marketplace',
  'manual_admin',
  'phone',
  'web',
]);

const normalizeAiFocusParam = (value: string | null): string => {
  const normalized = (value || '').trim().toLowerCase();
  if (!normalized) return 'all';
  if (['review', 'needs-review', 'needs_review', 'manual_review', 'pending_operator_review'].includes(normalized)) {
    return 'needs_review';
  }
  if (['ready', 'ready_to_reply', 'ready_for_confirmation', 'confirmation'].includes(normalized)) {
    return 'ready';
  }
  if (['assisted', 'ai', 'ia', 'commerce_assisted_orders'].includes(normalized)) {
    return 'assisted';
  }
  return AI_FILTER_VALUES.has(normalized) ? normalized : 'all';
};

const normalizeChannelParam = (value: string | null): string => {
  const normalized = (value || '').trim().toLowerCase();
  if (!normalized) return 'all';
  return CHANNEL_FILTER_VALUES.has(normalized) ? normalized : 'all';
};

const normalizeOrders = (raw: unknown): Order[] => {
  if (Array.isArray(raw)) return raw;

  if (raw && typeof raw === 'object') {
    // Try standard "pagination" structures: orders, results, data, items
    const candidate = (raw as any).orders ?? (raw as any).results ?? (raw as any).data ?? (raw as any).items;
    if (Array.isArray(candidate)) return candidate;
  }

  return [];
};

type OrdersClientWithSummary = typeof apiClient & {
  adminListOrdersWithSummary?: (tenantSlug: string, filters?: Record<string, any>) => Promise<AdminOrdersResponse>;
};

const listOrdersWithOptionalSummary = async (
  tenantSlug: string,
  filters?: Record<string, any>,
): Promise<AdminOrdersResponse> => {
  const client = apiClient as OrdersClientWithSummary;
  if (typeof client.adminListOrdersWithSummary === 'function') {
    return client.adminListOrdersWithSummary(tenantSlug, filters);
  }

  const orders = await client.adminListOrders(tenantSlug, filters);
  return { orders, count: orders.length, total: orders.length, sources: [], summary: null };
};

const getOrderCustomerProfile = (order: Order): Record<string, any> => {
  const raw = order as any;
  return raw.customer_profile || raw.customer_identity || raw.contact || {};
};

const getOrderCustomerName = (order: Order): string => {
  const profile = getOrderCustomerProfile(order);
  return profile.name || profile.display_name || (order as any).customerName || (order as any).contact_name || 'Cliente Final';
};

const getOrderCustomerPhone = (order: Order): string | undefined => {
  const profile = getOrderCustomerProfile(order);
  return profile.phone || (order as any).customerPhone || undefined;
};

const getOrderCustomerAvatar = (order: Order) => {
  const profile = getOrderCustomerProfile(order);
  const identity = profile.identity || (order as any).customer_identity || {};
  return {
    avatarUrl: profile.avatar_url || profile.avatarUrl || profile.picture || identity.avatar_url || identity.avatarUrl || identity.picture,
    source: profile.avatar_source || profile.avatarSource || identity.avatar_source || identity.avatarSource,
    consented: profile.avatar_consent ?? profile.avatarConsent ?? profile.profile_picture_consent ?? identity.avatar_consent ?? identity.avatarConsent ?? identity.profile_picture_consent,
  };
};

const assistedSummaryNumber = (order: Order, key: 'matched' | 'unmatched' | 'detected') => {
  const cardValue = order.crm_review_card?.summary?.[key];
  if (typeof cardValue === 'number' && Number.isFinite(cardValue)) return cardValue;
  const value = order.assisted_request?.match_summary?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
};

const hasArrayItems = (value: unknown): boolean => Array.isArray(value) && value.length > 0;

const assistedRequestRecord = (order: Order): Record<string, any> =>
  isRecord(order.assisted_request) ? (order.assisted_request as Record<string, any>) : {};

const crmReviewCardRecord = (order: Order): Record<string, any> =>
  isRecord(order.crm_review_card) ? (order.crm_review_card as Record<string, any>) : {};

const hasAssistedOrderContract = (order: Order): boolean => Boolean(order.assisted_request || order.crm_review_card);

const hasAssistedStructuredLines = (order: Order): boolean => {
  const request = assistedRequestRecord(order);
  const card = crmReviewCardRecord(order);
  return (
    hasArrayItems(card.lines) ||
    hasArrayItems(request.lines) ||
    hasArrayItems(request.crm_order_draft?.lines) ||
    hasArrayItems(request.crm_handoff?.draft_order?.lines)
  );
};

const hasAssistedExtractionIssue = (order: Order): boolean => {
  const request = assistedRequestRecord(order);
  const card = crmReviewCardRecord(order);
  const requestSource = isRecord(request.source) ? request.source : {};
  const cardSource = isRecord(card.source) ? card.source : {};
  return Boolean(
    request.extraction_error ||
      card.extraction_error ||
      requestSource.extraction_error ||
      cardSource.extraction_error ||
      request.provider_status === 'failed' ||
      card.provider_status === 'failed' ||
      requestSource.provider_status === 'failed' ||
      cardSource.provider_status === 'failed' ||
      hasArrayItems(request.row_errors) ||
      hasArrayItems(card.row_errors) ||
      hasArrayItems(request.structured_extraction?.row_errors) ||
      hasArrayItems(request.crm_order_draft?.row_errors),
  );
};

const isAssistedNeedsReview = (order: Order): boolean => {
  const request = assistedRequestRecord(order);
  const card = crmReviewCardRecord(order);
  const status = firstText(card.status, card.state, request.crm_state, request.status);
  return Boolean(
    card.needs_operator_review ||
      card.status === 'needs_review' ||
      card.priority === 'high' ||
      request.operator_pack?.needs_human_review ||
      request.operator_pack?.priority === 'high' ||
      assistedSummaryNumber(order, 'unmatched') > 0 ||
      hasAssistedExtractionIssue(order) ||
      ['needs_review', 'manual_review', 'pending_operator_review', 'ai_unavailable', 'failed', 'error'].includes(status || ''),
  );
};

const isAssistedReady = (order: Order): boolean => {
  if (!hasAssistedOrderContract(order) || isAssistedNeedsReview(order)) return false;
  const request = assistedRequestRecord(order);
  const card = crmReviewCardRecord(order);
  const explicitReady = card.status === 'ready_to_reply' || request.crm_state === 'ready_for_confirmation';
  const hasStructure = hasAssistedStructuredLines(order) || assistedSummaryNumber(order, 'detected') > 0 || assistedSummaryNumber(order, 'matched') > 0;
  return Boolean(explicitReady && hasStructure && assistedSummaryNumber(order, 'unmatched') === 0);
};

const crmStateLabel = (state?: string | null) => {
  if (state === 'manual_review' || state === 'ai_unavailable' || state === 'failed' || state === 'error') return 'Revisión manual';
  if (state === 'needs_review') return 'Para revisar';
  if (state === 'ready_to_reply') return 'Listo para responder';
  if (state === 'ready_for_confirmation') return 'Listo para confirmar';
  if (state === 'pending_operator_review') return 'Para revisar';
  return 'Leído por el asistente';
};

const crmOperationalStateLabel = (state?: string | null) => {
  if (state === 'ready_for_order_creation') return 'Listo para crear pedido';
  if (state === 'needs_catalog_resolution') return 'Falta elegir productos';
  if (state === 'needs_operator_review') return 'Para revisar';
  if (state === 'ready_to_reply') return 'Listo para responder';
  return state ? state.replace(/_/g, ' ') : null;
};

const getCrmOperatorActions = (order: Order): CrmOperatorAction[] => {
  const cardActions = order.crm_review_card?.operator_actions;
  if (Array.isArray(cardActions) && cardActions.length > 0) {
    return cardActions.filter(Boolean);
  }
  const requestActions = order.assisted_request?.crm_review_card?.operator_actions;
  if (Array.isArray(requestActions) && requestActions.length > 0) {
    return requestActions.filter(Boolean);
  }
  return [];
};

const getPrimaryCrmOperatorAction = (order: Order): CrmOperatorAction | null => {
  const actions = getCrmOperatorActions(order);
  if (actions.length === 0) return null;
  const primaryId = order.crm_review_card?.primary_action_id || order.assisted_request?.crm_review_card?.primary_action_id;
  if (primaryId) {
    const byPrimaryId = actions.find((action) => action.id === primaryId);
    if (byPrimaryId) return byPrimaryId;
  }
  return actions.find((action) => action.id === 'confirm_order_draft') || actions[0] || null;
};

const assistedConfirmActionLabel = (order: Order) => {
  const primaryActionLabel = textValue(getPrimaryCrmOperatorAction(order)?.label)?.trim();
  if (primaryActionLabel) return primaryActionLabel;
  const state = order.assisted_request?.crm_state;
  if (state === 'ready_for_confirmation') return 'Crear pedido';
  if (state === 'pending_operator_review') return 'Revisar y confirmar';
  return order.assisted_request ? 'Confirmar candidato' : 'Confirmar pedido';
};

const canConfirmOrderFromCrm = (order: Order): boolean =>
  !hasAssistedOrderContract(order) || isAssistedReady(order);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));

const textValue = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  return null;
};

const firstText = (...values: unknown[]) => {
  for (const value of values) {
    const text = textValue(value)?.trim();
    if (text) return text;
  }
  return null;
};

const summaryNumber = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const summaryActionLabel = (action?: string | null): string =>
  action ? ORDER_SUMMARY_ACTION_LABELS[action] || action.replace(/_/g, ' ') : 'Seguir los pedidos en curso';

type CrmReviewCardView = {
  title: string;
  summary: string | null;
  statusLabel: string | null;
  priorityLabel: string | null;
  nextStep: string | null;
  reasons: string[];
  metrics: Array<{ label: string; value: string }>;
};

const flattenSearchText = (value: unknown): string => {
  const primitive = textValue(value);
  if (primitive) return primitive;
  if (Array.isArray(value)) return value.map(flattenSearchText).filter(Boolean).join(' ');
  if (isRecord(value)) return Object.values(value).map(flattenSearchText).filter(Boolean).join(' ');
  return '';
};

const normalizeSearchText = (value: unknown) =>
  flattenSearchText(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const getAssistedPreview = (order: Order) => {
  const assistedRequest = order.assisted_request;
  return firstText(
    order.crm_review_card?.source?.text_preview,
    order.crm_review_card?.suggested_reply,
    assistedRequest?.customer_message,
    assistedRequest?.source?.text_preview,
    assistedRequest?.structured_extraction?.fields?.resumen,
    assistedRequest?.review_context?.summary,
    order.notes,
  );
};

const formatCardValue = (value: unknown): string | null => {
  const primitive = textValue(value)?.trim();
  if (primitive) return primitive;
  if (Array.isArray(value)) {
    return value.map(formatCardValue).filter(Boolean).join(', ') || null;
  }
  if (isRecord(value)) {
    const direct = firstText(value.label, value.text, value.value, value.summary, value.resumen);
    if (direct) return direct;
    const parts = Object.entries(value)
      .map(([key, item]) => {
        const formatted = formatCardValue(item);
        return formatted ? `${key.replace(/_/g, ' ')}: ${formatted}` : null;
      })
      .filter(Boolean);
    return parts.slice(0, 4).join(' - ') || null;
  }
  return null;
};

const normalizeReviewReasons = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map(formatCardValue)
    .filter((item): item is string => Boolean(item))
    .slice(0, 4);
};

const normalizeReviewMetrics = (value: unknown): Array<{ label: string; value: string }> => {
  if (Array.isArray(value)) {
    return value
      .filter(isRecord)
      .map((item) => {
        const label = firstText(item.label, item.title, item.key, item.name);
        const metricValue = formatCardValue(item.value ?? item.count ?? item.total ?? item.amount);
        return label && metricValue ? { label, value: metricValue } : null;
      })
      .filter((item): item is { label: string; value: string } => Boolean(item))
      .slice(0, 4);
  }

  if (!isRecord(value)) return [];
  return Object.entries(value)
    .map(([key, item]) => {
      const formatted = formatCardValue(item);
      return formatted ? { label: key.replace(/_/g, ' '), value: formatted } : null;
    })
    .filter((item): item is { label: string; value: string } => Boolean(item))
    .slice(0, 4);
};

const normalizeCrmReviewCard = (value: unknown): CrmReviewCardView | null => {
  if (!isRecord(value)) return null;
  const card = value as CrmReviewCard;
  const title = firstText(card.title, card.label, card.heading, card.name) || 'Resumen CRM';
  const summary =
    firstText(card.summary, card.resumen, card.description, card.review_summary, card.text) ||
    formatCardValue(card.summary) ||
    formatCardValue(card.resumen);
  const statusLabel = firstText(card.status_label, card.status, card.state, card.crm_state);
  const priorityLabel = firstText(card.priority_label, card.priority, card.urgency);
  const nextStep = firstText(card.recommended_next_step, card.next_step, card.next_action, card.action);
  const reasons = [
    ...normalizeReviewReasons(card.review_reasons),
    ...normalizeReviewReasons(card.reasons),
    ...normalizeReviewReasons(card.highlights),
  ].slice(0, 4);
  const metrics = [
    ...normalizeReviewMetrics(card.metrics),
    ...normalizeReviewMetrics(card.kpis),
    ...normalizeReviewMetrics(card.summary_metrics),
  ].slice(0, 4);

  if (!summary && !statusLabel && !priorityLabel && !nextStep && reasons.length === 0 && metrics.length === 0) {
    return null;
  }

  return { title, summary, statusLabel, priorityLabel, nextStep, reasons, metrics };
};

const getCrmReviewCard = (order: Order): CrmReviewCardView | null => {
  const rawOrder = order as unknown as Record<string, unknown>;
  const assistedRequest = order.assisted_request as (Record<string, unknown> | null | undefined);
  const metadata = isRecord(order.metadata) ? order.metadata : {};
  const metadataCrm = isRecord(metadata.crm) ? metadata.crm : {};
  const operatorPack = isRecord(assistedRequest?.operator_pack) ? assistedRequest.operator_pack : {};
  const sources = [
    order.crm_review_card,
    rawOrder.crm_review_card,
    assistedRequest?.crm_review_card,
    operatorPack.crm_review_card,
    metadata.crm_review_card,
    metadataCrm.review_card,
  ];

  for (const source of sources) {
    const normalized = normalizeCrmReviewCard(source);
    if (normalized) return normalized;
  }
  return null;
};

const getFollowUpCode = (order: Order) => order.assisted_request?.public_follow_up?.tracking?.code || null;

const buildOrderSearchText = (order: Order) => {
  const assistedRequest = order.assisted_request;
  const profile = (order as any).customer_profile || {};
  return normalizeSearchText([
    order.id,
    order.externalId,
    (order as any).market_order_id,
    (order as any).order_id,
    order.contact_name,
    order.customerName,
    order.customerPhone,
    order.customerEmail,
    profile.name,
    profile.phone,
    profile.email,
    profile.contact_key,
    profile.channel_group,
    order.items,
    order.crm_review_card?.reference,
    order.crm_review_card?.request_kind_label,
    order.crm_review_card?.recommended_next_step,
    order.crm_review_card?.suggested_reply,
    order.crm_review_card?.source?.text_preview,
    order.crm_review_card?.lines,
    order.crm_review_card?.unmatched_items,
    assistedRequest?.request_kind_label,
    assistedRequest?.customer_message,
    assistedRequest?.source?.text_preview,
    assistedRequest?.structured_extraction?.fields,
    assistedRequest?.unmatched_items,
    getCrmReviewCard(order),
    getFollowUpCode(order),
    order.notes,
  ]);
};

const resolveUpdatedOrder = (current: Order, response: unknown, fallbackStatus: string): Order => {
  const candidate = isRecord(response)
    ? (isRecord(response.order) ? response.order : isRecord(response.data) ? response.data : response)
    : null;
  return candidate ? ({ ...current, ...candidate } as Order) : { ...current, status: fallbackStatus as any };
};

const getShippingInfo = (order: Order) => {
  const raw = order as any;
  const metadata = isRecord(order.metadata) ? order.metadata : {};
  const delivery = isRecord(metadata.delivery)
    ? metadata.delivery
    : isRecord(metadata.envio)
      ? metadata.envio
      : isRecord(metadata.shipping)
        ? metadata.shipping
        : isRecord(raw.delivery)
          ? raw.delivery
          : isRecord(raw.envio)
            ? raw.envio
            : isRecord(raw.shipping)
              ? raw.shipping
              : {};
  const fields = isRecord(order.assisted_request?.structured_extraction?.fields)
    ? order.assisted_request?.structured_extraction?.fields
    : {};
  const method = firstText(
    raw.shipping_method,
    raw.metodo_envio,
    raw.delivery_method,
    delivery.method,
    delivery.metodo,
    fields?.metodo_envio,
    fields?.tipo_envio,
  );
  const address = firstText(
    raw.shipping_address,
    raw.direccion_envio,
    raw.address,
    raw.direccion,
    delivery.address,
    delivery.direccion,
    fields?.direccion,
    fields?.domicilio,
  );
  const notes = firstText(
    raw.shipping_notes,
    raw.referencias_envio,
    delivery.notes,
    delivery.notas,
    fields?.referencias,
    fields?.observaciones,
  );
  return {
    hasData: Boolean(method || address || notes),
    method: method || (address ? 'Entrega a coordinar' : 'Sin datos de envío'),
    address,
    notes,
  };
};

const CrmReviewCardSummary = ({ card, compact = false }: { card: CrmReviewCardView; compact?: boolean }) => (
  <div
    className={cn(
      'rounded-lg border border-border/70 bg-muted/30 text-foreground',
      compact ? 'p-2 text-xs' : 'p-4 text-sm',
    )}
  >
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Sparkles className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
          <p className="font-semibold">{card.title}</p>
        </div>
        {card.summary ? (
          <p className={cn('mt-1 text-muted-foreground', compact ? 'line-clamp-2' : 'leading-6')}>
            {card.summary}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-wrap gap-1.5">
        {card.statusLabel ? <Badge variant="outline" className="bg-background/80">{card.statusLabel}</Badge> : null}
        {card.priorityLabel ? <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-200">{card.priorityLabel}</Badge> : null}
      </div>
    </div>
    {card.nextStep ? (
      <p className={cn('mt-2 font-medium', compact && 'line-clamp-1')}>
        Próximo paso: {card.nextStep}
      </p>
    ) : null}
    {!compact && (card.reasons.length > 0 || card.metrics.length > 0) ? (
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {card.reasons.length > 0 ? (
          <div className="rounded-md border border-border/70 bg-background/70 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Motivos</p>
            <ul className="mt-2 space-y-1">
              {card.reasons.map((reason) => (
                <li key={reason} className="text-sm">{reason}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {card.metrics.length > 0 ? (
          <div className="rounded-md border border-border/70 bg-background/70 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Datos clave</p>
            <div className="mt-2 grid gap-1.5">
              {card.metrics.map((metric) => (
                <div key={`${metric.label}-${metric.value}`} className="flex justify-between gap-3 text-sm">
                  <span className="capitalize text-muted-foreground">{metric.label}</span>
                  <span className="font-semibold">{metric.value}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    ) : null}
  </div>
);

const REGISTROS: Record<string, string> = { pyme_pedido: 'el pedido', market_order: 'la venta en tu tienda' };

const CrmOperatorActionsPanel = ({
  order,
  onStatusChange,
}: {
  order: Order;
  onStatusChange: (orderId: string | number, newStatus: string) => void;
}) => {
  const actions = getCrmOperatorActions(order).filter((action) => action && (action.id || action.label)).slice(0, 4);
  const operationalStateLabel = crmOperationalStateLabel(order.crm_review_card?.operational_state);
  if (actions.length === 0) return null;

  return (
    <div
      data-testid="crm-operator-actions"
      className="rounded-lg border border-border/70 bg-muted/30 p-4 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">Acciones operativas</p>
          <p className="text-xs text-muted-foreground">
            Qué hacer con lo que llegó: confirmarlo, completarlo o pasarlo a una persona.
          </p>
        </div>
        {operationalStateLabel ? (
          <Badge variant="outline" className="bg-background/80">
            {operationalStateLabel}
          </Badge>
        ) : null}
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {actions.map((action) => {
          const label = textValue(action.label || action.id) || 'Acción';
          const description = textValue(action.description);
          const targetStatus = textValue(action.target_status);
          const href = textValue(action.href);
          const enabled = action.enabled !== false;
          const canExecuteStatusAction = enabled && action.requires_review !== true;
          const isStatusAction = action.type === 'status_transition' && Boolean(targetStatus);
          const creates = Array.isArray(action.creates) ? action.creates.filter(Boolean) : [];

          return (
            <div key={`${action.id || label}-${targetStatus || href || 'action'}`} className="rounded-md border border-border/70 bg-background/80 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{label}</p>
                {action.requires_review ? (
                  <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-200">
                    Requiere revisión
                  </Badge>
                ) : null}
              </div>
              {description ? <p className="mt-1 text-xs text-muted-foreground">{description}</p> : null}
              {creates.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1">
                  {creates.map((record) => (
                    <Badge key={String(record)} variant="outline" className="bg-background/80 text-[11px]">
                      Crea {REGISTROS[String(record)] || String(record).replace(/_/g, ' ')}
                    </Badge>
                  ))}
                </div>
              ) : null}
              <div className="mt-3">
                {isStatusAction && targetStatus ? (
                  <Button
                    size="sm"
                    disabled={!canExecuteStatusAction}
                    title={
                      canExecuteStatusAction
                        ? undefined
                        : textValue(action.disabled_reason) || 'Primero elegí el producto del catálogo y terminá la revisión.'
                    }
                    onClick={() => onStatusChange(order.id, targetStatus)}
                  >
                    Ejecutar acción
                  </Button>
                ) : href ? (
                  <Button size="sm" variant="outline" asChild>
                    <a href={href} target="_blank" rel="noreferrer">
                      {label}
                    </a>
                  </Button>
                ) : (
                  <Badge variant="outline" className={enabled ? 'bg-background/80' : 'opacity-60'}>
                    {enabled ? 'Disponible' : 'No disponible'}
                  </Badge>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const PedidosPage = ({ tenantSlug: currentSlug }: { tenantSlug: string }) => {
  const { user, loading: profileLoading, organizationProfileVerified, hasVerifiedSession } = useUser();
  const sessionRevision=useSyncExternalStore(subscribeChatbocSessionRevision,captureChatbocSessionRevision,captureChatbocSessionRevision);
  const canRead=Boolean(currentSlug&&hasVerifiedSession===true&&(user?.id||user?.email));
  const authorityKey=JSON.stringify([currentSlug,user?.id??user?.email??null,hasVerifiedSession===true,sessionRevision]);
  const authorityEpoch=useRef({key:authorityKey,epoch:0});
  if(authorityEpoch.current.key!==authorityKey)authorityEpoch.current={key:authorityKey,epoch:authorityEpoch.current.epoch+1};
  const readScope=JSON.stringify([authorityKey,authorityEpoch.current.epoch]);
  const organization = readVerifiedOrganizationIdentity(user, {
    hasVerifiedSession, profileVerified: organizationProfileVerified, loading: Boolean(profileLoading),
  });
  const organizationType = organization?.tenantSlug === currentSlug ? organization.organizationType : null;
  const isGovernment = organizationType === 'municipio' || organizationType === 'gobierno';
  const isSchool = organizationType === 'colegio';
  const isCompany = organizationType === 'empresa' || organizationType === 'pyme';
  const pageTitle = isGovernment ? 'Pedidos institucionales'
    : isSchool ? 'Pedidos de la institución'
    : isCompany ? 'Pedidos y ventas' : 'Pedidos';
  const pageDescription = isGovernment ? 'Consultá y gestioná los pedidos institucionales de esta organización.'
    : isSchool ? 'Consultá y gestioná los pedidos de la institución educativa.'
    : isCompany ? 'Consultá y gestioná los pedidos de tu empresa.'
    : 'Consultá el estado de los pedidos registrados para esta organización.';
  const active = useRef(true);
  const scope = useRef({ slug: currentSlug, key:readScope,generation: 0 });
  if (scope.current.key !== readScope) scope.current = { slug: currentSlug,key:readScope, generation: scope.current.generation + 1 };
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const captureCurrentScope = () => {
    const generation = scope.current.generation;
    return () => canRead && active.current && scope.current.key===readScope && scope.current.generation === generation&&isChatbocSessionRevisionCurrent(sessionRevision);
  };
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryString = searchParams.toString();
  const initialSearchTerm = searchParams.get('q') || searchParams.get('search') || '';
  const requestedOrderId = searchParams.get('order_id') || searchParams.get('id') || searchParams.get('pedido_id') || '';
  const hasOperationalDeepLink = Boolean(
    searchParams.get('focus') ||
      searchParams.get('queue') ||
      searchParams.get('ai') ||
      searchParams.get('channel') ||
      searchParams.get('canal') ||
      initialSearchTerm ||
      requestedOrderId,
  );
  const [ordersState,setOrdersState]=useState<{scope:string;items:Order[];summary:OrderOperationalSummary|null}|null>(null);
  const orders=ordersState?.scope===readScope?ordersState.items:[];
  const ordersSummary=ordersState?.scope===readScope?ordersState.summary:null;
  const setOrders=(next:React.SetStateAction<Order[]>)=>setOrdersState(previous=>({scope:readScope,items:typeof next==='function'?next(previous?.scope===readScope?previous.items:[]):next,summary:previous?.scope===readScope?previous.summary:null}));
  const setOrdersSummary=(summary:OrderOperationalSummary|null)=>setOrdersState(previous=>({scope:readScope,items:previous?.scope===readScope?previous.items:[],summary}));
  const [readState,setReadState]=useState<{scope:string;loading:boolean;error:string|null;denied:boolean}|null>(null);
  const loading=canRead&&(!readState||readState.scope!==readScope||readState.loading);
  const currentError=readState?.scope===readScope?readState.error:null;
  const loadAttempt=useRef({scope:readScope,id:0,pending:false});
  if(loadAttempt.current.scope!==readScope)loadAttempt.current={scope:readScope,id:0,pending:false};
  const [searchTerm, setSearchTerm] = useState(() => initialSearchTerm);
  const [channelFilter, setChannelFilter] = useState<string>(() =>
    normalizeChannelParam(searchParams.get('channel') || searchParams.get('canal')),
  );
  const [aiFilter, setAiFilter] = useState<string>(() =>
    normalizeAiFocusParam(searchParams.get('focus') || searchParams.get('queue') || searchParams.get('ai')),
  );
  const [momentoFilter, setMomentoFilter] = useState<Momento | null>(() => MOMENTOS.find(({ id }) => id === searchParams.get('momento'))?.id ?? null);
  const [selectedOrderState,setSelectedOrderState]=useState<{scope:string;order:Order|null}|null>(null);
  const selectedOrder=selectedOrderState?.scope===readScope?selectedOrderState.order:null;
  const setSelectedOrder=(order:Order|null)=>setSelectedOrderState({scope:readScope,order});
  const [activeTab, setActiveTab] = useState<'pedidos' | 'abandonados'>('pedidos');

  // Manual Order State
  const [createDialog,setCreateDialog]=useState<{scope:string;open:boolean}|null>(null);
  const isCreateOpen=createDialog?.scope===readScope&&createDialog.open;
  const setIsCreateOpen=(open:boolean)=>setCreateDialog({scope:readScope,open});
  const [assistedDialog,setAssistedDialog]=useState<{scope:string;open:boolean}|null>(null);
  const isAssistedUploadOpen=assistedDialog?.scope===readScope&&assistedDialog.open;
  const setIsAssistedUploadOpen=(open:boolean)=>setAssistedDialog({scope:readScope,open});
  const [createLoadingState,setCreateLoadingState]=useState<{scope:string;value:boolean}|null>(null);
  const createLoading=createLoadingState?.scope===readScope&&createLoadingState.value;
  const setCreateLoading=(value:boolean)=>setCreateLoadingState({scope:readScope,value});
  const emptyItem={contact_name:'',product_name:'',price:'',quantity:'1'};
  const [newItemState,setNewItemState]=useState<{scope:string;item:typeof emptyItem}|null>(null);
  const newItem=newItemState?.scope===readScope?newItemState.item:emptyItem;
  const setNewItem=(item:typeof emptyItem)=>setNewItemState({scope:readScope,item});
  const [catalogPending,setCatalogPending]=useState<{scope:string;key:string|null}|null>(null);
  const resolvingCatalogCandidateKey=catalogPending?.scope===readScope?catalogPending.key:null;
  const setResolvingCatalogCandidateKey=(key:string|null)=>setCatalogPending({scope:readScope,key});

  useEffect(() => {
    if (canRead) {
      loadOrders();
    }
  }, [readScope]);

  useEffect(() => {
    const nextSearchTerm = searchParams.get('q') || searchParams.get('search') || '';
    const nextChannelFilter = normalizeChannelParam(searchParams.get('channel') || searchParams.get('canal'));
    const nextAiFilter = normalizeAiFocusParam(searchParams.get('focus') || searchParams.get('queue') || searchParams.get('ai'));

    setSearchTerm((current) => (current === nextSearchTerm ? current : nextSearchTerm));
    setChannelFilter((current) => (current === nextChannelFilter ? current : nextChannelFilter));
    setAiFilter((current) => (current === nextAiFilter ? current : nextAiFilter));
    setSelectedOrder(null);
  }, [queryString, searchParams]);

  const loadOrders = async () => {
    if(!canRead)return;
    const isCurrent = captureCurrentScope();
    const attempt=++loadAttempt.current.id;loadAttempt.current.pending=true;
    const currentRead=()=>isCurrent()&&loadAttempt.current.scope===readScope&&loadAttempt.current.id===attempt;
    setReadState({scope:readScope,loading:true,error:null,denied:false});
    try {
      if (!currentSlug) return;

      const data = await listOrdersWithOptionalSummary(currentSlug, { status: 'all', limit: 100 });
      if (!currentRead()) return;
      if(!Array.isArray(data.orders))throw new Error('La respuesta de pedidos no pudo validarse.');
      const normalized = normalizeOrders(data.orders);
      setOrders(normalized);
      setOrdersSummary(data.summary ?? null);
    } catch (error) {
      if (!currentRead()) return;
      const denied=error instanceof ApiError&&(error.status===401||error.status===403);
      if(denied){setOrders([]);setOrdersSummary(null);setSelectedOrder(null);}
      setReadState({scope:readScope,loading:false,error:getErrorMessage(error,'No pudimos cargar los pedidos.'),denied});
    } finally {
      if(currentRead()){loadAttempt.current.pending=false;setReadState(previous=>previous?.scope===readScope?{...previous,loading:false}:previous);}
    }
  };
  const reloadOrders=()=>{if(loadAttempt.current.pending)return;return loadOrders();};

  const [saving,setSaving]=useState<{scope:string;id:string|number|null}|null>(null);
  const savingOrderId=saving?.scope===readScope?saving.id:null;
  const setSavingOrderId=(id:string|number|null)=>setSaving({scope:readScope,id});
  const handleStatusChange = async (orderId: string | number, newStatus: string) => {
    if (!currentSlug) return;
    const isCurrent = captureCurrentScope();
    if(!isCurrent())return;
    const original = (Array.isArray(orders) ? orders : []).find((order) => order.id === orderId) ?? (selectedOrder?.id === orderId ? selectedOrder : null);
    if (!original || savingOrderId !== null) return;
    const show = (next: Order) => {
      setOrders((current) => (Array.isArray(current) ? current : []).map((order) => (order.id === orderId ? next : order)));
      setSelectedOrderState((current) => (current?.scope === readScope && current.order?.id === orderId ? { scope: readScope, order: next } : current));
    };
    // The person sees the step done at once; the server confirms behind and, if it refuses, the order goes back.
    show({ ...original, status: newStatus as Order['status'] });
    setSavingOrderId(orderId);
    try {
      const response = await apiClient.adminUpdateOrder(currentSlug, orderId, { status: newStatus });
      if (!isCurrent()) return;
      show(resolveUpdatedOrder(original, response, newStatus));
    } catch (error) {
      if (!isCurrent()) return;
      console.error('Failed to update status', error);
      show(original);
      toast.error("No se pudo actualizar el estado. El pedido no fue modificado.");
    } finally {
      if (isCurrent()) setSavingOrderId(null);
    }
  };

  const handleResolveCatalogCandidate = async (
    order: Order,
    payload: {
      lineId?: string | null;
      sourceName: string;
      catalogItemId: string | number;
      candidateName: string;
    },
  ) => {
    if (!currentSlug) return;
    const isCurrent = captureCurrentScope();
    if(!isCurrent())return;
    const resolutionKey = `${payload.lineId || payload.sourceName}:${payload.catalogItemId}`;
    setResolvingCatalogCandidateKey(resolutionKey);
    try {
      const response = await apiClient.adminUpdateOrder(currentSlug, order.id, {
        catalog_resolutions: [
          {
            line_id: payload.lineId,
            source_name: payload.sourceName,
            catalog_item_id: payload.catalogItemId,
          },
        ],
      });
      if (!isCurrent()) return;
      const updated = resolveUpdatedOrder(order, response, order.status);
      setOrders((currentOrders) => currentOrders.map((item) => (item.id === order.id ? resolveUpdatedOrder(item, response, item.status) : item)));
      if (selectedOrder && selectedOrder.id === order.id) {
        setSelectedOrder(updated);
      }
      toast.success(`Catalogo vinculado: ${payload.sourceName} -> ${payload.candidateName}`);
    } catch (error) {
      if (!isCurrent()) return;
      console.error('Failed to resolve catalog candidate', error);
      toast.error('No se pudo vincular el producto del catálogo.');
    } finally {
      if (isCurrent()) setResolvingCatalogCandidateKey(null);
    }
  };

  const handleCreateOrder = async () => {
    if (!currentSlug) return;
    const isCurrent = captureCurrentScope();
    if(!isCurrent())return;
    if (!newItem.contact_name || !newItem.product_name || !newItem.price) {
      toast.error("Complete los campos obligatorios");
      return;
    }

    setCreateLoading(true);
    try {
      const payload = {
        contact_name: newItem.contact_name,
        items: [{
          name: newItem.product_name,
          price: parseFloat(newItem.price),
          quantity: parseInt(newItem.quantity) || 1,
        }],
      };

      await apiClient.adminCreateOrder(currentSlug, payload);
      if (!isCurrent()) return;
      toast.success("Pedido creado correctamente");
      setIsCreateOpen(false);
      setNewItem({ contact_name: '', product_name: '', price: '', quantity: '1' });
      loadOrders(); // Refresh list
    } catch (error) {
      if (!isCurrent()) return;
      console.error("Create order failed", error);
      toast.error("Error al crear el pedido");
    } finally {
      if (isCurrent()) setCreateLoading(false);
    }
  };

  const handleAssistedUploadProcessed = () => {
    if(!captureCurrentScope()())return;
    toast.success('Solicitud IA creada en el CRM');
    setAiFilter('assisted');
    setIsAssistedUploadOpen(false);
    loadOrders();
  };

  const safeOrders = Array.isArray(orders) ? orders : [];
  const assistedOrders = safeOrders.filter(hasAssistedOrderContract);
  const assistedNeedsReview = assistedOrders.filter(isAssistedNeedsReview);
  const assistedReady = assistedOrders.filter(isAssistedReady);
  const summaryAssistedTotal = summaryNumber(ordersSummary?.assisted_requests, assistedOrders.length);
  const summaryNeedsReviewTotal = summaryNumber(ordersSummary?.needs_operator_review, assistedNeedsReview.length);
  const summaryReadyTotal = summaryNumber(ordersSummary?.ready_for_order_creation, assistedReady.length);
  const summaryReadyToReplyTotal = summaryNumber(ordersSummary?.ready_to_reply, 0);
  const summaryPrimaryAction = summaryActionLabel(ordersSummary?.crm_focus?.primary_next_action);

  const totalDelServidor = summaryNumber(ordersSummary?.total, safeOrders.length);
  const masQueLosCargados = totalDelServidor > safeOrders.length;
  const siguienteDelServidor = Boolean(ordersSummary?.crm_focus?.primary_next_action && ordersSummary.crm_focus.primary_next_action !== 'monitor_orders');
  const quedaPorDecir = masQueLosCargados || summaryReadyToReplyTotal > 0 || siguienteDelServidor;
  const momentos = MOMENTOS.map((momento) => ({ ...momento, cuantos: safeOrders.filter((order) => momentoDe(order.status) === momento.id).length }));
  const filteredOrders = safeOrders.filter(o => {
    const normalizedSearch = normalizeSearchText(searchTerm);
    const matchesSearch = !normalizedSearch || buildOrderSearchText(o).includes(normalizedSearch);
    const orderChannel = o.crm_review_card?.source?.channel || o.assisted_request?.source?.channel || (o as any).channel || (o as any).commercial_state?.channel;
    const matchesChannel = channelFilter === 'all' || orderChannel === channelFilter;
    const matchesAi =
      aiFilter === 'all' ||
      (aiFilter === 'assisted' && hasAssistedOrderContract(o)) ||
      (aiFilter === 'needs_review' && isAssistedNeedsReview(o)) ||
      (aiFilter === 'ready' && isAssistedReady(o));
    const matchesMoment = !momentoFilter || momentoDe(o.status) === momentoFilter;
    return matchesSearch && matchesChannel && matchesAi && matchesMoment;
  });
  const selectedPosition = selectedOrder ? filteredOrders.findIndex((order) => order.id === selectedOrder.id) : -1;
  const orderHeading = useRef<HTMLHeadingElement>(null);
  const closeOrder = () => { if (window.history.state?.pedidoAbierto) window.history.back(); else setSelectedOrder(null); };
  useEffect(() => {
    const volver = () => {
      if (window.history.state?.pedidoAbierto) return;
      const abierto = document.querySelector<HTMLButtonElement>('[data-pedido-posicion][aria-pressed="true"]');
      setSelectedOrderState((current) => (current?.order && window.innerWidth < 768 ? { ...current, order: null } : current));
      requestAnimationFrame(() => abierto?.focus());
    };
    window.addEventListener('popstate', volver);
    return () => window.removeEventListener('popstate', volver);
  }, []);
  const openOrder = (order?: Order) => {
    if (!order || !captureCurrentScope()()) return;
    if (window.innerWidth < 768 && !selectedOrder) {
      // On a phone the order takes the place of the list, and "back" returns to it.
      window.history.pushState({ ...window.history.state, pedidoAbierto: true }, '');
      requestAnimationFrame(() => orderHeading.current?.focus());
    }
    setSelectedOrder(order);
  };
  const selectedShippingInfo = selectedOrder ? getShippingInfo(selectedOrder) : null;
  const selectedAssistedCrmState = selectedOrder?.crm_review_card?.status || selectedOrder?.assisted_request?.crm_state || null;
  const selectedCrmReviewCard = selectedOrder ? getCrmReviewCard(selectedOrder) : null;
  const selectedCustomerProfile = selectedOrder ? getOrderCustomerProfile(selectedOrder) : {};
  const selectedCustomerName = selectedOrder ? getOrderCustomerName(selectedOrder) : 'Consumidor Final';
  const selectedCanConfirmOrder = selectedOrder ? canConfirmOrderFromCrm(selectedOrder) : false;
  const selectedCustomerAvatar = selectedOrder
    ? getOrderCustomerAvatar(selectedOrder)
    : { avatarUrl: undefined, source: undefined, consented: undefined };
  const selectedCustomerPhone = selectedCustomerProfile.phone || (selectedOrder as any)?.customerPhone || 'Sin teléfono';
  const selectedCustomerEmail = selectedCustomerProfile.email || (selectedOrder as any)?.customerEmail || 'Sin email';

  useEffect(() => {
    if (!hasOperationalDeepLink || loading || selectedOrder || !filteredOrders.length) return;
    if (typeof window !== 'undefined' && window.innerWidth < 768) return;

    const requested = requestedOrderId
      ? filteredOrders.find((order) => String(order.id) === String(requestedOrderId))
      : null;
    setSelectedOrder(requested || filteredOrders[0]);
  }, [filteredOrders, hasOperationalDeepLink, loading, requestedOrderId, selectedOrder]);

  return (
    <div className="mx-auto flex h-[calc(100dvh-6rem)] min-h-[32rem] w-full max-w-7xl flex-col gap-3 p-3 md:p-4">
      {selectedOrder ? <h1 className="sr-only md:hidden">{pageTitle}</h1> : null}
      <div className={cn('flex flex-none flex-wrap items-center justify-between gap-3', selectedOrder && 'hidden md:flex')}>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{pageTitle}</h1>
          <p className="hidden text-sm text-muted-foreground sm:block">{pageDescription}</p>
        </div>
        <div className="flex gap-2">
            <Dialog open={isAssistedUploadOpen} onOpenChange={setIsAssistedUploadOpen}>
                <DialogTrigger asChild>
                    <Button variant="outline" className="min-h-11">
                        <Upload aria-hidden="true" /><span>Cargar nota<span className="hidden sm:inline"> con IA</span></span>
                    </Button>
                </DialogTrigger>
                <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-5xl">
                    <DialogHeader>
                        <DialogTitle>Cargar una nota con ayuda del asistente</DialogTitle>
                        <DialogDescription>
                            Subí una foto, una boleta, una nota a mano o una lista: el asistente la transforma en un pedido para que lo revises antes de responder.
                        </DialogDescription>
                    </DialogHeader>
                    <UploadOrderFromFile
                      tenantSlug={currentSlug}
                      variant="crm"
                      onProcessed={handleAssistedUploadProcessed}
                    />
                </DialogContent>
            </Dialog>

            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogTrigger asChild>
                    <Button className="min-h-11" data-atajo="n" data-atajo-nombre="Nuevo pedido" aria-keyshortcuts="n">
                        <Plus aria-hidden="true" /> Nuevo pedido
                    </Button>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Nuevo pedido</DialogTitle>
                        <DialogDescription>Anotá una venta que hiciste por teléfono o en el local.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <div className="space-y-2">
                            <Label>Nombre del Cliente</Label>
                            <Input aria-label="Nombre del Cliente"
                                value={newItem.contact_name}
                                onChange={e => setNewItem({...newItem, contact_name: e.target.value})}
                                placeholder="Juan Pérez"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Producto</Label>
                            <Input aria-label="Producto"
                                value={newItem.product_name}
                                onChange={e => setNewItem({...newItem, product_name: e.target.value})}
                                placeholder="Producto ejemplo"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>Precio Unitario</Label>
                                <Input aria-label="Precio Unitario"
                                    type="number"
                                    value={newItem.price}
                                    onChange={e => setNewItem({...newItem, price: e.target.value})}
                                    placeholder="0.00"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>Cantidad</Label>
                                <Input aria-label="Cantidad"
                                    type="number"
                                    value={newItem.quantity}
                                    onChange={e => setNewItem({...newItem, quantity: e.target.value})}
                                    placeholder="1"
                                />
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Cancelar</Button>
                        <Button onClick={handleCreateOrder} disabled={createLoading}>
                            {createLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}
                            Crear
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </div>
      </div>

      <SolapasPanel nombre="Partes de pedidos" panelId="pedidos-parte" variante="secundaria" activa={activeTab} onCambiar={(id) => setActiveTab(id as 'pedidos' | 'abandonados')}
        className={cn('flex-none', selectedOrder && 'hidden md:flex')} solapas={[{ id: 'pedidos', label: 'Pedidos', icon: Package }, { id: 'abandonados', label: 'Carritos sin terminar', icon: ShoppingCart }]} />

      {activeTab === 'abandonados' ? <div id="pedidos-parte" role="tabpanel" aria-labelledby={idSolapa('pedidos-parte', 'abandonados', 'secundaria')} className="min-h-0 flex-1 overflow-y-auto"><AbandonedCartRecoveryPanel tenantSlug={currentSlug} /></div> : (
      <div id="pedidos-parte" role="tabpanel" aria-labelledby={idSolapa('pedidos-parte', 'pedidos', 'secundaria')} className="flex min-h-0 flex-1 flex-col gap-3">
      <div className={cn('flex flex-none flex-wrap items-center gap-2', selectedOrder && 'hidden md:flex')}>
        <div role="group" aria-label="Filtrar por momento del pedido" className="flex max-w-full gap-1 overflow-x-auto rounded-xl border border-border/70 bg-muted/40 p-1">
          {[{ id: null, nombre: 'Todos', cuantos: safeOrders.length }, ...momentos].map(({ id, nombre, cuantos }) => (
            <button key={nombre} type="button" aria-pressed={momentoFilter === id} onClick={() => setMomentoFilter(id)}
              className={cn('inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm transition-colors sm:min-h-9', momentoFilter === id ? 'bg-card font-semibold text-foreground shadow-[var(--sombra-plana)]' : 'text-muted-foreground hover:text-foreground')}>
              {nombre}<span className={cn('tabular-nums', momentoFilter === id ? 'text-primary' : '')}>{cuantos}</span>
            </button>
          ))}
        </div>
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input aria-label="Buscar pedido" data-atajo="/" data-atajo-nombre="Buscar un pedido" aria-keyshortcuts="/" placeholder="Cliente, producto o número" className="h-11 pl-9" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
        </div>
        <Select value={channelFilter} onValueChange={setChannelFilter}>
          <SelectTrigger aria-label="Filtrar por canal" className="h-11 w-full sm:w-44"><SelectValue placeholder="Canal" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los canales</SelectItem>
            <SelectItem value="mercadolibre">Mercado Libre</SelectItem>
            <SelectItem value="whatsapp">WhatsApp</SelectItem>
            <SelectItem value="tiendanube">Tienda Nube</SelectItem>
            <SelectItem value="marketplace">Tienda pública</SelectItem>
            <SelectItem value="manual_admin">Cargado a mano</SelectItem>
            <SelectItem value="phone">Teléfono</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {quedaPorDecir || summaryAssistedTotal || summaryNeedsReviewTotal || summaryReadyTotal || aiFilter !== 'all' ? (
        <div data-testid="orders-operational-summary" className={cn('flex flex-none flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground', selectedOrder && 'hidden md:flex')}>
          {summaryAssistedTotal || summaryNeedsReviewTotal || summaryReadyTotal || aiFilter !== 'all' ? (
            <div role="group" aria-label="Lo que leyó el asistente" className="flex flex-wrap gap-1.5">
              {([['assisted', 'Leídos por el asistente', summaryAssistedTotal, 'Filtrar solicitudes IA', 'border-primary/40 bg-primary/5'], ['needs_review', 'Para revisar', summaryNeedsReviewTotal, 'Filtrar solicitudes IA para revisar', 'border-amber-500/50 bg-amber-500/10'], ['ready', 'Listos para confirmar', summaryReadyTotal, 'Filtrar solicitudes IA listas para confirmar', 'border-emerald-500/50 bg-emerald-500/10']] as const).map(([id, nombre, cuantos, etiqueta, tono]) => (
                <button key={id} type="button" aria-label={etiqueta} aria-pressed={aiFilter === id} onClick={() => setAiFilter(aiFilter === id ? 'all' : id)}
                  className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm text-foreground transition-shadow sm:min-h-9', tono, aiFilter === id && 'ring-2 ring-primary')}>
                  {nombre}<strong className="tabular-nums">{cuantos}</strong>
                </button>
              ))}
            </div>
          ) : null}
          {quedaPorDecir ? (
            <p>
              {masQueLosCargados ? <>Se muestran los últimos <strong className="tabular-nums text-foreground">{safeOrders.length}</strong> de <strong className="tabular-nums text-foreground">{totalDelServidor}</strong>. </> : null}
              {summaryReadyToReplyTotal ? <><strong className="tabular-nums text-foreground">{summaryReadyToReplyTotal}</strong> para responder. </> : null}
              {siguienteDelServidor ? <>Lo que sigue: <span className="font-medium text-foreground">{summaryPrimaryAction}</span></> : null}
            </p>
          ) : null}
        </div>
      ) : null}

      {hasOperationalDeepLink ? (
        <div
          data-testid="orders-operational-focus"
          className="flex flex-none flex-col gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-sm text-blue-950 shadow-sm dark:border-blue-900/70 dark:bg-blue-950/30 dark:text-blue-100 md:flex-row md:items-center md:justify-between"
        >
          <div className="min-w-0">
            <p className="font-semibold">Vista operativa aplicada</p>
            <p className="text-xs text-blue-900/75 dark:text-blue-100/75">
              {aiFilter === 'needs_review'
                ? 'Pedidos asistidos que necesitan que alguien los revise.'
                : aiFilter === 'ready'
                  ? 'Pedidos asistidos listos para confirmar o responder.'
                  : aiFilter === 'assisted'
                    ? 'Pedidos asistidos recibidos desde marketplace, WhatsApp o widget.'
                    : 'Pedidos filtrados por contexto operativo.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {channelFilter !== 'all' ? <Badge variant="secondary">Canal: {CHANNEL_LABELS[channelFilter] || channelFilter}</Badge> : null}
            {searchTerm ? <Badge variant="secondary">Búsqueda: {searchTerm}</Badge> : null}
            <Badge variant="outline">{filteredOrders.length} visibles</Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchTerm('');
                setChannelFilter('all');
                setAiFilter('all');
                setSelectedOrder(null);
                const next = new URLSearchParams(searchParams);
                ['focus', 'queue', 'ai', 'channel', 'canal', 'q', 'search', 'order_id', 'id', 'pedido_id'].forEach((key) =>
                  next.delete(key),
                );
                setSearchParams(next, { replace: true });
              }}
            >
              Limpiar vista
            </Button>
          </div>
        </div>
      ) : null}

      {canRead && !loading && !currentError && safeOrders.length === 0 ? (
        <ViewState status="empty" className="flex-1" title="Todavía no hay pedidos" description="Los que lleguen por WhatsApp, por tu tienda o que cargues vos aparecen acá, con lo que sigue para cada uno."
          action={<div className="flex flex-wrap justify-center gap-2"><Button className="min-h-11" onClick={() => setIsCreateOpen(true)}><Plus aria-hidden="true" />Crear el primero</Button><Button variant="outline" className="min-h-11" onClick={reloadOrders}><RefreshCw aria-hidden="true" />Actualizar lista</Button></div>} />
      ) : (
      <div className="grid min-h-0 flex-1 gap-3 md:grid-cols-[minmax(17rem,1fr)_minmax(0,2fr)]">
        <div className={cn('min-h-0 overflow-y-auto rounded-xl border border-border/70 bg-card p-1.5', selectedOrder && 'hidden md:block')}>
          {currentError?<div role="alert"><ViewState status={readState?.denied?'denied':orders.length?'stale':'error'} description={currentError} action={<Button disabled={loading} onClick={reloadOrders}>Reintentar</Button>}/></div>:null}
          {!canRead ? <ViewState status="denied" title="Necesitás una sesión verificada" description="Iniciá sesión para consultar los pedidos de esta organización."/> : loading ? (
            <ViewState announce status="loading" title="Cargando pedidos" />
          ) : filteredOrders.length === 0 && !currentError ? (
            <ViewState status="empty" title="Ningún pedido coincide" description="Probá con otro momento, otro canal u otra búsqueda."
              action={<Button variant="outline" className="min-h-11" onClick={() => { setSearchTerm(''); setChannelFilter('all'); setAiFilter('all'); setMomentoFilter(null); }}>Limpiar filtros</Button>} />
          ) : (
            <ul aria-label="Pedidos" className="space-y-1">
              {filteredOrders.map((order, posicion) => {
                const canal = order.crm_review_card?.source?.channel || order.assisted_request?.source?.channel || (order as any).channel || (order as any).commercial_state?.channel || 'web';
                const asistido = Boolean(order.assisted_request || order.crm_review_card);
                const revisar = isAssistedNeedsReview(order);
                const productos = order.items.length || assistedSummaryNumber(order, 'detected');
                return (
                  <li key={order.id}>
                    <FilaPedido
                      id={order.id} posicion={posicion} elegido={selectedOrder?.id === order.id}
                      tabIndex={selectedOrder ? (selectedOrder.id === order.id || (posicion === 0 && !filteredOrders.some((otro) => otro.id === selectedOrder.id)) ? 0 : -1) : posicion === 0 ? 0 : -1}
                      cliente={getOrderCustomerName(order)} detalle={productos ? `${productos} ${productos === 1 ? 'producto' : 'productos'}` : 'sin productos cargados'}
                      cuando={format(new Date(order.created_at), 'd MMM, HH:mm', { locale: es })} total={formatOrderTotal(order)}
                      estado={{ nombre: nombreDelEstado(order.status), color: colorDelEstado(order.status) }}
                      canal={{ nombre: CHANNEL_LABELS[canal] || normalizeChannelLabel(canal), icono: CHANNEL_ICONS[canal] || Globe }}
                      marca={asistido ? (revisar ? { nombre: 'Para revisar', tono: 'revisar' } : isAssistedReady(order) ? { nombre: 'Listo para confirmar', tono: 'lista' } : { nombre: 'Leído por el asistente', tono: 'asistida' }) : null}
                      nota={asistido ? <span className="line-clamp-2">{getAssistedPreview(order)}</span> : null}
                      onAbrir={() => openOrder(order)}
                      onKeyDown={(event) => {
                        const paso = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
                        if (!paso) return;
                        event.preventDefault();
                        (event.currentTarget.closest('ul')?.querySelector(`[data-pedido-posicion="${posicion + paso}"]`) as HTMLButtonElement | null)?.focus();
                      }}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <section aria-label="Pedido elegido" className={cn('min-h-0 flex-col overflow-hidden rounded-xl border border-border/70 bg-card', selectedOrder ? 'flex' : (loading || !canRead || !safeOrders.length) ? 'hidden' : 'hidden md:flex')}>
           {selectedOrder ? (
             <>
               <header className="flex flex-none flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-border/70 px-3 py-2 sm:px-4 sm:py-3">
                   <Button variant="ghost" className="-ml-1 min-h-11 px-2 md:hidden" onClick={closeOrder}><ArrowLeft aria-hidden="true" />Pedidos</Button>
                 <div className="order-last min-w-0 basis-full md:order-none md:basis-auto">
                   <h2 ref={orderHeading} tabIndex={-1} className="truncate rounded-sm text-lg font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Pedido #{numeroDePedido(selectedOrder.id)}</h2>
                   <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
                     {CHANNEL_LABELS[(selectedOrder as any).channel || (selectedOrder as any).commercial_state?.channel || 'web'] || normalizeChannelLabel((selectedOrder as any).channel || (selectedOrder as any).commercial_state?.channel || 'web')}
                     {selectedOrder.externalId ? <> · Ref. {selectedOrder.externalId}</> : null}
                     {selectedOrder.externalUrl ? <a href={selectedOrder.externalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline underline-offset-2">Ver original<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></a> : null}
                   </p>
                 </div>
                 <div className="flex flex-wrap items-center gap-1.5">
                   <Button variant="ghost" size="icon" className="h-11 w-11 sm:h-9 sm:w-9" aria-label="Pedido anterior" data-atajo="k" data-atajo-nombre="Pedido anterior" aria-keyshortcuts="k" disabled={selectedPosition <= 0} onClick={() => openOrder(filteredOrders[selectedPosition - 1])}><ChevronUp aria-hidden="true" /></Button>
                   <Button variant="ghost" size="icon" className="h-11 w-11 sm:h-9 sm:w-9" aria-label="Pedido siguiente" data-atajo="j" data-atajo-nombre="Pedido siguiente" aria-keyshortcuts="j" disabled={selectedPosition < 0 || selectedPosition >= filteredOrders.length - 1} onClick={() => openOrder(filteredOrders[selectedPosition + 1])}><ChevronDown aria-hidden="true" /></Button>
                   <Button variant="outline" className="hidden min-h-11 sm:inline-flex sm:min-h-9" onClick={() => window.print()}><Printer aria-hidden="true" />Imprimir</Button>
                   <Button variant="outline" className="min-h-11 sm:min-h-9" aria-label="Ver completo" onClick={() => navigate(buildTenantPath(`/pedidos/${encodeURIComponent(String(selectedOrder.id))}`, currentSlug))}><Maximize2 className="sm:hidden" aria-hidden="true" /><span className="hidden sm:inline">Ver completo</span></Button>
                 </div>
               </header>

               <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
                  <EstadoPedido
                    estado={selectedOrder.status} guardando={savingOrderId === selectedOrder.id}
                    cuando={format(new Date(selectedOrder.created_at), 'd MMM, HH:mm', { locale: es })}
                    confirmar={{ nombre: assistedConfirmActionLabel(selectedOrder), sePuede: selectedCanConfirmOrder, motivo: 'Primero elegí el producto del catálogo y completá lo que falta.' }}
                    onCambiar={(estado) => void handleStatusChange(selectedOrder.id, estado)}
                  >
                    {['Pagado', 'Espera el pago', 'En preparación', 'Armándose'].includes(nombreDelEstado(selectedOrder.status)) || momentoDe(selectedOrder.status) === 'otro' ? <Badge variant="outline" className={colorDelEstado(selectedOrder.status)}>{nombreDelEstado(selectedOrder.status)}</Badge> : null}
                    {['post_sale'].includes(String((selectedOrder as any).commercial_stage || (selectedOrder as any).commercial_state?.stage)) ? (
                      <Badge variant="outline" className={getCommercialToneClassName(getCommercialStageTone((selectedOrder as any).commercial_stage || (selectedOrder as any).commercial_state?.stage))}>
                        {getCommercialStageLabel((selectedOrder as any).commercial_stage || (selectedOrder as any).commercial_state?.stage)}
                      </Badge>
                    ) : null}
                    {(selectedOrder as any).market_order_id ? <Badge variant="outline">En tu tienda: #{(selectedOrder as any).market_order_id}</Badge> : null}
                    {selectedOrder.assisted_request || selectedOrder.crm_review_card ? <Badge variant="outline" className="gap-1"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" />{crmStateLabel(selectedAssistedCrmState)}</Badge> : null}
                    {getFollowUpCode(selectedOrder) ? <Badge variant="outline">Seguimiento {getFollowUpCode(selectedOrder)}</Badge> : null}
                  </EstadoPedido>

                  <AssistedRequestPanel
                    order={selectedOrder}
                    resolvingCatalogCandidateKey={resolvingCatalogCandidateKey}
                    onResolveCatalogCandidate={(payload) => handleResolveCatalogCandidate(selectedOrder, payload)}
                  />
                  {selectedCrmReviewCard || getCrmOperatorActions(selectedOrder).length ? (
                    <details className="rounded-xl border border-border/70 px-3 sm:px-4">
                      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium"><Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />Cómo lo leyó el asistente</summary>
                      <div className="space-y-3 pb-3 pt-1">
                        {selectedCrmReviewCard ? <CrmReviewCardSummary card={selectedCrmReviewCard} /> : null}
                        <CrmOperatorActionsPanel order={selectedOrder} onStatusChange={handleStatusChange} />
                        {selectedOrder.crm_review_card?.reference ? <p className="text-xs text-muted-foreground">Referencia: <span>{selectedOrder.crm_review_card.reference}</span></p> : null}
                      </div>
                    </details>
                  ) : null}

                  <div className="grid gap-3 lg:grid-cols-2">
                    <div className="rounded-xl border border-border/70 p-3">
                      <h3 className="text-xs font-semibold text-muted-foreground">Cliente</h3>
                      <div className="mt-2 flex min-w-0 items-start gap-3">
                        <IdentityAvatar name={selectedCustomerName} avatarUrl={selectedCustomerAvatar.avatarUrl} source={selectedCustomerAvatar.source} consented={selectedCustomerAvatar.consented} size="lg" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{selectedCustomerName}</p>
                          <p className="text-sm tabular-nums text-muted-foreground">{selectedCustomerPhone}</p>
                          <p className="truncate text-sm text-muted-foreground">{selectedCustomerEmail}</p>
                        </div>
                        {String(selectedCustomerPhone ?? '').replace(/\D/g, '').length >= 8 ? <Button asChild variant="outline" size="icon" className="h-11 w-11 shrink-0"><a href={`https://wa.me/${String(selectedCustomerPhone).replace(/\D/g, '')}`} target="_blank" rel="noreferrer" aria-label={`Escribirle a ${selectedCustomerName} por WhatsApp`}><MessageCircle aria-hidden="true" /></a></Button> : null}
                      </div>
                    </div>
                    <div className={cn('rounded-xl border p-3', selectedShippingInfo?.hasData ? 'border-border/70' : 'border-amber-500/50 bg-amber-500/10')}>
                      <h3 className="text-xs font-semibold text-muted-foreground">Envío</h3>
                      <p className="mt-2 font-medium">{selectedShippingInfo?.method || 'Sin datos de envío'}</p>
                      {selectedShippingInfo?.address ? <p className="text-sm text-muted-foreground">{selectedShippingInfo.address}</p> : <p className="text-sm text-amber-800 dark:text-amber-200">Falta la dirección o cómo lo retira. Pedísela antes de despachar.</p>}
                      {selectedShippingInfo?.notes ? <p className="mt-1 text-xs text-muted-foreground">{selectedShippingInfo.notes}</p> : null}
                    </div>
                  </div>

                  {/* Items Table */}
                  <div className="rounded-xl border border-border/70 px-3 pb-3 sm:px-4">
                    <OrderAmountBreakdown order={selectedOrder} />
                  </div>

                  {selectedOrder.dispatch_email || selectedOrder.dispatch_phone ? (
                    <div className="rounded-xl border border-border/70 p-3 text-sm">
                      <h3 className="flex items-center gap-2 font-medium"><Truck className="h-4 w-4 text-primary" aria-hidden="true" />Datos de despacho</h3>
                      {selectedOrder.dispatch_email ? <p className="mt-1 text-muted-foreground">{selectedOrder.dispatch_email}</p> : null}
                      {selectedOrder.dispatch_phone ? <p className="mt-1 tabular-nums text-muted-foreground">{selectedOrder.dispatch_phone}</p> : null}
                    </div>
                  ) : null}
                  {selectedOrder.notes ? <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 text-sm"><h3 className="font-medium">Notas internas</h3><p className="mt-1 whitespace-pre-line text-muted-foreground">{selectedOrder.notes}</p></div> : null}
               </div>
             </>
           ) : (
             <DiaDePedidos pedidos={safeOrders} onAbrir={(momento, order) => { setSearchTerm(''); setChannelFilter('all'); setAiFilter('all'); setMomentoFilter(momento); openOrder(order); }} />
           )}
        </section>
      </div>
      )}
      </div>
      )}
    </div>
  );
};

export default PedidosPage;
