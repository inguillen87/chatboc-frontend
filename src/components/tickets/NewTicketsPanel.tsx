import CuadrillaFieldModal from './CuadrillaFieldModal';
import React from 'react';
import { useSearchParams } from 'react-router-dom';
import Sidebar from './Sidebar';
import TicketFilterPopover from './TicketFilterPopover';
import ConversationPanel from './ConversationPanel';
import DetailsPanel from './DetailsPanel';
import { useIsMobile } from '@/hooks/use-mobile';
import { AnimatePresence, motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { useTickets } from '@/context/TicketContext';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Filter,
  GripVertical,
  Info,
  ListChecks,
  LogIn,
  MessageSquare,
  Maximize2,
  Minimize2,
  PanelLeft,
  Radio,
  RefreshCw,
  Settings2,
  UserRound,
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { Ticket } from '@/types/tickets';
import {
  formatTicketDisplayLabel,
  formatTicketOptionalLabel,
  formatTicketStatusLabel,
  normalizeTicketStatus,
  replaceTicketVocabulary,
} from '@/utils/ticketStatus';
import { getNextOperationalTicket, isUnassignedQueueTicket } from '@/utils/ticketOperationalQueue';
import { useTenant } from '@/context/TenantContext';
import { useUser } from '@/hooks/useUser';
import { backofficeService, type BackofficeInboxSummaryResponse } from '@/services/backofficeService';
import { resolveTenantSlug } from '@/utils/api';
import { safeLocalStorage } from '@/utils/safeLocalStorage';
import {
  isTicketInboxSourceModel,
  type TicketInboxSourceModel,
} from '@/services/ticketService';
import TerritorialPendingLocationsInbox from '@/features/analytics/TerritorialPendingLocationsInbox';
import { filtrosDeVista } from '@/utils/vistaBandeja';
import { isTicketSlaOverdue, resolveTicketSlaSource } from '@/utils/ticketSla';

type MobileView = 'tickets' | 'chat' | 'details';
type MobileTransitionDirection = -1 | 0 | 1;

const MOBILE_VIEW_SEQUENCE = ['tickets', 'chat', 'details'] as const;
const getMobileTabId = (view: MobileView) => `tickets-mobile-tab-${view}`;
const getMobilePanelId = (view: MobileView) => `tickets-mobile-panel-${view}`;
const TICKET_LOADING_GRACE_MS = 12000;
const INBOX_SUMMARY_DEFER_MS = 1600;
const DETAILS_DRAWER_MAX_WIDTH = 1179;
const DETAILS_WITH_SIDEBAR_MIN_WIDTH = 1440;
const DESKTOP_TICKET_LIST_COLUMN = 'minmax(300px, 320px)';
const EMBEDDED_TICKET_LIST_COLUMN = 'minmax(300px, 320px)';
const DETAIL_MIN_WIDTH = 340;
const DETAIL_MAX_WIDTH = 520;
const DETAIL_DEFAULT_WIDTH = 420;
const DETAIL_KEYBOARD_STEP = 20;
const DETAIL_DOCK_WIDTH = 52;
const TICKET_WORKSPACE_FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const readViewportWidth = () =>
  typeof window === 'undefined' ? Number.POSITIVE_INFINITY : window.innerWidth;

/**
 * On a laptop the list and the conversation fit, and the third column does not: whoever attends needs to see what is
 * waiting, so the inspector starts folded there and opens with «Detalles». It used to push the list away instead.
 */
const shouldShowDesktopDetailsByDefault = () =>
  typeof window === 'undefined' || window.innerWidth >= DETAILS_WITH_SIDEBAR_MIN_WIDTH;

const clampDetailWidth = (value: number, maxWidth = DETAIL_MAX_WIDTH) => {
  const effectiveMax = Math.max(DETAIL_MIN_WIDTH, Math.min(DETAIL_MAX_WIDTH, Math.round(maxWidth)));
  return Math.min(effectiveMax, Math.max(DETAIL_MIN_WIDTH, Math.round(value)));
};

type PersistedTicketInspectorLayout = {
  open: boolean;
  width: number;
};

const readPersistedTicketInspectorLayout = (storageKey: string): PersistedTicketInspectorLayout | null => {
  try {
    const value = JSON.parse(safeLocalStorage.getItem(storageKey) || 'null') as Partial<PersistedTicketInspectorLayout> | null;
    if (!value || typeof value !== 'object') return null;
    return {
      open: value.open !== false,
      width: clampDetailWidth(Number(value.width) || DETAIL_DEFAULT_WIDTH),
    };
  } catch {
    return null;
  }
};

const useTicketWorkspaceWidth = (ref: React.RefObject<HTMLElement | null>) => {
  const [width, setWidth] = React.useState(readViewportWidth);

  React.useEffect(() => {
    const element = ref.current;
    const measure = () => {
      const measuredWidth = element?.getBoundingClientRect().width ?? 0;
      setWidth(measuredWidth > 0 ? measuredWidth : readViewportWidth());
    };

    measure();
    window.addEventListener('resize', measure);

    const observer = element && typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(measure)
      : null;
    observer?.observe(element);

    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [ref]);

  return width;
};

const getDirectionBetweenViews = (
  from: MobileView,
  to: MobileView,
): MobileTransitionDirection => {
  if (from === to) {
    return 0;
  }

  const fromIndex = MOBILE_VIEW_SEQUENCE.indexOf(from);
  const toIndex = MOBILE_VIEW_SEQUENCE.indexOf(to);

  if (fromIndex === -1 || toIndex === -1) {
    return 0;
  }

  return (toIndex > fromIndex ? 1 : -1) as MobileTransitionDirection;
};

const normalizeQueryValue = (value: string | null) => {
  const trimmed = value?.trim();
  return trimmed || null;
};

const normalizeTicketQueryId = (value: string | null): string | null => {
  if (!value || value !== value.trim()) return null;
  return value;
};

const formatDeskDeepLinkFocus = (value: string | null) =>
  value ? formatTicketDisplayLabel(value, 'Vista solicitada') : null;

const readTicketDeskQuery = (searchParams: URLSearchParams) => {
  const focus = normalizeQueryValue(searchParams.get('focus') ?? searchParams.get('ui_hint') ?? searchParams.get('source'));
  const rawSourceModel = normalizeQueryValue(
    searchParams.get('source_model') ?? searchParams.get('sourceModel'),
  );
  const sourceModel = isTicketInboxSourceModel(rawSourceModel) ? rawSourceModel : null;
  const ticketId = normalizeTicketQueryId(
    searchParams.get('ticket_id') ??
      searchParams.get('ticketId') ??
      searchParams.get('record_id') ??
      searchParams.get('recordId') ??
      searchParams.get('id'),
  );

  return {
    key: searchParams.toString(),
    focus,
    ticketId,
    sourceModel,
    invalidSourceModel: rawSourceModel !== null && sourceModel === null,
    territorialFacet: normalizeQueryValue(searchParams.get('facet') ?? searchParams.get('categoria') ?? searchParams.get('category')),
    territorialZone: normalizeQueryValue(searchParams.get('zona') ?? searchParams.get('zone') ?? searchParams.get('barrio')),
    filters: {
      search: normalizeQueryValue(searchParams.get('q') ?? searchParams.get('search')),
      channel: normalizeQueryValue(searchParams.get('canal') ?? searchParams.get('channel')),
      status: normalizeQueryValue(searchParams.get('estado') ?? searchParams.get('status')),
      area: normalizeQueryValue(searchParams.get('area') ?? searchParams.get('categoria') ?? searchParams.get('category')),
      agent: normalizeQueryValue(searchParams.get('agent') ?? searchParams.get('assignee') ?? searchParams.get('assigned_agent')),
      priority: normalizeQueryValue(searchParams.get('priority') ?? searchParams.get('prioridad')),
      sla: normalizeQueryValue(searchParams.get('sla') ?? searchParams.get('sla_status')),
      unread: normalizeQueryValue(searchParams.get('unread') ?? searchParams.get('no_leidos')),
    },
  };
};

const mobileViewVariants = {
  enter: (direction: MobileTransitionDirection) => ({
    opacity: 0,
    x: direction === 0 ? 0 : direction > 0 ? 48 : -48,
  }),
  center: {
    opacity: 1,
    x: 0,
  },
  exit: (direction: MobileTransitionDirection) => ({
    opacity: 0,
    x: direction === 0 ? 0 : direction > 0 ? -48 : 48,
  }),
};

const mobileViewTransition = {
  duration: 0.24,
  ease: 'easeInOut' as const,
};

const hasUnreadTicket = (ticket: Ticket) =>
  Boolean(
    ticket.hasUnreadMessages ||
      ticket.collaboration_state?.has_unread ||
      Number(ticket.collaboration_state?.unread_count || 0) > 0 ||
      Number(ticket.collaboration_state?.unread_viewer_count || 0) > 0,
  );

const isResolvedTicket = (ticket: Ticket) => {
  const status = normalizeTicketStatus(ticket.estado);
  return status === 'resuelto' || String(ticket.estado).toLowerCase() === 'cerrado';
};

const isRiskTicket = (ticket: Ticket) =>
  isTicketSlaOverdue(resolveTicketSlaSource(ticket));

const isHighPriorityTicket = (ticket: Ticket) => {
  const priority = String(ticket.priority || '').toLowerCase();
  return (
    priority.includes('alta') ||
    priority.includes('high') ||
    priority.includes('urgent') ||
    priority.includes('urgente')
  );
};

const resolveTicketQueueLabel = (ticket: Ticket) =>
  [ticket.asunto, ticket.categoria_principal, ticket.categoria, ticket.title, ticket.description]
    .map((value) => formatTicketOptionalLabel(value))
    .find((value): value is string => Boolean(value)) || 'Sin asunto';

const resolveTicketCrmQueue = (ticket: Ticket | null | undefined) => {
  if (!ticket) return null;
  const explicit = ticket.crm_queue && typeof ticket.crm_queue === 'object' ? ticket.crm_queue : null;
  if (explicit?.label || explicit?.reason || explicit?.state) {
    return {
      state: explicit.state || 'ready',
      score: Number(explicit.score || 0),
      label: formatTicketDisplayLabel(explicit.label, 'Atender caso'),
      reason: replaceTicketVocabulary(explicit.reason || 'El sistema recomienda revisar este caso.'),
      next_team_action: explicit.next_team_action || 'open_ticket',
      badges: Array.isArray(explicit.badges) ? explicit.badges : [],
    };
  }

  const unread = hasUnreadTicket(ticket);
  const risk = isRiskTicket(ticket);
  const highPriority = isHighPriorityTicket(ticket);
  const unassigned = isUnassignedQueueTicket(ticket);
  const state = unread
    ? 'customer_waiting'
    : risk
      ? 'sla_attention'
      : highPriority
        ? 'priority_attention'
        : unassigned
          ? 'unassigned'
          : 'ready';
  return {
    state,
    score: (unread ? 100 : 0) + (risk ? 50 : 0) + (highPriority ? 35 : 0) + (unassigned ? 25 : 0),
    label: unread
      ? 'Responder ahora'
      : risk
        ? 'Revisar plazo vencido'
        : highPriority
          ? 'Atender prioridad alta'
          : unassigned
            ? 'Asignar responsable'
            : 'Mesa al día',
    reason: unread
      ? 'Hay actividad ciudadana o de cliente sin lectura completa del equipo.'
      : risk
        ? 'Al menos un compromiso de atención está vencido.'
        : highPriority
          ? 'El caso tiene prioridad alta. Eso no implica que el plazo esté vencido.'
          : unassigned
            ? 'El caso está abierto y necesita una persona responsable.'
            : 'No hay señales críticas activas para este caso.',
    next_team_action: unread
      ? 'reply_from_crm'
      : risk
        ? 'review_sla_and_update'
        : highPriority
          ? 'prioritize_case'
          : unassigned
            ? 'assign_owner'
            : 'monitor_ticket',
    badges: [
      unread ? { id: 'unread', label: 'Sin leer', tone: 'live' } : null,
      risk ? { id: 'sla_risk', label: 'Plazo vencido', tone: 'warning' } : null,
      highPriority ? { id: 'priority_high', label: 'Prioridad alta', tone: 'warning' } : null,
      unassigned ? { id: 'unassigned', label: 'Sin responsable', tone: 'warning' } : null,
    ].filter(Boolean) as Array<{ id?: string; label?: string; tone?: string }>,
  };
};

const TicketOpsStat = ({
  label,
  value,
  helper,
  tone,
  icon: Icon,
  onClick,
  compact = false,
}: {
  label: string;
  value: number;
  helper: string;
  tone: 'blue' | 'amber' | 'emerald' | 'violet';
  icon: React.ElementType;
  onClick?: () => void;
  compact?: boolean;
}) => {
  const toneStyle: Record<'blue' | 'amber' | 'emerald' | 'violet', React.CSSProperties | undefined> = {
    blue: {
      borderColor: 'color-mix(in srgb, var(--brand-accent-1, hsl(var(--primary))) 32%, transparent)',
      backgroundColor: 'color-mix(in srgb, var(--brand-accent-1, hsl(var(--primary))) 12%, transparent)',
    },
    amber: undefined,
    emerald: {
      borderColor: 'color-mix(in srgb, var(--brand-accent-4, hsl(var(--primary))) 32%, transparent)',
      backgroundColor: 'color-mix(in srgb, var(--brand-accent-4, hsl(var(--primary))) 12%, transparent)',
    },
    violet: {
      borderColor: 'color-mix(in srgb, var(--brand-accent-2, hsl(var(--primary))) 32%, transparent)',
      backgroundColor: 'color-mix(in srgb, var(--brand-accent-2, hsl(var(--primary))) 12%, transparent)',
    },
  };
  const toneClass = {
    blue: 'border-primary/25 bg-primary/10 text-foreground',
    amber: 'border-amber-500/35 bg-amber-500/10 text-foreground',
    emerald: 'border-emerald-500/35 bg-emerald-500/10 text-foreground',
    violet: 'border-primary/25 bg-primary/10 text-foreground',
  }[tone];

  const Comp = onClick ? 'button' : 'div';

  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'inline-flex min-w-0 shrink-0 items-center rounded-full border border-border/75 bg-card/90 text-left shadow-sm',
        compact ? 'gap-1.5 px-2.5 py-1' : 'gap-2.5 px-3 py-1.5',
        onClick && 'transition hover:-translate-y-0.5 hover:border-primary/50 hover:bg-card hover:shadow-sm motion-reduce:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
      )}
    >
      <span
        className={cn('inline-flex shrink-0 items-center justify-center rounded-full border', compact ? 'h-6 w-6' : 'h-7 w-7', toneClass)}
        style={toneStyle[tone]}
      >
        <Icon className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span className={cn('font-bold tabular-nums tracking-tight text-foreground', compact ? 'text-[13px]' : 'text-sm')}>
            {value.toLocaleString('es-AR')}
          </span>
          <span className="truncate text-[11px] font-semibold text-muted-foreground">
            {label}
          </span>
        </span>
        <span className={cn('max-w-[9.5rem] truncate text-[11px] leading-4 text-muted-foreground', compact ? 'sr-only' : 'block')}>
          {helper}
        </span>
      </span>
    </Comp>
  );
};

