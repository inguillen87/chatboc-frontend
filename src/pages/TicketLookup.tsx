import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { Input } from "@/components/ui/input";
import EstadoReclamo from "@/components/tickets/publico/EstadoReclamo";
import { SolapasPanel, idSolapa } from "@/components/ui/solapas-panel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  getTicketByNumber,
  getTicketTimeline,
  getTicketMessages,
  getLiveChatScheduleStatus,
  sendMessage,
  updateTicketPresence,
  updateTicketReadState,
} from "@/services/ticketService";
import type { LiveChatScheduleStatus } from "@/services/ticketService";
import {
  Ticket,
  Message,
  TicketHistoryEvent,
  TicketRealtimeState,
  UnifiedConversationStreamItem,
} from "@/types/tickets";
import { getErrorMessage, ApiError } from "@/utils/api";
import {
  CheckCircle2,
  Clock,
  MapPin,
  XCircle,
  MessageCircle,
  Search,
  FileText,
  AlertCircle,
  Camera,
  User,
  Loader2,
  ShieldCheck,
  MessagesSquare,
  CheckCheck,
  HelpCircle,
} from "lucide-react";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import Confetti from "@/components/ui/Confetti";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { safeLocalStorage } from "@/utils/safeLocalStorage";
import getOrCreateAnonId from "@/utils/anonIdGenerator";
import { trackFrontendEvent } from "@/utils/frontendTelemetry";
import { normalizeTicketLocation } from "@/utils/location";

const TrackingMap = React.lazy(() => import("@/components/ui/TrackingMap"));
const PUBLIC_TICKET_SIGNALING_ENABLED =
  import.meta.env.VITE_PUBLIC_TICKET_SIGNALING_ENABLED === "true";

const STATUS_CONFIG: Record<
  string,
  {
    label: string;
    color: string;
    accent: string;
    icon: any;
    step: number;
    description: string;
  }
> = {
  pendiente: {
    label: "Recibido",
    color: "bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
    accent: "from-blue-500/10 via-card to-amber-50 dark:via-card dark:to-card",
    icon: Clock,
    step: 1,
    description: "Tu reclamo ha sido recibido y está pendiente de asignación.",
  },
  abierto: {
    label: "Recibido",
    color: "bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
    accent: "from-blue-500/10 via-card to-amber-50 dark:via-card dark:to-card",
    icon: Clock,
    step: 1,
    description: "Tu reclamo ha sido registrado en el sistema.",
  },
  en_proceso: {
    label: "En Proceso",
    color: "bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800",
    accent: "from-blue-500/15 via-blue-100/70 to-card dark:via-card dark:to-card",
    icon: AlertCircle,
    step: 2,
    description: "Estamos trabajando en la solución de tu reclamo.",
  },
  esperando_agente_en_vivo: {
    label: "Esperando agente",
    color: "bg-violet-100 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800",
    accent: "from-violet-500/15 via-violet-100/70 to-card dark:via-card dark:to-card",
    icon: MessageCircle,
    step: 2,
    description: "Tu reclamo ya está derivado para atención en vivo.",
  },
  en_vivo: {
    label: "En vivo",
    color: "bg-violet-100 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800",
    accent: "from-violet-500/15 via-violet-100/70 to-card dark:via-card dark:to-card",
    icon: MessageCircle,
    step: 2,
    description: "Ya hay una conversación en vivo activa sobre tu reclamo.",
  },
  asignado: {
    label: "En Proceso",
    color: "bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800",
    accent: "from-blue-500/15 via-blue-100/70 to-card dark:via-card dark:to-card",
    icon: User,
    step: 2,
    description: "Un agente ha sido asignado a tu caso.",
  },
  resuelto: {
    label: "Resuelto",
    color: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
    accent: "from-emerald-500/15 via-emerald-100/70 to-card dark:via-card dark:to-card",
    icon: CheckCircle2,
    step: 3,
    description: "El reclamo ha sido solucionado exitosamente.",
  },
  cerrado: {
    label: "Cerrado",
    color: "bg-gray-100 dark:bg-gray-950/50 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-800",
    accent: "from-slate-500/10 via-muted to-card dark:via-card dark:to-card",
    icon: CheckCircle2,
    step: 3,
    description: "El caso ha sido cerrado.",
  },
  cancelado: {
    label: "Cancelado",
    color: "bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800",
    accent: "from-red-500/15 via-red-100/70 to-card dark:via-card dark:to-card",
    icon: XCircle,
    step: 0,
    description: "El reclamo fue cancelado.",
  },
  rechazado: {
    label: "Rechazado",
    color: "bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800",
    accent: "from-red-500/15 via-red-100/70 to-card dark:via-card dark:to-card",
    icon: XCircle,
    step: 0,
    description: "El reclamo no pudo ser procesado.",
  },
};

const TICKET_STEPS = [
  { id: "pendiente", label: "Recibido" },
  { id: "en_proceso", label: "En Proceso" },
  { id: "resuelto", label: "Resuelto" },
];

const formatEventDate = (value?: string | null) => {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return format(parsed, "d 'de' MMMM, HH:mm", { locale: es });
};

const formatMessageDate = (value?: string | null) => {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return format(parsed, "d MMM · HH:mm", { locale: es });
};

const formatShortDate = (value?: string | null) => {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return format(parsed, "d MMM yyyy", { locale: es });
};

const formatLastSync = (value?: Date | null) => {
  if (!value) return "Actualizando estado";
  const seconds = Math.max(
    0,
    Math.round((Date.now() - value.getTime()) / 1000),
  );
  if (seconds < 15) return "Actualizado hace instantes";
  if (seconds < 60) return `Actualizado hace ${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `Actualizado hace ${minutes} min`;
  return `Actualizado ${format(value, "d MMM · HH:mm", { locale: es })}`;
};

type TicketNumberFallbackFields = Ticket & {
  ticket_number?: string | number | null;
  numero_ticket?: string | number | null;
  numero?: string | number | null;
  ticket_id?: string | number | null;
};

const resolvePublicTicketNumber = (
  ticket?: Ticket | null,
  fallback?: string | number | null,
) => {
  if (!ticket) return fallback ? String(fallback).trim() : "";
  const source = ticket as TicketNumberFallbackFields;
  const candidate =
    source.nro_ticket ||
    source.ticket_number ||
    source.numero_ticket ||
    source.numero ||
    fallback ||
    source.ticket_id ||
    source.id;
  return candidate ? String(candidate).trim() : "";
};

const coerceNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const pickCoordinate = (...values: unknown[]): number | null => {
  for (const value of values) {
    const parsed = coerceNumber(value);
    if (parsed !== null) return parsed;
  }
  return null;
};

const readStoredPublicAccess = () => {
  try {
    const raw = safeLocalStorage.getItem("ticket_public_access");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

const getPublicHistoryNotice = (value: unknown): string | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const scope = value as Record<string, unknown>;
  if (scope.contract_version !== "tickets.history_scope.v1" ||
      scope.scope !== "ticket_comments_only" ||
      scope.legacy_conversations_included !== false || scope.retryable !== false ||
      typeof scope.notice !== "string" || !scope.notice.trim()) return null;
  return scope.notice;
};

const normalizeOperationalKey = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

/** «unknown», «sla_unknown»: the system has no data. Nothing to tell, so nothing is shown. */
const esDesconocido = (value: string) => /(^|_)(unknown|desconocido|none|null)$/.test(normalizeOperationalKey(value));

const PUBLIC_OPERATIONAL_LABELS: Record<string, string> = {
  age_hours: "Antigüedad",
  inactivity_hours: "Sin novedades",
  response_hours: "Tiempo de respuesta",
  first_response_hours: "Primera respuesta",
  sla_sin_asignar: "Plazo pendiente",
  sin_asignar: "Pendiente de asignación",
  on_track: "En plazo",
  nearing_sla: "Por vencer",
  por_vencer: "Por vencer",
  breached: "Vencido",
  warning: "En riesgo",
  unread: "Pendiente de revisión",
  status_change: "Cambio de estado",
};

const INTERNAL_OPERATIONAL_METRIC_KEYS = new Set([
  "active_viewers_count",
  "idle_viewers_count",
  "idle_viewer_count",
  "read_count",
  "read_state",
  "last_read_comment_id",
  "latest_comment_id",
  "unread_viewer_count",
  "viewer_count",
]);

const INTERNAL_OPERATIONAL_BADGE_KEYS = new Set([
  ...INTERNAL_OPERATIONAL_METRIC_KEYS,
  "priority_breakdown",
  "priority_score",
  "recommended_next_action",
]);

const formatOperationalLabel = (value: string) => {
  const key = normalizeOperationalKey(value);
  if (PUBLIC_OPERATIONAL_LABELS[key]) {
    return PUBLIC_OPERATIONAL_LABELS[key];
  }
  return value.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
};

const formatOperationalMetricValue = (key: string, value: string) => {
  if (key.endsWith("_hours")) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return `${parsed.toFixed(parsed >= 10 ? 0 : 1)} h`;
    }
  }
  return value;
};

type PublicOperationalMetric = {
  key: string;
  label: string;
  value: string;
};

const normalizeOperationalBadges = (value: Ticket["operational_badges"]) => {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        const candidate = [item.label, item.text, item.value].find(
          (entry) => typeof entry === "string" && entry.trim(),
        );
        return typeof candidate === "string" ? candidate.trim() : "";
      }
      return "";
    })
    .filter(Boolean);
};

const normalizeOperationalMetrics = (value: Ticket["operational_metrics"]) => {
  const normalizeMetric = (
    label: string,
    metricValue: string | number,
  ): PublicOperationalMetric | null => {
    const key = normalizeOperationalKey(label);
    if (!key || INTERNAL_OPERATIONAL_METRIC_KEYS.has(key)) {
      return null;
    }
    return {
      key,
      label: formatOperationalLabel(label),
      value: formatOperationalMetricValue(key, String(metricValue)),
    };
  };

  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const label = typeof item.label === "string" ? item.label : null;
        const metricValue =
          typeof item.value === "string" || typeof item.value === "number"
            ? String(item.value)
            : null;
        return label && metricValue ? normalizeMetric(label, metricValue) : null;
      })
      .filter((item): item is PublicOperationalMetric => Boolean(item));
  }

  if (value && typeof value === "object") {
    return Object.entries(value)
      .map(([label, metricValue]) => {
        if (
          metricValue === null ||
          metricValue === undefined ||
          metricValue === ""
        )
          return null;
        if (typeof metricValue !== "string" && typeof metricValue !== "number") {
          return null;
        }
        return normalizeMetric(label, metricValue);
      })
      .filter((item): item is PublicOperationalMetric => Boolean(item));
  }

  return [];
};

const getUnifiedStreamAppearance = (item: UnifiedConversationStreamItem) => {
  if (item.actor_type === "agent") {
    return {
      dotClassName: "bg-emerald-500",
      badgeClassName: "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300",
      label: "Atención",
    };
  }

  if (item.actor_type === "citizen") {
    return {
      dotClassName: "bg-blue-500",
      badgeClassName: "border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300",
      label: "Tu actividad",
    };
  }

  return {
    dotClassName: "bg-violet-500",
    badgeClassName: "border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300",
    label: "Sistema",
  };
};

/**
 * On a first visit the app is still writing down whose page this is, and that retires the requests already on their
 * way. Whoever came from the link in their message has to see the claim anyway, so the same read is made again.
 */
const buscarSinCortes = async <T,>(leer: () => Promise<T>, vigente: () => boolean): Promise<T> => {
  for (let intento = 0; ; intento += 1) {
    try {
      return await leer();
    } catch (error) {
      if ((error as Error)?.name !== "AbortError" || intento >= 3 || !vigente()) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250 * (intento + 1)));
    }
  }
};

type ParteReclamo = "conversacion" | "datos" | "actividad" | "ayuda";
/** The latest messages are the ones people come for; the earlier ones are one tap away. */
const MENSAJES_A_LA_VISTA = 6;

const Dato = ({ nombre, valor }: { nombre: string; valor: string }) => (
  <div className="min-w-0">
    <dt className="text-xs text-foreground/75">{nombre}</dt>
    <dd className="mt-0.5 break-words text-sm font-semibold text-foreground">{valor}</dd>
  </div>
);

const EmptyConversationState = () => (
  <div className="rounded-2xl border border-dashed border-border bg-muted px-6 py-6 text-center">
    <p className="text-sm font-semibold text-foreground">Todavía no hay mensajes públicos</p>
    <p className="mt-1 text-sm text-foreground/80">Cuando el equipo te responda, lo vas a leer acá.</p>
  </div>
);

export default function TicketLookup() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const lookupFormId = React.useId();

  const [inputTicketId, setInputTicketId] = useState(ticketId || "");
  const [inputPin, setInputPin] = useState(searchParams.get("pin") || "");
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [timelineHistory, setTimelineHistory] = useState<TicketHistoryEvent[]>(
    [],
  );
  const [unifiedConversationStream, setUnifiedConversationStream] = useState<
    UnifiedConversationStreamItem[]
  >([]);
  const [publicMessages, setPublicMessages] = useState<Message[]>([]);
  const [realtimeState, setRealtimeState] = useState<TicketRealtimeState | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [refreshingConversation, setRefreshingConversation] = useState(false);
  const [submittingPublicMessage, setSubmittingPublicMessage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supportRequestId, setSupportRequestId] = useState<string | null>(null);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [supportMode, setSupportMode] = useState<"comment" | "live">("comment");
  const [liveChatStatus, setLiveChatStatus] = useState<LiveChatScheduleStatus | null>(null);
  const presenceFailureCountRef = useRef(0);
  const presenceCircuitUntilRef = useRef(0);
  const publicRefreshInFlightRef = useRef(false);
  const publicLookupsInFlightRef = useRef(0);
  const publicLookupRevisionRef = useRef(0);
  const verifiedPublicAccessRef = useRef<{ revision: number; pin: string } | null>(null);
  const messageBoxRef = useRef<HTMLTextAreaElement | null>(null);
  const [message, setMessage] = useState("");
  const [primaryImageUrl, setPrimaryImageUrl] = useState<string | null>(null);
  const [parte, setParte] = useState<ParteReclamo>("conversacion");
  const [todosLosMensajes, setTodosLosMensajes] = useState(false);
  const datosAbiertosRef = useRef(false);
  const panelId = `${React.useId()}-reclamo`;
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [publicAccessSource, setPublicAccessSource] = useState<
    "manual" | "url" | "restored"
  >("manual");

  const storedPublicAccess = useMemo(
    () => readStoredPublicAccess(),
    [ticketId],
  );
  const currentPin = useMemo(() => {
    const routePin = (searchParams.get("pin") || "").trim();
    if (routePin) return routePin;
    const storedTicketId = String(storedPublicAccess?.ticketId || "");
    const storedTicketNumber = String(storedPublicAccess?.ticketNumber || "");
    if (
      ticketId &&
      ((storedTicketId && storedTicketId === ticketId) ||
        (storedTicketNumber && storedTicketNumber === ticketId)) &&
      typeof storedPublicAccess?.pin === "string"
    ) {
      return storedPublicAccess.pin.trim();
    }
    return "";
  }, [searchParams, storedPublicAccess, ticketId]);

  useEffect(() => {
    const routePin = (searchParams.get("pin") || "").trim();
    setInputTicketId(ticketId || "");
    setInputPin(currentPin);
    if (routePin) {
      setPublicAccessSource("url");
      return;
    }

    const storedTicketId = String(storedPublicAccess?.ticketId || "");
    const storedTicketNumber = String(storedPublicAccess?.ticketNumber || "");
    if (
      ticketId &&
      (storedTicketId === ticketId || storedTicketNumber === ticketId) &&
      typeof storedPublicAccess?.pin === "string" &&
      storedPublicAccess.pin.trim()
    ) {
      setPublicAccessSource("restored");
      trackFrontendEvent("tracking_public_access_restored", {
        ticket_id: ticketId,
        ticket_number: storedPublicAccess?.ticketNumber || undefined,
        tenant_slug: storedPublicAccess?.tenantSlug || undefined,
      });
      return;
    }

    setPublicAccessSource("manual");
  }, [currentPin, searchParams, storedPublicAccess, ticketId]);

  const syncPublicAccess = useCallback(
    (resolvedTicket: Ticket | null, pin: string) => {
      if (!resolvedTicket?.id || !pin) return;
      const anonId = getOrCreateAnonId();
      safeLocalStorage.setItem(
        "ticket_public_access",
        JSON.stringify({
          ticketId: resolvedTicket.id,
          ticketNumber: resolvePublicTicketNumber(resolvedTicket),
          pin,
          consulta_pin: pin,
          anon_id: anonId || null,
          tenantSlug: resolvedTicket.tenant_slug || null,
          tipo: resolvedTicket.tipo || "municipio",
          updatedAt: new Date().toISOString(),
        }),
      );
    },
    [],
  );

  const loadConversationData = useCallback(
    async (resolvedTicket: Ticket, pin: string, silent = false, isCurrent: () => boolean = () => true) => {
      if (!silent) {
        setRefreshingConversation(true);
      }
      try {
        const [timeline, messages] = await Promise.all([
          getTicketTimeline(
            resolvedTicket.id,
            resolvedTicket.tipo || "municipio",
            {
              public: true,
              pin,
            },
          ).catch((msgErr) => {
            console.warn("Error fetching timeline", msgErr);
            return {
              estado_chat: "",
              history: resolvedTicket.history || [],
              messages: [],
              unified_conversation_stream: [],
            };
          }),
          getTicketMessages(
            resolvedTicket.id,
            resolvedTicket.tipo || "municipio",
            {
              public: true,
              pin,
            },
          ).catch((msgErr) => {
            console.warn("Error fetching messages", msgErr);
            return {
              messages: resolvedTicket.messages || [],
              realtimeState: resolvedTicket.realtime_state || null,
              realtime_state: resolvedTicket.realtime_state || null,
            };
          }),
        ]);

        if (!isCurrent()) return;
        setTimelineHistory(timeline.history || []);
        setUnifiedConversationStream(
          Array.isArray(timeline.unified_conversation_stream)
            ? timeline.unified_conversation_stream
            : [],
        );
        const messageCollection = Array.isArray((messages as any).messages)
          ? (messages as any).messages
          : Array.isArray(messages)
            ? messages
            : [];
        const initialMessages = Array.isArray(resolvedTicket.messages)
          ? resolvedTicket.messages
          : [];
        const fallbackMessages =
          messageCollection.length > 0
            ? messageCollection
            : timeline.messages?.length
              ? timeline.messages
              : initialMessages;
        const nextRealtimeState =
          (messages as any)?.realtimeState ||
          (timeline as any)?.realtime_state ||
          resolvedTicket.realtime_state ||
          null;
        setPublicMessages(fallbackMessages);
        setRealtimeState(nextRealtimeState);
        setTicket((prev) =>
          prev
            ? {
                ...prev,
                history: timeline.history || prev.history || [],
                messages:
                  fallbackMessages.length > 0
                    ? fallbackMessages
                    : prev.messages || [],
                realtime_state: nextRealtimeState,
                priority_score:
                  resolvedTicket.priority_score ?? prev.priority_score ?? null,
                priority_breakdown:
                  resolvedTicket.priority_breakdown ?? prev.priority_breakdown ?? null,
                recommended_next_action:
                  resolvedTicket.recommended_next_action ??
                  prev.recommended_next_action ??
                  null,
              }
            : prev,
        );
        setLastSyncedAt(new Date());
      } finally {
        if (!silent && isCurrent()) {
          setRefreshingConversation(false);
        }
      }
    },
    [],
  );

  const performSearch = useCallback(
    async (searchId?: string, searchPin?: string) => {
      const id = (searchId || "").trim();
      const pinVal = (searchPin || "").trim();

      if (!id) return;
      const revision = ++publicLookupRevisionRef.current;
      const isCurrent = () => publicLookupRevisionRef.current === revision;
      verifiedPublicAccessRef.current = null;
      setTicket(null);
      setRefreshingConversation(false);
      setSubmittingPublicMessage(false);
      if (!pinVal) {
        setError("El PIN es obligatorio para consultar el reclamo");
        setTicket(null);
        setLoading(false);
        return;
      }

      publicLookupsInFlightRef.current += 1;
      setLoading(true);
      setError(null);
      setSupportRequestId(null);
      setTimelineHistory([]);
      setUnifiedConversationStream([]);
      setPublicMessages([]);
      setRealtimeState(null);
      setPrimaryImageUrl(null);

      try {
        const data = await buscarSinCortes(() => getTicketByNumber(id, pinVal), isCurrent);
        if (!isCurrent()) return;
        const normalizedTicket = {
          ...data,
          history: data.history || [],
          messages: data.messages || [],
        };
        verifiedPublicAccessRef.current = { revision, pin: pinVal };
        setTicket(normalizedTicket);
        setPublicMessages(normalizedTicket.messages || []);
        syncPublicAccess(normalizedTicket, pinVal);
        trackFrontendEvent("tracking_public_lookup_succeeded", {
          ticket_id: normalizedTicket.id,
          ticket_number: resolvePublicTicketNumber(normalizedTicket, id),
          status: normalizedTicket.estado,
          access_source: publicAccessSource,
          tenant_slug: normalizedTicket.tenant_slug || undefined,
        });

        const img =
          data.archivo_url || data.imagen_url || data.attachment_info?.url;
        if (img) setPrimaryImageUrl(img);

        await loadConversationData(normalizedTicket, pinVal, false, isCurrent);
      } catch (err) {
        if (!isCurrent()) return;
        const apiErr = err as ApiError;
        const resolvedRequestId =
          typeof apiErr?.requestId === "string" && apiErr.requestId.trim()
            ? apiErr.requestId.trim()
            : null;
        setSupportRequestId(resolvedRequestId);
        trackFrontendEvent("tracking_public_lookup_failed", {
          ticket_lookup: id,
          status: apiErr?.status || "unknown",
          access_source: publicAccessSource,
          request_id: resolvedRequestId,
        });
        if (apiErr?.status === 404) {
          setError("No encontramos un reclamo con ese número y ese PIN. Revisá los dos datos.");
        } else if (apiErr?.status === 403) {
          trackFrontendEvent("tracking_403_detected", {
            ticket_lookup: id,
            access_source: publicAccessSource,
          });
          setError("PIN incorrecto.");
        } else if (apiErr?.status === 429) {
          setError("Probaste varias veces seguidas. Esperá unos minutos y volvé a intentar.");
        } else {
          // The code for support has its own line below: it does not belong in the sentence.
          setError(getErrorMessage(err, "No pudimos consultar el reclamo. Probá de nuevo en un rato.").replace(/\s*\(Req ID:[^)]*\)\s*$/, ""));
        }
      } finally {
        publicLookupsInFlightRef.current -= 1;
        if (isCurrent()) setLoading(false);
      }
    },
    [loadConversationData, publicAccessSource, syncPublicAccess],
  );

  useEffect(() => {
    setLoading(false);
    setRefreshingConversation(false);
    setSubmittingPublicMessage(false);
    const paramPin = searchParams.get("pin") || "";
    if (ticketId && (paramPin || currentPin)) {
      performSearch(ticketId, paramPin || currentPin);
    } else {
      verifiedPublicAccessRef.current = null;
      setTicket(null);
      setError(null);
      setSupportRequestId(null);
    }
    return () => { publicLookupRevisionRef.current += 1; };
  }, [ticketId, searchParams, performSearch, currentPin]);

  useEffect(() => {
    if (!ticket) {
      setLiveChatStatus(null);
      return;
    }

    let cancelled = false;
    const tenantSlug = ticket.tenant_slug || "municipio";
    getLiveChatScheduleStatus(tenantSlug)
      .then((status) => {
        if (!cancelled) {
          setLiveChatStatus(status);
        }
      })
      .catch((statusError) => {
        console.warn("No se pudo cargar el horario de chat en vivo", statusError);
        if (!cancelled) {
          setLiveChatStatus(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [ticket?.id, ticket?.tenant_slug]);

  useEffect(() => {
    if (!isSupportOpen) return;
    const focusTimer = window.setTimeout(() => {
      messageBoxRef.current?.focus();
    }, 120);
    return () => window.clearTimeout(focusTimer);
  }, [isSupportOpen, supportMode]);

  const publicTicketNumber = resolvePublicTicketNumber(ticket, ticketId);
  const publicHistoryNotice = getPublicHistoryNotice(ticket?.history_scope);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputTicketId.trim() || !inputPin.trim()) return;

    if (inputTicketId === ticketId && inputPin === searchParams.get("pin")) {
      performSearch(inputTicketId, inputPin);
    } else {
      navigate(
        `/ticket/${encodeURIComponent(inputTicketId)}?pin=${encodeURIComponent(inputPin)}`,
      );
    }
  };

  const handleOpenChat = async () => {
    const revision = publicLookupRevisionRef.current;
    if (!ticket || loading || verifiedPublicAccessRef.current?.revision !== revision) return;
    const isCurrent = () => publicLookupRevisionRef.current === revision;
    const tenantSlug = ticket?.tenant_slug || "municipio";
    let status = liveChatStatus;
    try {
      status = status || await getLiveChatScheduleStatus(tenantSlug);
      if (!isCurrent()) return;
      setLiveChatStatus(status);
      trackFrontendEvent("tracking_live_chat_status_checked", {
        ticket_id: ticket.id,
        ticket_number: publicTicketNumber,
        tenant_slug: tenantSlug,
        live_chat_available: Boolean(status?.enabled && status?.available),
      });
      toast.success(
        status?.enabled && status?.available
          ? "Canal del reclamo abierto."
          : "Podés dejar tu mensaje en el reclamo.",
      );
    } catch (statusError) {
      if (!isCurrent()) return;
      console.warn("[ticketLookup] No se pudo confirmar horario de chat en vivo", statusError);
    }

    setSupportMode("live");
    setIsSupportOpen(true);
  };

  const copySupportRequestId = useCallback(async () => {
    const requestId = supportRequestId?.trim();
    if (!requestId) return;

    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      toast.error("No pudimos copiar el request_id en este navegador.");
      return;
    }

    try {
      await navigator.clipboard.writeText(requestId);
      trackFrontendEvent("support_request_id_copied", {
        source: "ticket_lookup_error",
        request_id: requestId,
        ticket_lookup: inputTicketId || ticketId || null,
      });
      toast.success("Código copiado");
    } catch {
      toast.error("No se pudo copiar el request_id.");
    }
  }, [inputTicketId, supportRequestId, ticketId]);

  const liveChatEnabled = Boolean(liveChatStatus?.enabled);
  const liveChatAvailable = Boolean(liveChatStatus?.enabled && liveChatStatus?.available);
  const liveChatScheduleLabel =
    liveChatStatus?.description ||
    (liveChatStatus?.start_time && liveChatStatus?.end_time
      ? `${liveChatStatus.start_time} a ${liveChatStatus.end_time}`
      : "Horario administrativo");

  const handleSendMessage = useCallback(async () => {
    const access = verifiedPublicAccessRef.current;
    if (!ticket || loading || submittingPublicMessage || !access ||
        access.revision !== publicLookupRevisionRef.current || !message.trim()) return;
    const revision = access.revision;
    const isCurrent = () => publicLookupRevisionRef.current === revision;
    const pin = access.pin;
    setSubmittingPublicMessage(true);
    try {
      const response = await sendMessage(
        ticket.id,
        ticket.tipo || "municipio",
        message.trim(),
        undefined,
        undefined,
        {
          public: true,
          pin,
        },
      );
      if (!isCurrent()) return;
      trackFrontendEvent("tracking_public_message_sent", {
        ticket_id: ticket.id,
        ticket_number: publicTicketNumber,
        message_length: message.trim().length,
        support_mode: supportMode,
        live_chat_mode: liveChatAvailable ? "live" : "offline",
      });
      const responseMessage =
        response &&
        typeof response === "object" &&
        typeof response.message === "string" &&
        response.message.trim()
          ? response.message.trim()
          : liveChatAvailable
            ? "Mensaje enviado al canal del reclamo."
            : "Mensaje guardado en este reclamo.";
      toast.success(responseMessage);
      setMessage((draft) => draft === message ? "" : draft);
      await loadConversationData(ticket, pin, true, isCurrent);
      if (!isCurrent()) return;
      setIsSupportOpen(false);
    } catch (sendError) {
      if (!isCurrent()) return;
      toast.error(getErrorMessage(sendError, "No se pudo enviar el mensaje."));
    } finally {
      if (isCurrent()) setSubmittingPublicMessage(false);
    }
  }, [loading, submittingPublicMessage, liveChatAvailable, loadConversationData, message, publicTicketNumber, supportMode, ticket]);

  const copyToClipboard = () => {
    if (ticket && publicTicketNumber) {
      navigator.clipboard.writeText(publicTicketNumber);
      toast.success("Número de reclamo copiado");
    }
  };

  const currentStatusKey = (ticket?.estado || "pendiente")
    .toLowerCase()
    .replace(/\s+/g, "_");
  const statusInfo = STATUS_CONFIG[currentStatusKey] || STATUS_CONFIG.pendiente;
  const currentStep = statusInfo.step;
  const isResolved =
    currentStatusKey === "resuelto" || currentStatusKey === "cerrado";

  const ticketLocation = useMemo(
    () => (ticket ? normalizeTicketLocation(ticket) : null),
    [ticket],
  );
  const ticketAddress = ticketLocation?.direccion || ticket?.direccion || "";
  const ticketLat = pickCoordinate(
    ticketLocation?.latitud,
    ticketLocation?.lat_destino,
    ticket?.latitud,
    ticket?.lat_destino,
    ticket?.lat_actual,
  );
  const ticketLng = pickCoordinate(
    ticketLocation?.longitud,
    ticketLocation?.lon_destino,
    ticket?.longitud,
    ticket?.lon_destino,
    ticket?.lon_actual,
  );
  const municipalityLat = pickCoordinate(
    ticket?.municipio_latitud,
    ticket?.origen_latitud,
    ticket?.lat_origen,
  );
  const municipalityLng = pickCoordinate(
    ticket?.municipio_longitud,
    ticket?.origen_longitud,
    ticket?.lon_origen,
  );
  const hasCoordinates = ticketLat !== null && ticketLng !== null;
  const hasStoreCoordinates =
    municipalityLat !== null && municipalityLng !== null;
  const hasAnyCoordinates = hasCoordinates || hasStoreCoordinates;
  const hasLocationData = hasAnyCoordinates || Boolean(ticketAddress);
  const mapLink = ticketLocation?.map_search_url || (hasCoordinates
    ? `https://www.google.com/maps/search/?api=1&query=${ticketLat},${ticketLng}`
    : ticketAddress
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ticketAddress)}`
      : null);
  const mapEmbedUrl = hasCoordinates
    ? `https://www.google.com/maps?q=${ticketLat},${ticketLng}&z=15&output=embed`
    : ticketAddress
      ? `https://www.google.com/maps?q=${encodeURIComponent(ticketAddress)}&output=embed`
    : null;

  const mapStoreLocation = hasStoreCoordinates
    ? {
        lat: municipalityLat!,
        lng: municipalityLng!,
        name: ticket?.municipio_nombre || "Municipio",
      }
    : undefined;
  const mapCustomerLocation = hasCoordinates
    ? {
        lat: ticketLat,
        lng: ticketLng,
        name: ticketAddress || "Ubicación reportada",
      }
    : undefined;

  if (parte === "datos") datosAbiertosRef.current = true;
  const datosAbiertos = datosAbiertosRef.current;
  const mensajesVisibles = todosLosMensajes ? publicMessages : publicMessages.slice(-MENSAJES_A_LA_VISTA);
  const supportModeTitle = supportMode === "live"
    ? liveChatAvailable
      ? "Chat del reclamo"
      : "Buzón del reclamo"
    : "Comentario del reclamo";
  const supportModeDescription = supportMode === "live"
    ? liveChatAvailable
      ? "La mesa está en horario y lee tu mensaje ahora."
      : `Atendemos ${liveChatScheduleLabel}. El mensaje queda guardado en tu reclamo y lo leen al volver.`
    : "El equipo lo lee junto con tu reclamo.";
  const supportStatusTitle = liveChatAvailable
    ? "Atención en vivo disponible"
    : liveChatEnabled
      ? "Atención fuera de horario"
      : "Seguimiento público";
  const supportStatusBadge = liveChatAvailable
    ? "En horario"
    : liveChatEnabled
      ? "Fuera de horario"
      : "Sin horario";
  const supportStatusDescription = liveChatAvailable
    ? "El equipo te puede responder ahora. Todo queda guardado en tu reclamo."
    : liveChatEnabled
      ? `Atendemos ${liveChatScheduleLabel}. Si escribís ahora, queda guardado en tu reclamo.`
      : "No hay un horario de chat publicado. Tu mensaje se guarda en el reclamo y te responden ahí.";
  const supportRoutingSummary = [
    { label: "Dónde te responden", value: "Este reclamo" },
    { label: "Cómo queda", value: liveChatAvailable ? "Chat en vivo" : "Mensaje guardado" },
    { label: "Horario", value: liveChatEnabled ? liveChatScheduleLabel : "Sin horario publicado" },
  ];
  const supportPlaceholder = supportMode === "live"
    ? liveChatAvailable
      ? "Escribí tu mensaje para la mesa de atención de este reclamo..."
      : "Dejá tu mensaje para este reclamo..."
    : "Escribí una observación pública sobre este reclamo...";
  const supportSubmitLabel = supportMode === "live"
    ? liveChatAvailable
      ? "Enviar al chat"
      : "Guardar mensaje"
    : "Guardar comentario";
  const activityStream =
    unifiedConversationStream.length > 0
      ? unifiedConversationStream
      : timelineHistory.map((event, index) => ({
          id: `${event.date}-${event.status}-${index}`,
          timestamp: event.date,
          actor_type: "system" as const,
          preview_text: event.notes || event.status,
          status: event.status,
          stream_type: "timeline_event",
          badge: event.status,
        }));
  const ticketCreatedAt = ticket
    ? (
        (ticket as Ticket & { fecha_creacion?: string | null }).fecha_creacion ||
        ticket.fecha ||
        (ticket as Ticket & { created_at?: string | null }).created_at ||
        (ticket as Ticket & { timestamp?: string | null }).timestamp ||
        ticket.history?.[0]?.date ||
        timelineHistory[0]?.date ||
        publicMessages[0]?.timestamp
      )
    : null;
  const activeViewers = realtimeState?.active_viewers || [];
  const readStates = realtimeState?.read_states || [];
  const latestReadState = readStates[0] || null;
  const collaborationState = ticket?.collaboration_state || null;
  const unreadViewersCount = Number(collaborationState?.unread_viewer_count || 0);
  const activeViewersCount = Number(collaborationState?.active_viewers_count || 0);
  const unreadMessagesCount = Number(collaborationState?.unread_count || 0);
  const hasTeamAttentionSignal =
    activeViewers.length > 0 ||
    activeViewersCount > 0 ||
    Boolean(latestReadState?.read_at) ||
    unreadMessagesCount > 0 ||
    unreadViewersCount > 0;
  const attentionStatusTitle =
    activeViewers.length > 0 || activeViewersCount > 0
      ? "El equipo está revisando este reclamo"
      : latestReadState?.read_at
        ? "El equipo ya vio la conversación"
        : unreadMessagesCount > 0 || unreadViewersCount > 0
          ? "Hay mensajes pendientes de revisión"
          : "Mensajes asociados al reclamo";
  const attentionStatusDetail =
    activeViewers.length > 0 || activeViewersCount > 0
      ? "Hay personal trabajando en tu reclamo en este momento."
      : latestReadState?.read_at
        ? `Última lectura registrada: ${formatMessageDate(latestReadState.read_at)}.`
        : unreadMessagesCount > 0 || unreadViewersCount > 0
          ? "El equipo recibió tus novedades y te responde por acá."
          : "Cada comentario que envíes queda unido al ticket para que lo responda el área correspondiente.";
  const operationalBadges = normalizeOperationalBadges(
    ticket?.operational_badges,
  );
  const operationalMetrics = normalizeOperationalMetrics(
    ticket?.operational_metrics,
  );
  const slaPublicLabel = ticket?.sla_status && !esDesconocido(ticket.sla_status)
    ? formatOperationalLabel(ticket.sla_status)
    : "";
  const visibleOperationalBadges = Array.from(
    new Set(
      operationalBadges
        .filter((badge) => {
          const key = normalizeOperationalKey(badge);
          return key && !INTERNAL_OPERATIONAL_BADGE_KEYS.has(key) && !esDesconocido(key);
        })
        .map((badge) => formatOperationalLabel(badge)),
    ),
  ).filter((badge) => badge && badge !== slaPublicLabel);
  const priorityLabel =
    ticket?.priority !== null &&
    ticket?.priority !== undefined &&
    ticket?.priority !== ""
      ? String(ticket.priority)
      : null;

  useEffect(() => {
    if (!ticket || isResolved || !currentPin) return;
    const id = publicTicketNumber || inputTicketId || ticketId || "";
    if (!id) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const clearTimer = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };
    const schedule = () => {
      clearTimer();
      if (!cancelled && !document.hidden) timer = setTimeout(() => void refresh(), 10000);
    };
    const refresh = async () => {
      clearTimer();
      if (cancelled || document.hidden) return;
      if (publicRefreshInFlightRef.current || publicLookupsInFlightRef.current > 0) {
        schedule();
        return;
      }
      const revision = publicLookupRevisionRef.current;
      const isCurrent = () => !cancelled && publicLookupRevisionRef.current === revision;
      const access = readStoredPublicAccess();
      const matchesTicket = String(access?.ticketId) === String(ticket.id)
        && access?.tipo === (ticket.tipo || "municipio")
        && String(access?.ticketNumber) === resolvePublicTicketNumber(ticket)
        && (!access?.tenantSlug || !ticket.tenant_slug || access.tenantSlug === ticket.tenant_slug);
      const pin = matchesTicket && typeof access?.pin === "string"
        ? access.pin.trim() || currentPin
        : currentPin;
      publicRefreshInFlightRef.current = true;
      try {
        const data = await getTicketByNumber(id, pin);
        if (!isCurrent()) return;
        if (!document.hidden) await loadConversationData(data, pin, true, isCurrent);
        if (!isCurrent()) return;
        setTicket((prev) => {
          if (!prev) return data;
          if (
            prev.estado !== data.estado ||
            prev.history?.length !== data.history?.length ||
            getPublicHistoryNotice(prev.history_scope) !== getPublicHistoryNotice(data.history_scope)
          ) {
            return {
              ...prev,
              ...data,
              history: data.history || prev.history || [],
              history_scope: data.history_scope,
            };
          }
          return prev;
        });
        syncPublicAccess(data, pin);
      } catch (pollError) {
        if (!isCurrent()) return;
        const apiErr = pollError as ApiError;
        trackFrontendEvent("tracking_public_refresh_failed", {
          ticket_lookup: id,
          status: apiErr?.status || "unknown",
        });
        if (apiErr?.status === 403) {
          trackFrontendEvent("tracking_403_detected", {
            ticket_lookup: id,
            access_source: publicAccessSource,
          });
        }
        console.warn(pollError);
      } finally {
        publicRefreshInFlightRef.current = false;
        schedule();
      }
    };
    const visibilityChanged = () => {
      clearTimer();
      if (!document.hidden) void refresh();
    };
    schedule();
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      cancelled = true;
      clearTimer();
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [
    ticket?.id,
    ticket?.tipo,
    ticket?.tenant_slug,
    isResolved,
    publicTicketNumber,
    inputTicketId,
    ticketId,
    currentPin,
    loadConversationData,
    publicAccessSource,
    syncPublicAccess,
  ]);

  useEffect(() => {
    if (!PUBLIC_TICKET_SIGNALING_ENABLED) return;
    if (!ticket || !currentPin) return;

    let cancelled = false;
    const ticketType = ticket.tipo || "municipio";
    const CIRCUIT_BREAKER_LIMIT = 4;
    const CIRCUIT_BREAKER_COOLDOWN_MS = 60_000;

    const syncPresence = async (status: "active" | "inactive") => {
      if (Date.now() < presenceCircuitUntilRef.current) {
        return;
      }
      if (document.visibilityState === "hidden" && status === "active") {
        return;
      }
      try {
        const state = await updateTicketPresence(ticket.id, ticketType, status, {
          public: true,
          pin: currentPin,
        });
        presenceFailureCountRef.current = 0;
        if (!cancelled && state) {
          setRealtimeState(state);
        }
      } catch (error) {
        presenceFailureCountRef.current += 1;
        if (presenceFailureCountRef.current >= CIRCUIT_BREAKER_LIMIT) {
          presenceCircuitUntilRef.current = Date.now() + CIRCUIT_BREAKER_COOLDOWN_MS;
        }
        if (import.meta.env.DEV) {
          console.warn("No se pudo actualizar el presence público", error);
        }
      }
    };

    void syncPresence("active");

    const syncVisibilityPresence = () => {
      const nextStatus =
        document.visibilityState === "visible" ? "active" : "inactive";
      void syncPresence(nextStatus);
    };

    document.addEventListener("visibilitychange", syncVisibilityPresence);
    window.addEventListener("beforeunload", syncVisibilityPresence);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", syncVisibilityPresence);
      window.removeEventListener("beforeunload", syncVisibilityPresence);
      void syncPresence("inactive");
    };
  }, [ticket, currentPin]);

  useEffect(() => {
    if (!PUBLIC_TICKET_SIGNALING_ENABLED) return;
    if (!ticket || !currentPin || publicMessages.length === 0) return;

    const lastMessage = publicMessages[publicMessages.length - 1];
    if (lastMessage?.id === undefined || lastMessage?.id === null) return;

    updateTicketReadState(
      ticket.id,
      ticket.tipo || "municipio",
      lastMessage.id,
      {
        public: true,
        pin: currentPin,
      },
    )
      .then((state) => {
        if (state) {
          setRealtimeState(state);
        }
      })
      .catch((error) => {
        console.warn("No se pudo actualizar el read-state público", error);
      });
  }, [ticket, currentPin, publicMessages]);

  return (
    <div className="relative min-h-screen bg-background bg-[radial-gradient(circle_at_top,hsl(var(--primary)/0.10),transparent_35%)] pb-10 font-sans selection:bg-primary/10">
      {isResolved && <Confetti />}

      <div className="sticky top-0 z-40 border-b border-border bg-card shadow-sm backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/20">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {ticket?.municipio_nombre || "Atención ciudadana"}
              </p>
              <p className="truncate text-xs text-foreground/75">
                Seguimiento seguro de reclamos
              </p>
            </div>
          </div>
          {ticket && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setParte("ayuda")}
              className="hidden min-h-11 gap-2 rounded-xl sm:inline-flex text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-800 dark:hover:text-blue-200"
            >
              <MessageCircle className="h-4 w-4" />
              Mesa de ayuda
            </Button>
          )}
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="mx-auto max-w-5xl space-y-6 px-4 py-4 sm:py-6"
      >
        {!ticket && (
          <div className="mx-auto max-w-lg space-y-4 py-2 sm:py-8">
            <div className="text-center">
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
                ¿En qué está tu reclamo?
              </h1>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-foreground/80 sm:text-base">
                Poné el número y el PIN que te dimos al hacerlo.
              </p>
            </div>

            <Card className="overflow-hidden border-0 bg-card shadow-2xl shadow-black/5 dark:shadow-black/30 ring-1 ring-border backdrop-blur">
              <div className="h-1.5 bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500" />
              <CardContent className="space-y-6 pt-6">
                <form onSubmit={handleSearchSubmit} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(180px,0.7fr)]">
                    <div className="space-y-2 text-left">
                      <label htmlFor={`${lookupFormId}-ticket`} className="text-sm font-medium text-foreground">
                        Número de Reclamo
                      </label>
                      <div className="relative">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-foreground/75" />
                        <Input
                          id={`${lookupFormId}-ticket`}
                          placeholder="Ej.: M-12345"
                          autoComplete="off"
                          className="h-11 rounded-xl border-foreground/50 bg-input pl-9 shadow-sm transition placeholder:text-foreground/70 focus-visible:ring-2 focus-visible:ring-ring"
                          value={inputTicketId}
                          onChange={(e) => setInputTicketId(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-2 text-left">
                      <label htmlFor={`${lookupFormId}-pin`} className="text-sm font-medium text-foreground">
                        PIN de Seguridad
                      </label>
                      <Input
                        id={`${lookupFormId}-pin`}
                        placeholder="6 números"
                        type="password"
                        inputMode="numeric"
                        autoComplete="off"
                        className="h-11 rounded-xl border-foreground/50 bg-input text-center tracking-[0.35em] shadow-sm transition placeholder:text-foreground/70 focus-visible:ring-2 focus-visible:ring-ring"
                        value={inputPin}
                        onChange={(e) => setInputPin(e.target.value)}
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    className="h-11 w-full gap-2 rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-500/25 transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-700"
                    disabled={loading || !inputTicketId || !inputPin}
                  >
                    <Search className="h-4 w-4" />
                    {loading ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : null}
                    {loading ? "Buscando..." : "Consultar Estado"}
                  </Button>
                </form>

                <p className="flex items-start gap-2 text-sm leading-6 text-foreground/80">
                  <ShieldCheck className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  Vas a ver el estado, los mensajes y el lugar. El PIN hace que solo vos puedas verlo.
                </p>
                {publicAccessSource === "restored" && currentPin ? (
                  <div className="rounded-2xl border border-blue-100 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-4 py-3 text-sm text-blue-700 dark:text-blue-300">
                    Recuperamos tu acceso seguro para este ticket desde tu
                    sesión actual.
                  </div>
                ) : null}
              </CardContent>
            </Card>

            {error && (
              <div role="alert" className="rounded-2xl border border-red-100 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-300 shadow-sm">
                <div className="flex items-center justify-center gap-2">
                  <XCircle className="h-4 w-4" />
                  {error}
                </div>
                {supportRequestId ? (
                  <div className="mt-2 flex items-center justify-center gap-2 text-xs font-normal text-red-700 dark:text-red-300">
                    <span className="break-all">Código de ayuda: {supportRequestId}</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11 shrink-0 rounded-lg border-red-200 dark:border-red-800 bg-red-100 dark:bg-red-950/50 px-3 text-xs sm:min-h-9 text-red-700 dark:text-red-300 hover:bg-red-200"
                      onClick={() => {
                        void copySupportRequestId();
                      }}
                    >
                      Copiar código
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        )}

        {ticket && (
          <div className="mx-auto max-w-3xl space-y-4">
            <EstadoReclamo
              numero={publicTicketNumber}
              asunto={ticket.asunto || ticket.categoria}
              estado={statusInfo.label}
              descripcion={statusInfo.description}
              color={statusInfo.color}
              icono={statusInfo.icon}
              paso={currentStep}
              pasos={TICKET_STEPS}
              actualizado={formatLastSync(lastSyncedAt)}
              actualizando={refreshingConversation}
              mapa={mapLink}
              onEscribir={() => {
                setSupportMode("comment");
                setIsSupportOpen(true);
              }}
              onCopiar={copyToClipboard}
              onActualizar={() => {
                if (ticketId && currentPin) {
                  performSearch(ticketId, currentPin);
                }
              }}
              onMapa={() =>
                trackFrontendEvent("tracking_public_maps_opened", {
                  ticket_id: ticket.id,
                  ticket_number: publicTicketNumber,
                  has_coordinates: hasCoordinates,
                })
              }
            />

            <SolapasPanel
              nombre="Información del reclamo"
              panelId={panelId}
              activa={parte}
              onCambiar={(id) => setParte(id as ParteReclamo)}
              className="sticky top-[4.5rem] z-30"
              solapas={[
                { id: "conversacion", label: "Mensajes", icon: MessagesSquare, aviso: publicMessages.length ? String(publicMessages.length) : null },
                { id: "datos", label: "Datos y lugar", icon: FileText },
                { id: "actividad", label: "Actividad", icon: Clock, aviso: activityStream.length ? String(activityStream.length) : null },
                { id: "ayuda", label: "Ayuda", icon: HelpCircle },
              ]}
            />

            <div id={panelId} role="tabpanel" aria-labelledby={idSolapa(panelId, parte)} className="rounded-3xl border border-border bg-card p-4 shadow-sm sm:p-6">
              <div hidden={parte !== "conversacion"}>
                <div className="space-y-3">
                    {publicHistoryNotice ? (
                      <p role="note" className="rounded-2xl border border-border bg-muted px-4 py-3 text-sm text-foreground">
                        {publicHistoryNotice}
                      </p>
                    ) : null}
                    {hasTeamAttentionSignal ? (
                      <div className="rounded-3xl border border-blue-100 dark:border-blue-800 bg-gradient-to-br from-blue-50 via-card to-cyan-50 dark:from-blue-950/40 dark:to-cyan-950/30 px-5 py-4 shadow-sm">
                        <div className="flex items-start gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-200">
                            <CheckCheck className="h-5 w-5" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              {attentionStatusTitle}
                            </p>
                            <p className="mt-1 text-sm leading-6 text-foreground">
                              {attentionStatusDetail}
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : null}
                    {publicMessages.length === 0 ? (
                      <EmptyConversationState />
                    ) : null}
                    {publicMessages.length > mensajesVisibles.length ? (
                      <Button type="button" variant="outline" className="min-h-11 w-full rounded-xl" onClick={() => setTodosLosMensajes(true)}>
                        Ver {publicMessages.length - mensajesVisibles.length} mensajes anteriores
                      </Button>
                    ) : null}
                    {mensajesVisibles.map((publicMessage) => {
                        const isAgent = publicMessage.author === "agent";
                        return (
                          <div
                            key={publicMessage.id}
                            className={`flex ${isAgent ? "justify-start" : "justify-end"}`}
                          >
                            <div
                              className={`max-w-[90%] rounded-[24px] px-4 py-3 shadow-sm sm:max-w-[80%] ${isAgent ? "border border-border bg-card text-foreground" : "bg-gradient-to-br from-blue-600 to-indigo-600 text-white"}`}
                            >
                              <div className="mb-1 flex items-center gap-2">
                                <div
                                  className={`h-2.5 w-2.5 rounded-full ${isAgent ? "bg-emerald-500" : "bg-blue-100"}`}
                                />
                                <span
                                  className={`text-xs font-semibold ${isAgent ? "text-foreground/75" : "text-white"}`}
                                >
                                  {isAgent ? "Atención" : "Tu mensaje"}
                                </span>
                              </div>
                              <p className="whitespace-pre-wrap break-words text-sm leading-6">
                                {publicMessage.content}
                              </p>
                              <p
                                className={`mt-1.5 text-xs ${isAgent ? "text-foreground/75" : "text-white"}`}
                              >
                                {formatMessageDate(publicMessage.timestamp)}
                              </p>
                            </div>
                          </div>
                        );
                    })}
                </div>
              </div>

              <div hidden={parte !== "datos"}>
                <div className="space-y-5">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                    <Dato nombre="Categoría" valor={ticket.categoria || "General"} />
                    <Dato nombre="Creado" valor={formatShortDate(ticketCreatedAt)} />
                    {ticketAddress ? <Dato nombre="Dirección" valor={ticketAddress} /> : null}
                    {slaPublicLabel ? <Dato nombre="Plazo" valor={`Plazo de respuesta: ${slaPublicLabel}`} /> : null}
                    {priorityLabel ? <Dato nombre="Nivel de atención" valor={formatOperationalLabel(priorityLabel)} /> : null}
                    {operationalMetrics.map((metric) => (
                      <Dato key={`${metric.key}-${metric.value}`} nombre={metric.label} valor={metric.value} />
                    ))}
                  </dl>
                  {visibleOperationalBadges.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {visibleOperationalBadges.map((badge) => (
                        <Badge key={badge} variant="outline" className="border-border bg-muted text-foreground">
                          {badge}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                  {ticket.description ? (
                    <div>
                      <h2 className="mb-1 text-sm font-semibold text-foreground">Lo que contaste</h2>
                      <p className="text-sm leading-6 text-foreground">{ticket.description}</p>
                    </div>
                  ) : null}
                    {primaryImageUrl && (
                      <div>
                        <h3 className="mb-3 flex items-center gap-2 text-sm font-medium text-foreground/75">
                          <Camera className="h-4 w-4" />
                          Foto que enviaste
                        </h3>
                        <a
                          href={primaryImageUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="group relative block aspect-video w-full max-w-md overflow-hidden rounded-2xl border border-border bg-muted"
                        >
                          <img
                            src={primaryImageUrl}
                            alt="Foto del reclamo, abrir en grande"
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/20">
                            <span className="rounded-full bg-black/60 px-3 py-1 text-sm font-medium text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                              Ver imagen completa
                            </span>
                          </div>
                        </a>
                      </div>
                    )}
                  <div>
                    <h2 className="mb-2 text-sm font-semibold text-foreground">Dónde es</h2>
                    <div className="relative h-56 w-full overflow-hidden rounded-2xl border border-border bg-muted">
                      {/* The map is only loaded when someone opens this part. */}
                      {!datosAbiertos ? null : hasAnyCoordinates ? (
                      <React.Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-foreground/75">Cargando mapa...</div>}>
                        <TrackingMap
                          status={currentStatusKey}
                          storeLocation={mapStoreLocation}
                          customerLocation={mapCustomerLocation}
                        />
                      </React.Suspense>
                    ) : mapEmbedUrl ? (
                      <iframe
                        title="Mapa de dirección reportada"
                        src={mapEmbedUrl}
                        className="h-full w-full border-0"
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-muted px-6 text-center text-foreground/75">
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-card shadow-sm ring-1 ring-border">
                          <MapPin className="h-6 w-6 opacity-60" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            {hasLocationData
                              ? "Ubicación pendiente de geocodificación"
                              : "Sin ubicación reportada"}
                          </p>
                          <p className="mt-1 text-xs text-foreground/75">
                            La dirección y las coordenadas se mostrarán acá
                            cuando estén disponibles.
                          </p>
                        </div>
                      </div>
                    )}
                    </div>
                  </div>
                </div>
              </div>

              <div hidden={parte !== "actividad"}>
                <div className="relative space-y-4 pl-2">
                  <div className="absolute bottom-2 left-[11px] top-2 w-[2px] bg-muted" />
                      {activityStream.map((event, i) => {
                        const appearance = getUnifiedStreamAppearance(event);
                        return (
                        <div
                          key={`${event.id}-${i}`}
                          className="relative flex gap-4"
                        >
                          <div className="relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-border bg-card">
                            <div className={`h-2 w-2 rounded-full ${appearance.dotClassName}`} />
                          </div>
                          <div className="flex-1 rounded-2xl border border-border bg-muted px-4 py-3 shadow-sm">
                            <p className="text-sm font-medium text-foreground">
                              {event.preview_text || event.status || "Actividad registrada"}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <Badge
                                variant="outline"
                                className={appearance.badgeClassName}
                              >
                                {event.badge ? formatOperationalLabel(String(event.badge)) : appearance.label}
                              </Badge>
                              {event.is_unread ? (
                                <Badge variant="outline" className="border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">
                                  Pendiente de revisión
                                </Badge>
                              ) : null}
                            </div>
                            <p className="mt-2 text-xs text-foreground/75">
                              {formatEventDate(event.timestamp)}
                            </p>
                          </div>
                        </div>
                        );
                      })}
                      {activityStream.length === 0 && (
                        <p className="rounded-2xl border border-dashed border-border bg-muted px-6 py-8 text-center text-sm text-foreground/80">
                          Todavía no hay movimientos. Cuando el reclamo cambie de estado, lo vas a ver acá.
                        </p>
                      )}
                </div>
              </div>

              <div hidden={parte !== "ayuda"}>
                <div className="space-y-4">
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">{liveChatAvailable ? "Hay alguien para responderte ahora" : "Dejanos tu mensaje"}</h2>
                    <p className="mt-1 text-sm leading-6 text-foreground">
                      {liveChatAvailable
                        ? "Abrí el chat sin salir de este seguimiento."
                        : liveChatEnabled
                          ? `Atendemos ${liveChatScheduleLabel}. Si escribís ahora, el mensaje queda guardado en tu reclamo y lo leen al volver.`
                          : "Tu mensaje queda guardado en el reclamo y el equipo lo responde desde su panel."}
                    </p>
                  </div>
                  <Button className="min-h-12 w-full rounded-xl text-base sm:w-auto sm:px-6" onClick={handleOpenChat}>
                    <MessageCircle className="mr-2 h-5 w-5" aria-hidden="true" />
                    {liveChatAvailable ? "Abrir chat del reclamo" : "Dejar mensaje en el reclamo"}
                  </Button>
                  <dl data-testid="ticket-support-routing" className="grid grid-cols-1 gap-3 rounded-2xl bg-muted p-4 sm:grid-cols-3">
                    {supportRoutingSummary.map((item) => (
                      <Dato key={item.label} nombre={item.label} valor={item.value} />
                    ))}
                  </dl>
                  <p className="text-sm text-foreground/80">Guardá el número {publicTicketNumber} y tu PIN: con esos dos datos volvés a entrar cuando quieras.</p>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 rounded-xl"
                    onClick={() => {
                      setTicket(null);
                      setTimelineHistory([]);
                      setPublicMessages([]);
                      setInputTicketId("");
                      setInputPin("");
                      setLastSyncedAt(null);
                      navigate("/ticket");
                    }}
                  >
                    <Search className="mr-2 h-4 w-4" aria-hidden="true" />
                    Consultar otro reclamo
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </motion.div>

      <Dialog open={isSupportOpen} onOpenChange={setIsSupportOpen}>
        <DialogContent className="overflow-hidden border-0 bg-card p-0 shadow-2xl sm:max-w-lg">
          <div className="border-b border-border bg-gradient-to-r from-muted via-card to-blue-50 px-6 py-5 dark:from-card dark:via-card dark:to-blue-950/30">
            <DialogHeader>
              <DialogTitle className="text-left text-xl text-foreground">
                {supportModeTitle}
              </DialogTitle>
              <DialogDescription className="text-left text-foreground/75">
                Gestión <b>#{publicTicketNumber}</b>. {supportModeDescription}
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="grid gap-5 px-6 py-6">
            <div className="rounded-2xl border border-border bg-muted p-4">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-foreground">
                      {supportStatusTitle}
                    </p>
                    <Badge
                      variant="outline"
                      className={
                        liveChatAvailable
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
                      }
                    >
                      {supportStatusBadge}
                    </Badge>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-foreground">
                    {supportStatusDescription}
                  </p>
                </div>
              </div>
            </div>

            <Separator />

            <div className="space-y-3">
              <label htmlFor={`${lookupFormId}-message`} className="text-sm font-medium text-foreground">
                Mensaje para este reclamo
              </label>
              <Textarea
                id={`${lookupFormId}-message`}
                ref={messageBoxRef}
                placeholder={supportPlaceholder}
                className="min-h-[120px] resize-none rounded-2xl border-foreground/50 bg-input px-4 py-3 placeholder:text-foreground/70"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-foreground/75">
                  {supportModeDescription}
                </p>
                <Button
                  className="rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:bg-blue-300 disabled:text-blue-50 dark:disabled:bg-blue-900/60 dark:disabled:text-blue-200"
                  onClick={handleSendMessage}
                  disabled={!message.trim() || submittingPublicMessage || loading ||
                    verifiedPublicAccessRef.current?.revision !== publicLookupRevisionRef.current}
                >
                  {submittingPublicMessage ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  {supportSubmitLabel}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <footer className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-x-5 gap-y-1 px-4 pb-20 text-xs text-foreground/75">
        <span>Seguimiento de reclamos con Chatboc</span>
        <a href="/accesibilidad" className="inline-flex min-h-11 items-center underline underline-offset-4 sm:min-h-9">Accesibilidad</a>
        <a href="/privacidad" className="inline-flex min-h-11 items-center underline underline-offset-4 sm:min-h-9">Privacidad</a>
      </footer>
    </div>
  );
}