const TicketPanelState = ({
  testId,
  title,
  description,
  icon: Icon,
  tone = 'default',
  role = 'status',
  children,
}: {
  testId: string;
  title: string;
  description: string;
  icon: React.ElementType;
  tone?: 'default' | 'warning' | 'destructive';
  role?: 'status' | 'alert';
  children?: React.ReactNode;
}) => {
  const toneClass = {
    default: 'border-primary/25 bg-primary/10 text-primary',
    warning: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300',
    destructive: 'border-destructive/30 bg-destructive/10 text-destructive',
  }[tone];

  return (
    <Card
      data-testid={testId}
      className="w-full border border-border/70 bg-card/95 p-4 shadow-sm"
      role={role}
      aria-live="polite"
      aria-label={title}
    >
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border', toneClass)}>
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground sm:text-base">{title}</h2>
            <p className={cn('mt-1 max-w-2xl text-sm leading-5', tone === 'destructive' ? 'text-destructive' : 'text-muted-foreground')}>
              {description}
            </p>
          </div>
        </div>
        {children ? <div className="min-w-0 shrink-0 sm:max-w-[60%]">{children}</div> : null}
      </div>
    </Card>
  );
};

const TicketWorkspaceColumnHeader = ({
  id,
  title,
  description,
}: {
  id: string;
  title: string;
  description: string;
}) => (
  // What each column is can be seen by looking at it. The name stays for who listens to the page.
  <div className="sr-only">
    <h3 id={id}>{title}</h3>
    <p>{description}</p>
  </div>
);

const TicketInspectorResizeHandle = ({
  width,
  maxWidth,
  onPointerDown,
  onKeyDown,
}: {
  width: number;
  maxWidth: number;
  onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void;
}) => (
  <div
    role="separator"
    aria-label="Ajustar ancho del inspector"
    aria-orientation="vertical"
    aria-valuemin={DETAIL_MIN_WIDTH}
    aria-valuemax={maxWidth}
    aria-valuenow={width}
    aria-valuetext={`${width} píxeles`}
    tabIndex={0}
    onPointerDown={onPointerDown}
    onKeyDown={onKeyDown}
    className="group absolute inset-y-0 -left-2 z-40 flex w-4 touch-none cursor-col-resize items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    title="Arrastrá o usá las flechas para ajustar el inspector"
  >
    <span className="flex h-14 w-2 items-center justify-center rounded-full border border-border/80 bg-background text-muted-foreground shadow-sm transition group-hover:border-primary/50 group-hover:text-primary group-focus-visible:border-primary">
      <GripVertical className="h-4 w-4" aria-hidden="true" />
    </span>
  </div>
);

const TicketInspectorDock = ({
  onOpen,
  buttonRef,
}: {
  onOpen: () => void;
  buttonRef: React.RefObject<HTMLButtonElement | null>;
}) => (
  <aside
    className="flex min-h-0 min-w-0 flex-col overflow-hidden border-l border-border/70 bg-muted/20"
    data-testid="tickets-detail-dock"
    aria-label="Cómo resolverlo contraído"
  >
    <button
      ref={buttonRef}
      type="button"
      className="group flex h-full min-h-0 w-full flex-col items-center gap-3 px-1.5 py-3 text-muted-foreground transition-colors hover:bg-primary/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
      onClick={onOpen}
      aria-label="Abrir cómo resolverlo"
      aria-expanded="false"
      aria-controls="tickets-resolution-panel"
      title="Abrir cómo resolverlo"
    >
      <Info className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      <span className="min-h-0 flex-1 overflow-hidden text-[11px] font-semibold [writing-mode:vertical-rl] [text-orientation:mixed]">
        Cómo resolverlo
      </span>
      <span className="sr-only">
        Abrir siguiente paso, responsable y herramientas para resolver el caso.
      </span>
    </button>
  </aside>
);

interface NewTicketsPanelProps {
  embedded?: boolean;
}

const NewTicketsPanel: React.FC<NewTicketsPanelProps> = ({ embedded = false }) => {
  const isMobile = useIsMobile();
  const reduceMotion = Boolean(useMovimientoReducido());
  const effectiveMobileViewVariants = React.useMemo(
    () =>
      reduceMotion
        ? { enter: { opacity: 1, x: 0 }, center: { opacity: 1, x: 0 }, exit: { opacity: 1, x: 0 } }
        : mobileViewVariants,
    [reduceMotion],
  );
  const effectiveMobileViewTransition = React.useMemo(
    () => (reduceMotion ? { duration: 0 } : mobileViewTransition),
    [reduceMotion],
  );
  const workspaceRef = React.useRef<HTMLDivElement>(null);
  const workspaceWidth = useTicketWorkspaceWidth(workspaceRef);
  const shouldUseDetailsDrawer = !isMobile && workspaceWidth <= DETAILS_DRAWER_MAX_WIDTH;
  const [searchParams] = useSearchParams();
  const {
    loading,
    error,
    errorDetails,
    tickets,
    filteredTickets,
    selectedTicket,
    selectTicket,
    ticketTargetResolution,
    resolveTicketTarget,
    clearTicketTarget,
    filters,
    setFilters,
    refreshTickets,
    realtimeActivity,
    clearRealtimeActivity,
  } = useTickets();
  const { currentSlug, tenant } = useTenant();
  const { user } = useUser();
  const inspectorStorageKey = React.useMemo(() => {
    const tenantIdentity = String(currentSlug || tenant?.slug || '').trim();
    const userIdentity = String(user?.id ?? user?.email ?? '').trim();
    if (!tenantIdentity || tenantIdentity.toLowerCase() === 'default' || !userIdentity) return null;

    const tenantScope = tenantIdentity
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-');
    const userScope = userIdentity.replace(/[^a-z0-9_-]+/gi, '-');
    // v2: the first version also saved the old default, which hid the list on laptops.
    return `chatboc:tickets:inspector-layout-v2:${tenantScope}:${userScope}`;
  }, [currentSlug, tenant?.slug, user?.email, user?.id]);
  const [inboxSummary, setInboxSummary] = React.useState<BackofficeInboxSummaryResponse | null>(null);
  const [loadingTimedOut, setLoadingTimedOut] = React.useState(false);

  // Mobile-specific state
  const [mobileView, setMobileViewState] = React.useState<MobileView>('tickets');
  const mobileViewRef = React.useRef<MobileView>('tickets');
  const mobileTabRefs = React.useRef<Record<MobileView, HTMLButtonElement | null>>({
    tickets: null,
    chat: null,
    details: null,
  });
  const [mobileTransitionDirection, setMobileTransitionDirection] =
    React.useState<MobileTransitionDirection>(0);
  const setActiveMobileView = React.useCallback(
    (nextView: MobileView) => {
      const nextDirection = getDirectionBetweenViews(mobileViewRef.current, nextView);
      setMobileTransitionDirection(nextDirection);

      if (mobileViewRef.current === nextView) {
        return;
      }

      mobileViewRef.current = nextView;
      setMobileViewState(nextView);
    },
    [setMobileViewState],
  );

  // Desktop-specific state
  const [isSidebarVisible, setIsSidebarVisible] = React.useState(!isMobile);
  const [isDetailsVisible, setIsDetailsVisible] = React.useState(
    () => !isMobile && shouldShowDesktopDetailsByDefault(),
  );
  const [detailsWidth, setDetailsWidth] = React.useState(DETAIL_DEFAULT_WIDTH);
  const [hydratedInspectorStorageKey, setHydratedInspectorStorageKey] = React.useState<string | null>(null);
  const [deepLinkFocus, setDeepLinkFocus] = React.useState<string | null>(null);
  const [conversationFocusMode, setConversationFocusMode] = React.useState(false);
  const [focusInspectorOpen, setFocusInspectorOpen] = React.useState(false);
  const focusInspectorOpenRef = React.useRef(false);
  const conversationFocusButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const sidebarVisibilityBeforeDrawerRef = React.useRef<boolean | null>(null);
  const previousConstrainedDetailsRef = React.useRef(false);
  const resizeCleanupRef = React.useRef<(() => void) | null>(null);
  const detailsDrawerRef = React.useRef<HTMLElement | null>(null);
  const detailsTriggerRef = React.useRef<HTMLElement | null>(null);
  const detailsDockButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const activeDesktopDetailsVisible = conversationFocusMode ? focusInspectorOpen : isDetailsVisible;

  const restoreDetailsTriggerFocus = React.useCallback(() => {
    const trigger = detailsTriggerRef.current;
    detailsTriggerRef.current = null;
    window.requestAnimationFrame(() => {
      if (trigger?.isConnected) {
        trigger.focus();
        return;
      }
      detailsDockButtonRef.current?.focus();
    });
  }, []);

  const closeConversationFocusMode = React.useCallback(() => {
    setFocusInspectorOpen(false);
    setConversationFocusMode(false);
    window.requestAnimationFrame(() => conversationFocusButtonRef.current?.focus());
  }, []);

  const toggleConversationFocusMode = React.useCallback(() => {
    if (conversationFocusMode) {
      closeConversationFocusMode();
      return;
    }

    setFocusInspectorOpen(false);
    setConversationFocusMode(true);
  }, [closeConversationFocusMode, conversationFocusMode]);

  const handleConversationFocusKeyDown = React.useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!conversationFocusMode || event.key !== 'Tab') return;

    const workspace = workspaceRef.current;
    if (!workspace) return;

    const focusableElements = (
      Array.from(workspace.querySelectorAll(TICKET_WORKSPACE_FOCUSABLE_SELECTOR)) as HTMLElement[]
    ).filter((element) => element.getAttribute('aria-hidden') !== 'true');
    const firstFocusable = focusableElements[0];
    const lastFocusable = focusableElements.at(-1);
    if (!firstFocusable || !lastFocusable) {
      event.preventDefault();
      workspace.focus();
      return;
    }

    if (event.shiftKey && (document.activeElement === firstFocusable || !workspace.contains(document.activeElement))) {
      event.preventDefault();
      lastFocusable.focus();
      return;
    }

    if (!event.shiftKey && document.activeElement === lastFocusable) {
      event.preventDefault();
      firstFocusable.focus();
    }
  }, [conversationFocusMode]);

  const lastMobileTicketId = React.useRef<string | number | null>(null);
  const appliedDeskQueryKeyRef = React.useRef<string>('');
  const selectedDeskQueryTicketRef = React.useRef<string>('');
  const linkedTicketReadyRef = React.useRef(false);
  const isMobileRef = React.useRef(isMobile);
  isMobileRef.current = isMobile;

  React.useEffect(() => {
    mobileViewRef.current = mobileView;
  }, [mobileView]);

  React.useEffect(() => {
    focusInspectorOpenRef.current = focusInspectorOpen;
  }, [focusInspectorOpen]);

  React.useEffect(() => {
    setHydratedInspectorStorageKey(null);
    resizeCleanupRef.current?.();
    resizeCleanupRef.current = null;
    sidebarVisibilityBeforeDrawerRef.current = null;
    previousConstrainedDetailsRef.current = false;

    if (isMobile) {
      setIsSidebarVisible(false);
      setIsDetailsVisible(false);
      setHydratedInspectorStorageKey(inspectorStorageKey);
      return;
    }

    const persistedLayout = inspectorStorageKey
      ? readPersistedTicketInspectorLayout(inspectorStorageKey)
      : null;
    setDetailsWidth(persistedLayout?.width ?? DETAIL_DEFAULT_WIDTH);
    setIsSidebarVisible(true);
    setIsDetailsVisible(
      persistedLayout?.open ?? shouldShowDesktopDetailsByDefault(),
    );
    setHydratedInspectorStorageKey(inspectorStorageKey);
  }, [inspectorStorageKey, isMobile]);

  React.useEffect(() => {
    if (!inspectorStorageKey || hydratedInspectorStorageKey !== inspectorStorageKey || isMobile) return;
    const timer = window.setTimeout(() => {
      safeLocalStorage.setItem(
        inspectorStorageKey,
        JSON.stringify({ open: isDetailsVisible, width: detailsWidth }),
      );
    }, 180);
    return () => window.clearTimeout(timer);
  }, [detailsWidth, hydratedInspectorStorageKey, inspectorStorageKey, isDetailsVisible, isMobile]);

  const shouldPrioritizeConversation =
    !isMobile && !conversationFocusMode && isDetailsVisible && workspaceWidth < DETAILS_WITH_SIDEBAR_MIN_WIDTH;

  React.useEffect(() => {
    const wasConstrained = previousConstrainedDetailsRef.current;
    previousConstrainedDetailsRef.current = shouldPrioritizeConversation;

    if (isMobile) return;

    if (shouldPrioritizeConversation && !wasConstrained) {
      if (sidebarVisibilityBeforeDrawerRef.current === null) {
        sidebarVisibilityBeforeDrawerRef.current = isSidebarVisible;
      }
      if (isSidebarVisible) setIsSidebarVisible(false);
      return;
    }

    if (!shouldPrioritizeConversation && wasConstrained) {
      if (sidebarVisibilityBeforeDrawerRef.current) setIsSidebarVisible(true);
      sidebarVisibilityBeforeDrawerRef.current = null;
    }
  }, [isMobile, isSidebarVisible, shouldPrioritizeConversation]);

  const closeDesktopDetails = React.useCallback(() => {
    setIsDetailsVisible(false);
    if (sidebarVisibilityBeforeDrawerRef.current) {
      setIsSidebarVisible(true);
    }
    sidebarVisibilityBeforeDrawerRef.current = null;

    restoreDetailsTriggerFocus();
  }, [restoreDetailsTriggerFocus]);

  const closeFocusedDetails = React.useCallback(() => {
    setFocusInspectorOpen(false);
    restoreDetailsTriggerFocus();
  }, [restoreDetailsTriggerFocus]);

  React.useEffect(() => {
    if (
      isMobile ||
      conversationFocusMode ||
      !activeDesktopDetailsVisible ||
      !shouldUseDetailsDrawer
    ) return;

    const focusFrame = window.requestAnimationFrame(() => {
      const closeButton = detailsDrawerRef.current?.querySelector<HTMLElement>(
        '[aria-label="Cerrar detalles del caso"]',
      );
      closeButton?.focus();
    });
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeDesktopDetails();
    };

    document.addEventListener('keydown', handleEscape);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [activeDesktopDetailsVisible, closeDesktopDetails, conversationFocusMode, isMobile, shouldUseDetailsDrawer]);

  React.useEffect(
    () => () => {
      resizeCleanupRef.current?.();
      resizeCleanupRef.current = null;
    },
    [],
  );

  React.useEffect(() => {
    if (!conversationFocusMode) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusFrame = window.requestAnimationFrame(() => conversationFocusButtonRef.current?.focus());
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (focusInspectorOpenRef.current) {
        closeFocusedDetails();
        return;
      }
      closeConversationFocusMode();
    };
    document.addEventListener('keydown', handleEscape);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [closeConversationFocusMode, closeFocusedDetails, conversationFocusMode]);

  React.useEffect(() => {
    if (selectedTicket) return;
    setConversationFocusMode(false);
    setFocusInspectorOpen(false);
  }, [selectedTicket]);

  React.useEffect(() => {
    if (!loading) {
      setLoadingTimedOut(false);
      return;
    }

    const timer = window.setTimeout(() => setLoadingTimedOut(true), TICKET_LOADING_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [loading]);

  React.useEffect(() => {
    let cancelled = false;
    const tenantSlug = resolveTenantSlug(currentSlug || tenant?.slug, undefined, { persist: false });
    if (!tenantSlug || tenantSlug === 'default') {
      setInboxSummary(null);
      return;
    }
    if (loading) {
      return;
    }

    const scope = tenant?.tipo === 'municipio' || tenant?.tipo === 'colegio' ? tenant.tipo : 'pyme';
    const timer = window.setTimeout(() => {
      backofficeService
        .getInboxSummary({ tenantSlug, scope })
        .then((response) => {
          if (!cancelled) setInboxSummary(response);
        })
        .catch(() => {
          if (!cancelled) setInboxSummary(null);
        });
    }, INBOX_SUMMARY_DEFER_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [currentSlug, loading, tenant?.slug, tenant?.tipo]);

  // Sync mobile view with ticket selection
  React.useEffect(() => {
    if (!isMobile) {
      return;
    }

    if (!selectedTicket) {
      lastMobileTicketId.current = null;
      setActiveMobileView('tickets');
      return;
    }

    const currentTicketId = selectedTicket.id;

    if (lastMobileTicketId.current === null) {
      lastMobileTicketId.current = currentTicketId;
      if (linkedTicketReadyRef.current) {
        linkedTicketReadyRef.current = false;
        setActiveMobileView('chat');
      }
      return;
    }

    if (currentTicketId !== lastMobileTicketId.current) {
      lastMobileTicketId.current = currentTicketId;
      setActiveMobileView('chat');
    }
  }, [selectedTicket, isMobile, setActiveMobileView]);

  const handleMobileTicketSelection = React.useCallback(() => {
    if (isMobile) {
      setActiveMobileView('chat');
    }
  }, [isMobile, setActiveMobileView]);

  const applyQuickFilter = React.useCallback(
    (nextFilters: Partial<typeof filters>) => {
      setFilters((current) => ({
        ...current,
        ...nextFilters,
      }));
    },
    [setFilters],
  );

  const applyRecommendedView = React.useCallback(
    (query?: Record<string, unknown>) => {
      const nextFilters: Partial<typeof filters> = filtrosDeVista(query);
      if (Object.keys(nextFilters).length > 0) {
        applyQuickFilter(nextFilters);
      }
    },
    [applyQuickFilter],
  );

  const ticketDeskQuery = React.useMemo(() => readTicketDeskQuery(searchParams), [searchParams]);
  const resolveDeskTicketTarget = React.useCallback((
    ticketId: string,
    sourceModel: TicketInboxSourceModel | null,
  ) => sourceModel
    ? resolveTicketTarget(ticketId, sourceModel)
    : resolveTicketTarget(ticketId), [resolveTicketTarget]);

  React.useEffect(() => {
    if (!ticketDeskQuery.key || appliedDeskQueryKeyRef.current === ticketDeskQuery.key) return;

    if (ticketDeskQuery.focus === 'open_geocoding_queue') {
      appliedDeskQueryKeyRef.current = ticketDeskQuery.key;
      return;
    }

    const nextFilters = Object.entries(ticketDeskQuery.filters).reduce<Partial<typeof filters>>((acc, [key, value]) => {
      if (typeof value !== 'string' || !value) return acc;
      if (key === 'unread') {
        acc.unread = ['true', '1', 'yes', 'si'].includes(value.toLowerCase()) ? 'unread' : value;
        return acc;
      }
      acc[key as keyof typeof filters] = value;
      return acc;
    }, {});

    if (Object.keys(nextFilters).length > 0) {
      setFilters((current) => {
        const changed = Object.entries(nextFilters).some(([key, value]) => current[key as keyof typeof current] !== value);
        return changed ? { ...current, ...nextFilters } : current;
      });
    }

    setDeepLinkFocus(ticketDeskQuery.focus);
    appliedDeskQueryKeyRef.current = ticketDeskQuery.key;
  }, [setFilters, ticketDeskQuery, filters]);

  React.useEffect(() => {
    if (ticketDeskQuery.focus === 'open_geocoding_queue') {
      selectedDeskQueryTicketRef.current = '';
      clearTicketTarget();
      return;
    }

    if (!ticketDeskQuery.ticketId) {
      selectedDeskQueryTicketRef.current = '';
      clearTicketTarget();
      return;
    }

    if (ticketDeskQuery.invalidSourceModel) {
      selectedDeskQueryTicketRef.current = '';
      clearTicketTarget();
      return;
    }

    const querySelectionKey = `${ticketDeskQuery.key}:${ticketDeskQuery.ticketId}:${ticketDeskQuery.sourceModel ?? 'legacy'}`;
    if (selectedDeskQueryTicketRef.current === querySelectionKey) return;
    selectedDeskQueryTicketRef.current = querySelectionKey;
    void resolveDeskTicketTarget(ticketDeskQuery.ticketId, ticketDeskQuery.sourceModel).then((ticket) => {
      if (!ticket) return;
      // Whoever follows a link wants that case, not the list. The phone is only recognised after the first render, so
      // the answer is read when the case arrives; the value from when the search began was always «not a phone».
      linkedTicketReadyRef.current = true;
      if (isMobileRef.current) setActiveMobileView('chat');
    });
  }, [clearTicketTarget, resolveDeskTicketTarget, setActiveMobileView, ticketDeskQuery]);

  React.useEffect(
    () => () => {
      selectedDeskQueryTicketRef.current = '';
      clearTicketTarget();
    },
    [clearTicketTarget],
  );

  const resetOperationalFilters = React.useCallback(() => {
    setFilters((current) => ({
      ...current,
      channel: 'all',
      status: 'all',
      area: 'all',
      agent: 'all',
      priority: 'all',
      sla: 'all',
      unread: 'all',
    }));
  }, [setFilters]);

  const mobileNavButtonClass = (
    value: 'tickets' | 'chat' | 'details',
    disabled?: boolean,
  ) =>
    cn(
      'flex h-11 items-center justify-center gap-1.5 rounded-[8px] border px-2 text-sm font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none',
      mobileView === value
        ? 'border-primary bg-primary text-primary-foreground shadow-sm'
        : 'border-border/70 bg-muted/60 text-foreground/85 hover:border-primary/40 hover:text-foreground',
      disabled && 'hover:border-border/70 hover:text-muted-foreground',
    );

  const handleMobileTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentView: MobileView,
  ) => {
    const availableViews: readonly MobileView[] = selectedTicket
      ? MOBILE_VIEW_SEQUENCE
      : ['tickets'];
    const currentIndex = availableViews.indexOf(currentView);
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % availableViews.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + availableViews.length) % availableViews.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = availableViews.length - 1;
    }

    if (nextIndex === null) return;

    event.preventDefault();
    const nextView = availableViews[nextIndex];
    setActiveMobileView(nextView);
    window.requestAnimationFrame(() => mobileTabRefs.current[nextView]?.focus());
  };

  const hasLoadedInboxData = tickets.length > 0 || filteredTickets.length > 0 || selectedTicket !== null;
  const showInitialLoading = loading && !hasLoadedInboxData;

  if (ticketDeskQuery.focus === 'open_geocoding_queue') {
    return (
      <TerritorialPendingLocationsInbox
        tenantSlug={currentSlug || tenant?.slug}
        initialFacet={ticketDeskQuery.territorialFacet}
        initialZone={ticketDeskQuery.territorialZone}
        embedded={embedded}
      />
    );
  }

  if (showInitialLoading && loadingTimedOut) {
    return (
      <TicketPanelState
        testId="tickets-loading-timeout-state"
        title="La bandeja tarda más de lo esperado"
        description="Todavía no recibimos todos los casos. Podés reintentar sin salir del centro de reclamos."
        icon={AlertTriangle}
        tone="warning"
      >
        <Button type="button" size="sm" className="min-h-11 gap-2" onClick={() => void refreshTickets()}>
          <RefreshCw className="h-4 w-4" />
          Reintentar carga
        </Button>
      </TicketPanelState>
    );
  }

  if (showInitialLoading) {
    return (
      <TicketPanelState
        testId="tickets-loading-state"
        title="Preparando el centro de reclamos"
        description="Ordenando los casos y recuperando las conversaciones disponibles."
        icon={RefreshCw}
      >
        <Button type="button" variant="outline" size="sm" className="min-h-11 gap-2" onClick={() => void refreshTickets()}>
          <RefreshCw className="h-4 w-4 animate-spin" />
          Reintentar
        </Button>
      </TicketPanelState>
    );
  }

  if (error) {
    const isSessionError = /sesión|sesion|iniciá sesión|inicia sesión/i.test(error);
    const isTicketScopeError =
      errorDetails?.actionHint === 'repair_ticket_scope' ||
      Boolean(errorDetails?.reasonCode?.startsWith('missing_'));
    const currentScope = errorDetails?.currentScope ?? {};
    const scopeSummary = [
      ['Organización', currentScope.tenant_slug || currentScope.tenant_id],
      ['Tipo de cuenta', currentScope.tenant_tipo || currentScope.tipo_chat],
      ['Municipio', currentScope.tenant_municipio_id || currentScope.municipio_id || currentScope.empresa_id],
      ['Empresa', currentScope.tenant_pyme_id || currentScope.pyme_id || currentScope.rubro_id],
      ['Perfil', currentScope.canonical_role || currentScope.role],
    ].filter(([, value]) => value !== undefined && value !== null && String(value).trim().length > 0);
    const copyRequestId = async () => {
      if (!errorDetails?.requestId) return;
      await navigator.clipboard?.writeText(errorDetails.requestId);
    };
    const goToLogin = () => {
      if (typeof window === 'undefined') return;
      const next = `${window.location.pathname}${window.location.search}`;
      window.location.href = `/login?next=${encodeURIComponent(next)}`;
    };

    return (
      <TicketPanelState
        testId="tickets-error-state"
        title="No pudimos cargar la bandeja"
        description={error}
        icon={AlertTriangle}
        tone="destructive"
        role="alert"
      >
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <div className="flex flex-wrap gap-2 sm:justify-end">
            {isSessionError ? (
              <Button type="button" size="sm" className="min-h-11 gap-2" onClick={goToLogin}>
                <LogIn className="h-4 w-4" />
                Iniciar sesión
              </Button>
            ) : null}
            <Button type="button" variant="outline" size="sm" className="min-h-11 gap-2" onClick={() => void refreshTickets()}>
              <RefreshCw className="h-4 w-4" />
              Reintentar
            </Button>
          </div>
          {isTicketScopeError ? (
            <details
              data-testid="tickets-access-contract"
              className="w-full rounded-lg border border-amber-500/30 bg-amber-500/10 text-left"
            >
              <summary className="flex min-h-11 cursor-pointer items-center px-3 py-2 text-xs font-semibold text-amber-800 outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-amber-200">
                Revisar datos de acceso
              </summary>
              <div className="border-t border-amber-500/20 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="border-amber-500/40 bg-background/70 text-amber-700 dark:text-amber-200">
                    Reparar acceso
                  </Badge>
                  {errorDetails?.requestId ? (
                    <button
                      type="button"
                      onClick={() => void copyRequestId()}
                      className="inline-flex min-h-11 items-center rounded-full border border-border bg-background/80 px-3 py-2 text-[11px] font-semibold text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      Copiar identificador de soporte
                    </button>
                  ) : null}
                </div>
                <p className="mt-3 text-xs leading-5 text-foreground">
                  La cuenta debe estar vinculada a la organización correcta y a un municipio o empresa antes de operar reclamos.
                </p>
                {scopeSummary.length ? (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {scopeSummary.map(([label, value]) => (
                      <div key={label} className="rounded-lg border border-border/70 bg-background/75 px-3 py-2">
                        <p className="text-[10px] font-semibold text-muted-foreground">{label}</p>
                        <p className="mt-1 truncate text-xs font-medium text-foreground">{String(value)}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
                {errorDetails?.requiredCapabilities?.length ? (
                  <p className="mt-3 text-xs text-muted-foreground">Este perfil necesita acceso a la mesa de reclamos.</p>
                ) : null}
              </div>
            </details>
          ) : null}
        </div>
      </TicketPanelState>
    );
  }

  const requestedTicketId = ticketDeskQuery.ticketId;
  const requestedSourceModel = ticketDeskQuery.sourceModel;
  const hasInvalidRequestedSource = ticketDeskQuery.invalidSourceModel;
  const targetResolutionMatches =
    requestedTicketId !== null &&
    ticketTargetResolution.ticketId === requestedTicketId &&
    (ticketTargetResolution.sourceModel ?? null) === requestedSourceModel;
  const requestedTicketResolved =
    !hasInvalidRequestedSource &&
    targetResolutionMatches &&
    ticketTargetResolution.status === 'resolved';
  const blockRequestedTicket =
    requestedTicketId !== null && (hasInvalidRequestedSource || !requestedTicketResolved);

  if (blockRequestedTicket) {
    const isResolving =
      !hasInvalidRequestedSource && (
        !targetResolutionMatches ||
        ticketTargetResolution.status === 'idle' ||
        ticketTargetResolution.status === 'resolving'
      );
    const isForbidden = targetResolutionMatches && ticketTargetResolution.status === 'forbidden';
    const title = hasInvalidRequestedSource
      ? 'El enlace del caso no es válido'
      : isResolving
        ? `Abriendo reclamo #${requestedTicketId}`
        : isForbidden
          ? 'No tenés acceso a este reclamo'
          : ticketTargetResolution.status === 'not_found'
            ? 'No encontramos el reclamo solicitado'
            : 'No pudimos abrir el reclamo solicitado';
    const message = hasInvalidRequestedSource
      ? 'El origen indicado no corresponde a esta mesa. Volvé a abrir el caso desde la bandeja.'
      : isResolving
        ? 'Estamos verificando el reclamo exacto y tu alcance operativo antes de habilitar la conversación.'
        : ticketTargetResolution.message || 'Reintentá en unos segundos.';

    return (
      <TicketPanelState
        testId="tickets-target-resolution"
        title={title}
        description={message}
        icon={isResolving ? RefreshCw : AlertTriangle}
        tone={isResolving ? 'default' : 'warning'}
        role={isResolving ? 'status' : 'alert'}
      >
        {!isResolving && !hasInvalidRequestedSource ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 gap-2"
            onClick={() => void resolveDeskTicketTarget(requestedTicketId, requestedSourceModel)}
          >
            <RefreshCw className="h-4 w-4" />
            Reintentar apertura
          </Button>
        ) : null}
      </TicketPanelState>
    );
  }

  const panelCardClass = cn(
    'relative flex h-full max-h-full min-h-0 w-full flex-1 flex-col overflow-hidden border border-border/70 bg-card/90 backdrop-blur-md',
    embedded ? 'rounded-none border-x-0 border-b-0 bg-transparent shadow-none' : 'rounded-lg shadow-2xl',
    isMobile && !embedded && 'h-[calc(100dvh-8rem)]',
    conversationFocusMode && !isMobile && 'fixed inset-3 z-50 h-auto max-h-none w-auto rounded-xl border bg-background shadow-[0_24px_90px_rgba(15,23,42,0.45)]',
  );

  const localOpenTickets = tickets.filter((ticket) => !isResolvedTicket(ticket)).length;
  const localUnreadTickets = tickets.filter(hasUnreadTicket).length;
  const localRiskTickets = tickets.filter(isRiskTicket).length;
  const localResolvedTickets = tickets.length - localOpenTickets;
  const summary = inboxSummary?.summary;
  const openTickets = typeof summary?.open === 'number' ? summary.open : localOpenTickets;
  const unreadTickets = typeof summary?.unread === 'number' ? summary.unread : localUnreadTickets;
  const riskTickets = typeof summary?.sla_risk === 'number' ? summary.sla_risk : localRiskTickets;
  const resolvedTickets = typeof summary?.resolved === 'number' ? summary.resolved : localResolvedTickets;
  const recommendedViews = Array.isArray(inboxSummary?.recommended_views) ? inboxSummary.recommended_views : [];
  const unreadFilter = filters.unread ?? 'all';
  const statusFilter = filters.status ?? 'all';
  const channelFilter = filters.channel ?? 'all';
  const areaFilter = filters.area ?? 'all';
  const agentFilter = filters.agent ?? 'all';
  const slaFilter = filters.sla ?? 'all';
  const priorityFilter = filters.priority ?? 'all';
  const operationalFilterBadges = [
    channelFilter !== 'all' ? `Canal: ${formatTicketDisplayLabel(channelFilter, 'Otro canal')}` : null,
    unreadFilter !== 'all' ? `Lectura: ${formatTicketDisplayLabel(unreadFilter, 'Vista seleccionada')}` : null,
    statusFilter !== 'all' ? `Estado: ${formatTicketStatusLabel(statusFilter)}` : null,
    areaFilter !== 'all' ? `Área: ${formatTicketDisplayLabel(areaFilter, 'Área seleccionada')}` : null,
    agentFilter !== 'all' ? `Responsable: ${formatTicketDisplayLabel(agentFilter, 'Selección activa')}` : null,
    slaFilter !== 'all' ? `Plazo: ${formatTicketDisplayLabel(slaFilter, 'Vista seleccionada')}` : null,
    priorityFilter !== 'all' ? `Prioridad: ${formatTicketDisplayLabel(priorityFilter, 'Prioridad seleccionada')}` : null,
  ].filter(Boolean) as string[];
  const compactFilterSummaryLabel =
    operationalFilterBadges.length === 0
      ? 'Sin filtros'
      : operationalFilterBadges.length === 1
        ? operationalFilterBadges[0]
        : `${operationalFilterBadges[0]} +${operationalFilterBadges.length - 1}`;
  const effectiveSidebarVisible = isSidebarVisible && !conversationFocusMode;
  const effectiveDetailsVisible = activeDesktopDetailsVisible;
  const showDetailsAsDrawer = effectiveDetailsVisible && shouldUseDetailsDrawer;
  const showDetailsAsColumn = effectiveDetailsVisible && !shouldUseDetailsDrawer;
  const showDetailsDock = Boolean(
    selectedTicket &&
      !conversationFocusMode &&
      !effectiveDetailsVisible &&
      workspaceWidth >= DETAILS_WITH_SIDEBAR_MIN_WIDTH,
  );
  const drawerDetailMaxWidth = Math.max(
    DETAIL_MIN_WIDTH,
    Math.min(DETAIL_MAX_WIDTH, Math.floor(workspaceWidth - 560)),
  );
  const renderedDetailsWidth = showDetailsAsDrawer
    ? clampDetailWidth(detailsWidth, drawerDetailMaxWidth)
    : detailsWidth;
  const activeDetailMaxWidth = showDetailsAsDrawer ? drawerDetailMaxWidth : DETAIL_MAX_WIDTH;
  const detailColumn = `${renderedDetailsWidth}px`;
  const desktopGridTemplate = effectiveSidebarVisible && showDetailsAsColumn
    ? `${embedded ? EMBEDDED_TICKET_LIST_COLUMN : DESKTOP_TICKET_LIST_COLUMN} minmax(560px, 1fr) ${detailColumn}`
    : effectiveSidebarVisible && showDetailsDock
      ? `${embedded ? EMBEDDED_TICKET_LIST_COLUMN : DESKTOP_TICKET_LIST_COLUMN} minmax(560px, 1fr) ${DETAIL_DOCK_WIDTH}px`
    : effectiveSidebarVisible
      ? `${embedded ? EMBEDDED_TICKET_LIST_COLUMN : DESKTOP_TICKET_LIST_COLUMN} minmax(0, 1fr)`
      : showDetailsAsColumn
        ? `minmax(560px, 1fr) ${detailColumn}`
        : showDetailsDock
          ? `minmax(0, 1fr) ${DETAIL_DOCK_WIDTH}px`
        : 'minmax(0, 1fr)';
  const nextPriorityTicket = getNextOperationalTicket(filteredTickets);
  const isNextPrioritySelected = Boolean(
    nextPriorityTicket && selectedTicket && String(nextPriorityTicket.id) === String(selectedTicket.id),
  );
  const nextPriorityLabel = nextPriorityTicket ? resolveTicketQueueLabel(nextPriorityTicket) : '';
  const nextPriorityCrmQueue = resolveTicketCrmQueue(nextPriorityTicket);
  const primaryOperationalActionLabel =
    nextPriorityTicket && !isNextPrioritySelected
      ? 'Atender prioridad'
      : selectedTicket
        ? 'Responder'
        : 'Actualizar casos';
  const handlePrimaryOperationalAction = () => {
    if (nextPriorityTicket && !isNextPrioritySelected) {
      selectTicket(nextPriorityTicket.id);
      if (isMobile) setActiveMobileView('chat');
      return;
    }
    if (!selectedTicket) {
      void refreshTickets();
      return;
    }
    if (isMobile) setActiveMobileView('chat');
    // «Responder» leaves the cursor where the answer is written.
    window.requestAnimationFrame(() => workspaceRef.current?.querySelector<HTMLElement>('[data-atajo="r"]')?.focus());
  };

  const casoActual = selectedTicket ? filteredTickets.findIndex((ticket) => String(ticket.id) === String(selectedTicket.id)) : -1;
  const casoVecino = (paso: 1 | -1) => (casoActual < 0 ? undefined : filteredTickets[casoActual + paso]);

  const handleToggleDesktopDetails = () => {
    if (conversationFocusMode) {
      if (focusInspectorOpen) {
        closeFocusedDetails();
        return;
      }

      detailsTriggerRef.current = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
      setFocusInspectorOpen(true);
      return;
    }

    if (isDetailsVisible) {
      closeDesktopDetails();
      return;
    }

    detailsTriggerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    if (workspaceWidth < DETAILS_WITH_SIDEBAR_MIN_WIDTH) {
      sidebarVisibilityBeforeDrawerRef.current = isSidebarVisible;
      if (isSidebarVisible) setIsSidebarVisible(false);
    }
    setIsDetailsVisible(true);
  };

  const handleToggleDesktopSidebar = () => {
    if (!isSidebarVisible && isDetailsVisible && workspaceWidth < DETAILS_WITH_SIDEBAR_MIN_WIDTH) {
      setIsDetailsVisible(false);
      sidebarVisibilityBeforeDrawerRef.current = null;
      detailsTriggerRef.current = null;
      setIsSidebarVisible(true);
      return;
    }

    setIsSidebarVisible((visible) => !visible);
  };

  const stopInspectorResize = () => {
    resizeCleanupRef.current?.();
    resizeCleanupRef.current = null;
  };

  const handleInspectorResizePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    stopInspectorResize();

    const startX = event.clientX;
    const startWidth = renderedDetailsWidth;
    const resizeHandle = event.currentTarget;
    const pointerId = event.pointerId;
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;

    const handlePointerMove = (pointerEvent: PointerEvent) => {
      setDetailsWidth(clampDetailWidth(startWidth + startX - pointerEvent.clientX, activeDetailMaxWidth));
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      window.removeEventListener('blur', cleanup);
      resizeHandle.removeEventListener('lostpointercapture', cleanup);
      if (resizeHandle.hasPointerCapture?.(pointerId)) {
        resizeHandle.releasePointerCapture(pointerId);
      }
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      if (resizeCleanupRef.current === cleanup) resizeCleanupRef.current = null;
    };

    resizeHandle.setPointerCapture?.(pointerId);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
    window.addEventListener('blur', cleanup);
    resizeHandle.addEventListener('lostpointercapture', cleanup);
    resizeCleanupRef.current = cleanup;
  };

  const handleInspectorResizeKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    let nextWidth: number | null = null;

    if (event.key === 'ArrowLeft') nextWidth = renderedDetailsWidth + DETAIL_KEYBOARD_STEP;
    if (event.key === 'ArrowRight') nextWidth = renderedDetailsWidth - DETAIL_KEYBOARD_STEP;
    if (event.key === 'Home') nextWidth = DETAIL_MIN_WIDTH;
    if (event.key === 'End') nextWidth = activeDetailMaxWidth;
    if (nextWidth === null) return;

    event.preventDefault();
    setDetailsWidth(clampDetailWidth(nextWidth, activeDetailMaxWidth));
  };

  return (
    <>
    <Card
      ref={workspaceRef}
      className={panelCardClass}
      data-testid="tickets-workspace-card"
      data-viewport-mode={conversationFocusMode ? 'focus' : 'standard'}
      role={conversationFocusMode ? 'dialog' : undefined}
      aria-modal={conversationFocusMode ? true : undefined}
      aria-labelledby={conversationFocusMode ? 'tickets-focus-dialog-title' : undefined}
      tabIndex={conversationFocusMode ? -1 : undefined}
      onKeyDown={handleConversationFocusKeyDown}
    >
      <div
        data-testid={embedded ? 'tickets-embedded-ops-header' : 'tickets-ops-header'}
        className={cn(
          'shrink-0 border-b border-border/70 bg-gradient-to-r from-background/95 via-primary/5 to-background/95',
          embedded ? 'px-2 py-0 sm:px-3 sm:py-1' : 'px-3 py-2 sm:px-4',
        )}
      >
        <div className="flex min-h-12 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
              <ListChecks className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id={conversationFocusMode ? 'tickets-focus-dialog-title' : undefined}
                className="truncate text-sm font-semibold tracking-tight text-foreground sm:text-base"
              >
                {conversationFocusMode
                  ? `Conversación ampliada${selectedTicket?.nro_ticket ? ` · ${selectedTicket.nro_ticket}` : ''}`
                  : tenant?.tipo === 'municipio' ? 'Centro de reclamos' : 'Centro de casos'}
              </h2>
              <p className="hidden truncate text-xs text-muted-foreground sm:block">
                {conversationFocusMode
                  ? 'Historial, respuesta y panel del caso en un espacio de trabajo dedicado.'
                  : 'Revisá los casos, conversá y resolvé sin perder contexto.'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {!isMobile && casoActual >= 0 && filteredTickets.length > 1 ? (
              <div className="flex items-center rounded-lg border border-border/70 bg-background/70" role="group" aria-label="Pasar de un caso a otro">
                {([[-1, 'k', 'Caso anterior', ChevronUp], [1, 'j', 'Caso siguiente', ChevronDown]] as const).map(([paso, tecla, nombre, Icono]) => {
                  const destino = casoVecino(paso);
                  return (
                    <Button key={tecla} type="button" variant="ghost" size="icon" className="h-11 w-10 rounded-lg" disabled={!destino}
                      data-atajo={tecla} aria-keyshortcuts={tecla} aria-label={nombre} title={`${nombre} (${tecla.toUpperCase()})`}
                      onClick={() => { if (destino) selectTicket(destino.id); }}>
                      <Icono className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  );
                })}
              </div>
            ) : null}
            {!isMobile && selectedTicket ? (
              <Button
                ref={conversationFocusButtonRef}
                type="button"
                variant={conversationFocusMode ? 'secondary' : 'outline'}
                size="sm"
                className="min-h-11 gap-1.5 px-3 text-xs"
                onClick={toggleConversationFocusMode}
                aria-pressed={conversationFocusMode}
                aria-controls="tickets-conversation-region"
                data-atajo="v"
                aria-keyshortcuts="v"
                aria-label={conversationFocusMode ? 'Salir de vista ampliada' : 'Ampliar conversación'}
                title={conversationFocusMode ? 'Volver a la bandeja completa (Escape)' : 'Ocultar cola e inspector para ampliar la conversación'}
              >
                {conversationFocusMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                <span className="hidden md:inline">{conversationFocusMode ? 'Salir de vista ampliada' : 'Ampliar conversación'}</span>
              </Button>
            ) : null}
            {realtimeActivity.pending > 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-11 px-3 text-xs"
                onClick={() => {
                  clearRealtimeActivity();
                  void refreshTickets();
                }}
                title={realtimeActivity.lastLabel || 'Revisar novedades'}
              >
                {realtimeActivity.pending.toLocaleString('es-AR')} novedades
              </Button>
            ) : null}
            <Button
              data-testid="tickets-primary-operational-action"
              type="button"
              size="sm"
              className="min-h-11 gap-1.5 px-3 text-xs"
              onClick={handlePrimaryOperationalAction}
              aria-label={
                nextPriorityTicket && !isNextPrioritySelected
                  ? `Atender prioridad: ${nextPriorityCrmQueue?.label || nextPriorityLabel}. ${nextPriorityLabel}`
                  : primaryOperationalActionLabel
              }
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{primaryOperationalActionLabel}</span>
              <span className="sm:hidden">
                {nextPriorityTicket && !isNextPrioritySelected
                  ? 'Prioridad'
                  : selectedTicket
                    ? 'Responder'
                    : 'Actualizar'}
              </span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-11 w-11"
              onClick={() => void refreshTickets()}
              aria-label="Actualizar casos"
              title="Actualizar casos"
            >
              <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            </Button>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  data-testid="tickets-workspace-tools-trigger"
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 gap-1.5 px-3 text-xs"
                  aria-label={
                    operationalFilterBadges.length
                      ? `Más opciones, ${operationalFilterBadges.length} filtros activos`
                      : 'Más opciones'
                  }
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Más opciones</span>
                  {operationalFilterBadges.length ? (
                    <span className="rounded-full bg-primary/15 px-1.5 text-[10px] font-bold text-primary">
                      {operationalFilterBadges.length}
                    </span>
                  ) : null}
                </Button>
              </PopoverTrigger>
              <PopoverContent
                data-testid="tickets-workspace-tools-panel"
                aria-label="Opciones secundarias del centro de reclamos"
                align="end"
                sideOffset={8}
                className="max-h-[min(75vh,42rem)] w-[min(94vw,38rem)] overflow-y-auto rounded-lg border-border/80 p-0 shadow-2xl"
              >
                <div className="border-b border-border/70 px-4 py-3">
                  <p className="text-sm font-semibold text-foreground">Opciones de la mesa</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Indicadores, filtros y herramientas secundarias.
                  </p>
                </div>

                <section className="space-y-2 border-b border-border/70 p-3" aria-labelledby="ticket-queue-indicators-title">
                  <div className="flex items-center justify-between gap-2">
                    <p id="ticket-queue-indicators-title" className="text-xs font-semibold text-foreground">
                      Indicadores de casos
                    </p>
                    {typeof summary?.unassigned === 'number' ? (
                      <Badge variant={summary.unassigned > 0 ? 'secondary' : 'outline'} className="gap-1 text-[10px]">
                        <UserRound className="h-3 w-3" />
                        {summary.unassigned} sin responsable
                      </Badge>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    <TicketOpsStat
                      label="Abiertos"
                      value={openTickets}
                      helper="Casos por resolver"
                      tone="blue"
                      icon={Clock}
                      onClick={() => applyQuickFilter({ status: 'all', unread: 'all', sla: 'all' })}
                      compact
                    />
                    <TicketOpsStat
                      label="Riesgo"
                      value={riskTickets}
                      helper="Plazo vencido"
                      tone="amber"
                      icon={AlertTriangle}
                      onClick={() => applyQuickFilter({ sla: 'risk', priority: 'all' })}
                      compact
                    />
                    <TicketOpsStat
                      label="No leídos"
                      value={unreadTickets}
                      helper="Requieren respuesta"
                      tone="violet"
                      icon={Radio}
                      onClick={() => applyQuickFilter({ unread: 'unread' })}
                      compact
                    />
                    <TicketOpsStat
                      label="Resueltos"
                      value={resolvedTickets}
                      helper="Cerrados o resueltos"
                      tone="emerald"
                      icon={CheckCircle2}
                      onClick={() => applyQuickFilter({ status: 'resuelto' })}
                      compact
                    />
                  </div>
                </section>

                <section className="space-y-2 border-b border-border/70 p-3" aria-labelledby="ticket-queue-filters-title">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p id="ticket-queue-filters-title" className="text-xs font-semibold text-foreground">
                        Vista de los casos
                      </p>
                      <p
                        data-testid={embedded ? 'tickets-embedded-active-filters' : 'tickets-desk-active-filters'}
                        className="truncate text-[11px] text-muted-foreground"
                        title={operationalFilterBadges.join(' | ') || 'Sin filtros'}
                        aria-label={
                          operationalFilterBadges.length
                            ? `Filtros activos: ${operationalFilterBadges.join(', ')}`
                            : 'Sin filtros activos'
                        }
                      >
                        {compactFilterSummaryLabel}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <TicketFilterPopover
                        compact
                        align="end"
                        side="bottom"
                        onReset={resetOperationalFilters}
                        triggerTestId={embedded ? 'tickets-header-filter-button' : 'tickets-desk-filter-button'}
                        panelTestId={embedded ? 'tickets-header-filter-panel' : 'tickets-desk-filter-panel'}
                        className="min-h-11"
                      />
                      {operationalFilterBadges.length ? (
                        <Button type="button" variant="ghost" size="sm" className="min-h-11 px-3 text-xs" onClick={resetOperationalFilters}>
                          <Filter className="mr-1 h-3.5 w-3.5" />
                          Limpiar
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  {recommendedViews.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {recommendedViews.slice(0, 3).map((view, index) => (
                        <Button
                          key={view.id || `recommended_${index}`}
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="min-h-11 max-w-full px-3 text-[11px]"
                          title={view.description || view.label}
                          onClick={() => applyRecommendedView(view.query)}
                        >
                          <span className="truncate">{formatTicketDisplayLabel(view.label, 'Vista recomendada')}</span>
                        </Button>
                      ))}
                    </div>
                  ) : null}
                  {deepLinkFocus ? (
                    <Badge data-testid="tickets-deeplink-focus" variant="outline" className="max-w-full capitalize text-[10px]">
                      Vista solicitada: {formatDeskDeepLinkFocus(deepLinkFocus)}
                    </Badge>
                  ) : null}
                </section>

                <section className="space-y-2 p-3" aria-labelledby="ticket-secondary-actions-title">
                  <p id="ticket-secondary-actions-title" className="text-xs font-semibold text-foreground">
                    Herramientas secundarias
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <CuadrillaFieldModal
                      triggerButton={(
                        <Button type="button" variant="outline" size="sm" className="min-h-11 gap-1.5 text-xs">
                          <UserRound className="h-3.5 w-3.5" />
                          Operación de cuadrillas
                        </Button>
                      )}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11 gap-1.5 text-xs"
                      onClick={() => {
                        clearRealtimeActivity();
                        void refreshTickets();
                      }}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Sincronizar ahora
                    </Button>
                  </div>
                </section>
              </PopoverContent>
            </Popover>
          </div>
        </div>
      </div>
      {isMobile ? (
        <div className="flex h-full min-h-0 w-full max-w-full flex-1 flex-col overflow-hidden" data-testid="tickets-mobile-layout">
          <div className="shrink-0 border-b border-border/70 bg-card/80 px-2 py-1.5 shadow-sm">
            <div
              className="grid grid-cols-3 gap-1.5"
              role="tablist"
              aria-label="Vistas del centro de casos"
              aria-orientation="horizontal"
            >
              <button
                ref={(node) => { mobileTabRefs.current.tickets = node; }}
                type="button"
                role="tab"
                id={getMobileTabId('tickets')}
                onClick={() => setActiveMobileView('tickets')}
                onKeyDown={(event) => handleMobileTabKeyDown(event, 'tickets')}
                className={mobileNavButtonClass('tickets')}
                aria-selected={mobileView === 'tickets'}
                aria-controls={getMobilePanelId('tickets')}
                tabIndex={mobileView === 'tickets' ? 0 : -1}
              >
                <PanelLeft className="h-4 w-4" />
                <span>Casos</span>
              </button>
              <button
                ref={(node) => { mobileTabRefs.current.chat = node; }}
                type="button"
                role="tab"
                id={getMobileTabId('chat')}
                onClick={() => setActiveMobileView('chat')}
                onKeyDown={(event) => handleMobileTabKeyDown(event, 'chat')}
                className={mobileNavButtonClass('chat', !selectedTicket)}
                aria-selected={mobileView === 'chat'}
                aria-controls={getMobilePanelId('chat')}
                tabIndex={mobileView === 'chat' ? 0 : -1}
                disabled={!selectedTicket}
              >
                <MessageSquare className="h-4 w-4" />
                <span>Conversación</span>
              </button>
              <button
                ref={(node) => { mobileTabRefs.current.details = node; }}
                type="button"
                role="tab"
                id={getMobileTabId('details')}
                onClick={() => setActiveMobileView('details')}
                onKeyDown={(event) => handleMobileTabKeyDown(event, 'details')}
                className={mobileNavButtonClass('details', !selectedTicket)}
                aria-selected={mobileView === 'details'}
                aria-controls={getMobilePanelId('details')}
                tabIndex={mobileView === 'details' ? 0 : -1}
                disabled={!selectedTicket}
              >
                <Info className="h-4 w-4" />
                <span>Resolver</span>
              </button>
            </div>
          </div>
          <div className="relative min-h-0 flex-1 overflow-hidden" data-testid="tickets-mobile-viewport">
            <AnimatePresence
              initial={false}
              custom={mobileTransitionDirection}
              mode="sync"
            >
              {mobileView === 'tickets' && (
                <motion.div
                  key="tickets"
                  variants={effectiveMobileViewVariants}
                  initial={reduceMotion ? false : 'enter'}
                  animate="center"
                  exit="exit"
                  custom={mobileTransitionDirection}
                  transition={effectiveMobileViewTransition}
                  className="absolute inset-0 flex h-full min-h-0 min-w-0 overflow-hidden"
                  role="tabpanel"
                  id={getMobilePanelId('tickets')}
                  aria-labelledby={getMobileTabId('tickets')}
                  tabIndex={0}
                >
                  <Sidebar
                    compact={embedded}
                    showFilterControl={!embedded}
                    showListSummaryBar={false}
                    className="h-full min-h-0 w-full min-w-full"
                    onTicketSelected={handleMobileTicketSelection}
                  />
                </motion.div>
              )}
              {mobileView === 'chat' && (
                <motion.div
                  key="chat"
                  variants={effectiveMobileViewVariants}
                  initial={reduceMotion ? false : 'enter'}
                  animate="center"
                  exit="exit"
                  custom={mobileTransitionDirection}
                  transition={effectiveMobileViewTransition}
                  className="absolute inset-0 flex h-full min-h-0 min-w-0 overflow-hidden"
                  role="tabpanel"
                  id={getMobilePanelId('chat')}
                  aria-labelledby={getMobileTabId('chat')}
                  tabIndex={0}
                >
                  <ConversationPanel
                    isMobile={true}
                    isSidebarVisible={false}
                    isDetailsVisible={false}
                    onToggleSidebar={() => setActiveMobileView('tickets')}
                    onToggleDetails={() => setActiveMobileView('details')}
                    canToggleSidebar
                    showDetailsToggle
                  />
                </motion.div>
              )}
              {mobileView === 'details' && (
                <motion.div
                  key="details"
                  variants={effectiveMobileViewVariants}
                  initial={reduceMotion ? false : 'enter'}
                  animate="center"
                  exit="exit"
                  custom={mobileTransitionDirection}
                  transition={effectiveMobileViewTransition}
                  className="absolute inset-0 flex h-full min-h-0 min-w-0 overflow-hidden"
                  role="tabpanel"
                  id={getMobilePanelId('details')}
                  aria-labelledby={getMobileTabId('details')}
                  tabIndex={0}
                >
                  <DetailsPanel onClose={() => setActiveMobileView('chat')} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {selectedTicket && (mobileView === 'chat' || mobileView === 'details') ? (
            <nav
              data-testid="mobile-ticket-action-bar"
              aria-label="Acciones rápidas del caso"
              className="shrink-0 border-t border-border bg-card/95 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_hsl(var(--foreground)/0.06)] backdrop-blur"
            >
              <div className="grid grid-cols-3 gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[44px] gap-1.5 px-2 text-xs font-semibold"
                  onClick={() => setActiveMobileView('tickets')}
                >
                  <PanelLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Bandeja</span>
                </Button>
                <Button
                  type="button"
                  variant="default"
                  className="min-h-[44px] gap-1.5 px-2 text-xs font-semibold"
                  onClick={() => {
                    if (mobileView !== 'chat') {
                      setActiveMobileView('chat');
                    }
                    window.requestAnimationFrame(() => {
                      const composer = workspaceRef.current?.querySelector<HTMLElement>(
                        'textarea[aria-label="Responder el caso"], textarea, input[placeholder*="Responder"]',
                      );
                      composer?.focus();
                    });
                  }}
                >
                  <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Responder</span>
                </Button>
                <Button
                  type="button"
                  variant={mobileView === 'details' ? 'secondary' : 'outline'}
                  className="min-h-[44px] gap-1.5 px-2 text-xs font-semibold"
                  aria-pressed={mobileView === 'details'}
                  onClick={() => setActiveMobileView(mobileView === 'details' ? 'chat' : 'details')}
                >
                  <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{mobileView === 'details' ? 'Chat' : 'Ficha'}</span>
                </Button>
              </div>
            </nav>
          ) : null}
        </div>
      ) : (
        <div
          data-testid="tickets-desktop-grid"
          className="relative grid h-full min-h-0 w-full flex-1 overflow-hidden"
          data-conversation-focus={conversationFocusMode ? 'true' : 'false'}
          data-detail-presentation={showDetailsAsDrawer ? 'drawer' : showDetailsAsColumn ? 'column' : showDetailsDock ? 'dock' : 'collapsed'}
          style={{ gridTemplateColumns: desktopGridTemplate }}
        >
          {effectiveSidebarVisible && (
            <section
              className="flex min-h-0 min-w-0 flex-col overflow-hidden border-r border-border/70"
              data-testid="tickets-list-region"
              role="region"
              aria-labelledby="tickets-queue-column-title"
            >
              <TicketWorkspaceColumnHeader
                id="tickets-queue-column-title"
                title="Casos por atender"
                description="Casos ordenados por urgencia y actividad pendiente."
              />
              <Sidebar
                compact={embedded}
                showFilterControl={isMobile && !embedded}
                showListSummaryBar={false}
                showQueueMetrics={false}
                className="min-h-0 flex-1 border-r-0"
              />
            </section>
          )}

          <section
            className="flex min-h-0 min-w-0 flex-col overflow-hidden"
            data-testid="tickets-conversation-region"
            id="tickets-conversation-region"
            role="region"
            aria-labelledby={conversationFocusMode ? undefined : 'tickets-conversation-column-title'}
            aria-label={conversationFocusMode ? 'Conversación ampliada' : undefined}
          >
            {!conversationFocusMode ? (
              <TicketWorkspaceColumnHeader
                id="tickets-conversation-column-title"
                title="Caso y conversación"
                description="Intercambio con la persona y acciones principales del caso."
              />
            ) : null}
            <div className="min-h-0 flex-1 overflow-hidden">
              <ConversationPanel
                isMobile={false}
                isSidebarVisible={effectiveSidebarVisible}
                isDetailsVisible={effectiveDetailsVisible}
                onToggleSidebar={handleToggleDesktopSidebar}
                onToggleDetails={handleToggleDesktopDetails}
                canToggleSidebar
                showDetailsToggle
                operationalWorkspace
              />
            </div>
          </section>

          {showDetailsDock ? (
            <TicketInspectorDock
              buttonRef={detailsDockButtonRef}
              onOpen={handleToggleDesktopDetails}
            />
          ) : null}

          {showDetailsAsColumn && (
            <section
              id="tickets-resolution-panel"
              className="relative flex min-h-0 min-w-0 flex-col overflow-hidden border-l border-border/70"
              data-testid="tickets-detail-region"
              data-inspector-width={renderedDetailsWidth}
              role="region"
              aria-labelledby="tickets-resolution-column-title"
              style={{ width: renderedDetailsWidth, minWidth: DETAIL_MIN_WIDTH, maxWidth: DETAIL_MAX_WIDTH }}
            >
              <TicketInspectorResizeHandle
                width={renderedDetailsWidth}
                maxWidth={activeDetailMaxWidth}
                onPointerDown={handleInspectorResizePointerDown}
                onKeyDown={handleInspectorResizeKeyDown}
              />
              <TicketWorkspaceColumnHeader
                id="tickets-resolution-column-title"
                title="Cómo resolverlo"
                description="Siguiente paso, responsable y herramientas para resolver."
              />
              <div className="min-h-0 flex-1 overflow-hidden">
                <DetailsPanel
                  className="h-full w-full border-l-0"
                  onClose={conversationFocusMode ? closeFocusedDetails : closeDesktopDetails}
                  operationalWorkspace
                />
              </div>
            </section>
          )}

          <AnimatePresence initial={false}>
            {showDetailsAsDrawer ? (
              <motion.section
                id="tickets-resolution-panel"
                key="ticket-details-drawer"
                initial={{ opacity: 0, x: 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 28 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="absolute inset-y-0 right-0 z-30 flex min-w-0 max-w-[calc(100%-3rem)] flex-col overflow-hidden border-l border-border/80 bg-background shadow-[-18px_0_42px_rgba(15,23,42,0.24)]"
                data-testid="tickets-detail-drawer"
                data-inspector-width={renderedDetailsWidth}
                aria-labelledby="tickets-resolution-drawer-title"
                aria-modal="false"
                role="dialog"
                ref={detailsDrawerRef}
                style={{ width: renderedDetailsWidth }}
              >
                <TicketInspectorResizeHandle
                  width={renderedDetailsWidth}
                  maxWidth={activeDetailMaxWidth}
                  onPointerDown={handleInspectorResizePointerDown}
                  onKeyDown={handleInspectorResizeKeyDown}
                />
                <TicketWorkspaceColumnHeader
                  id="tickets-resolution-drawer-title"
                  title="Cómo resolverlo"
                  description="Inspector adaptable con siguiente paso, responsable y herramientas para resolver."
                />
                <div className="min-h-0 flex-1 overflow-hidden">
                  <DetailsPanel
                    className="h-full w-full border-l-0"
                    onClose={conversationFocusMode ? closeFocusedDetails : closeDesktopDetails}
                    operationalWorkspace
                  />
                </div>
              </motion.section>
            ) : null}
          </AnimatePresence>
        </div>
      )}
    </Card>
    {conversationFocusMode ? (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-[2px]"
        data-testid="tickets-focus-backdrop"
      />
    ) : null}
    </>
  );
};

export default NewTicketsPanel;
