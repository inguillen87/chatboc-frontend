import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Bell, Building2, ChevronDown, Clock3, Columns3, Globe2, Loader2, RefreshCw, Search, Wand2, type LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { getEmployeeRoutingV2 } from "@/api/v2/saas";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { idSolapa, SolapasPanel } from "@/components/ui/solapas-panel";
import { ZonaDesplazable } from "@/components/ui/zona-desplazable";
import { useAncho } from "@/hooks/useAncho";
import { cn } from "@/lib/utils";
import { enterpriseService } from "@/services/enterpriseService";
import { ApiError, getErrorMessage } from "@/utils/api";
import { contiene, plano } from "@/utils/buscar";
import { trackFrontendEvent } from "@/utils/frontendTelemetry";
import { hace, instante } from "@/utils/tiempoRelativo";
import EmbudoEtapas from "./crm/EmbudoEtapas";
import { efectoEtapa, ETAPAS, nombreEtapa, tonoEtapa } from "./crm/etapas";
import FichaOportunidad, { type DatosFicha } from "./crm/FichaOportunidad";
import ListaOportunidades, { type FilaOportunidad } from "./crm/ListaOportunidades";
import LeadAutoAssignmentButton, { type LeadAssignmentRoutingSnapshot } from "./LeadAutoAssignmentButton";

type LeadStage =
  | "nuevo"
  | "contactado"
  | "calificado"
  | "demo_agendada"
  | "propuesta_enviada"
  | "ganado"
  | "perdido"
  | string;
interface LeadItem {
  collaboration_state?: {
    latest_comment_id?: string | number | null;
    latest_read_at?: string | null;
    unread_count?: number;
    has_unread?: boolean;
    unread_viewer_count?: number;
    active_viewers_count?: number;
  } | null;
  id?: string | number;
  tenant_slug?: string;
  tenant_nombre?: string | null;
  nombre?: string;
  name?: string;
  email?: string;
  telefono?: string;
  phone?: string;
  nro_ticket?: string | number;
  ticket_id?: string | number;
  ticket_type?: "municipio" | "pyme" | string;
  source_model?: string;
  detail_endpoint?: string;
  order_endpoint?: string;
  source_metadata?: Record<string, unknown> | null;
  order_id?: string | number;
  market_order_id?: string | number;
  stage?: LeadStage;
  relevance_score?: number;
  created_at?: string;
  confidence_score?: number;
}
interface PipelineResponse {
  total?: number;
  by_stage?: Record<string, number>;
  by_tenant?: Record<string, number>;
  conversion_rate?: number;
  avg_first_response_seconds?: number;
  /** There are more cases in the period than the ones that came. */
  truncated?: boolean;
  items?: LeadItem[];
}
interface TenantBoardSnapshot { slug: string; version: number; rows: LeadItem[] }
const normalizeBoardTenantSlug = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const slug = value.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{0,79}$/.test(slug) ? slug : null;
};
const normalizeLeadField = (item: LeadItem, ...keys: Array<keyof LeadItem>) => {
  for (const key of keys) {
    const v = item[key];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number") return String(v);
  }
  return "";
};
const readLeadMetadataField = (item: LeadItem, keys: string[]) => {
  const metadata =
    item.source_metadata &&
    typeof item.source_metadata === "object" &&
    !Array.isArray(item.source_metadata)
      ? item.source_metadata
      : {};
  for (const key of keys) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return "";
};
const extractIdFromEndpoint = (endpoint?: string) => {
  if (!endpoint) return "";
  const path = endpoint.split("?")[0].split("#")[0];
  const lastSegment = path.split("/").filter(Boolean).pop();
  if (!lastSegment || ["orders", "pedidos", "pedido"].includes(lastSegment.toLowerCase())) {
    return "";
  }
  return decodeURIComponent(lastSegment);
};
const getLeadOrderId = (item: LeadItem) =>
  normalizeLeadField(item, "order_id", "market_order_id") ||
  readLeadMetadataField(item, [
    "order_id",
    "orderId",
    "market_order_id",
    "marketOrderId",
    "pedido_id",
    "pedidoId",
  ]) ||
  extractIdFromEndpoint(item.order_endpoint);
const getLeadSourceLabel = (item: LeadItem) =>
  normalizeLeadField(item, "source_model") ||
  readLeadMetadataField(item, [
    "source_model",
    "sourceModel",
    "source",
    "origin",
    "channel",
  ]);
const toTimestamp = (value?: string) => {
  const t = instante(value);
  return Number.isFinite(t) ? t : 0;
};
/**
 * The identity of a case for the service. Never the visible number: it repeats between organizations and,
 * sent as an id, it points to somebody else's case.
 */
const getLeadTicketId = (item: LeadItem): number | null => {
  const directo = normalizeLeadField(item, "ticket_id");
  const valor = directo || /^(?:municipio|pyme|tenant):(\d+)$/.exec(normalizeLeadField(item, "id"))?.[1] || "";
  const numero = /^\d+$/.test(valor) ? Number(valor) : 0;
  return Number.isSafeInteger(numero) && numero > 0 ? numero : null;
};
const SIN_IDENTIDAD = "No se pudo identificar el caso. Actualizá la lista y volvé a intentar.";

const metricCount = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString('es-AR') : 'No disponible';
const metricPercent = (value: unknown, ratio = false) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= (ratio ? 1 : 100) ? `${(value * (ratio ? 100 : 1)).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : 'No disponible';
const metricScore = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? `${value.toFixed(0)} / 100` : 'No disponible';

type Parte = 'inicio' | 'oportunidades' | 'organizacion' | 'plataforma';
/** What the screen that holds the tool wants to show first, as one more part of it. */
interface Props { inicio?: { label: string; icon: LucideIcon; nodo: React.ReactNode } }
const PERIODOS = [7, 30, 90, 365];

const SuperadminLeadsPipeline: React.FC<Props> = ({ inicio }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tenantSlug, setTenantSlug] = useState(
    () => searchParams.get("tenant_slug") || "",
  );
  const [sinceDays, setSinceDays] = useState(() =>
    Number(searchParams.get("since_days") || 30),
  );
  const [sortBy, setSortBy] = useState<"recent" | "relevance">(() =>
    searchParams.get("sort") === "relevance" ? "relevance" : "recent",
  );
  const [slaOnly, setSlaOnly] = useState(
    () => searchParams.get("sla_only") === "1",
  );
  const [leadSearch, setLeadSearch] = useState(
    () => searchParams.get("q") || "",
  );
  const [loading, setLoading] = useState(false);
  const [activeStage, setActiveStage] = useState<LeadStage | null>(null);
  const [data, setData] = useState<PipelineResponse>({});
  const [interactions, setInteractions] = useState<Array<any>>([]);
  const [catalogQuality, setCatalogQuality] = useState<Array<any>>([]);
  const [strategicOverview, setStrategicOverview] = useState<any>(null);
  const [selectedLeadKeys, setSelectedLeadKeys] = useState<string[]>([]);
  const [bulkStage, setBulkStage] = useState<LeadStage>("contactado");
  const [selectedTimelineLead, setSelectedTimelineLead] =
    useState<LeadItem | null>(null);
  const [timelineEvents, setTimelineEvents] = useState<Array<any>>([]);
  const [timelineNote, setTimelineNote] = useState("");
  const timelineVersion = useRef(0);
  const timelineBoard = useRef<TenantBoardSnapshot | null>(null);
  const [retomar, setRetomar] = useState<{ items: any[]; anotado: boolean } | null>(null);
  const [confirmar, setConfirmar] = useState<"mover" | "retomar" | null>(null);
  const [moviendo, setMoviendo] = useState(false);
  const [parte, setParte] = useState<Parte>(() =>
    // A link that already carries a search opens on its results, not on the agenda.
    inicio && !["tenant_slug", "q", "sla_only"].some((clave) => searchParams.get(clave)) ? "inicio" : "oportunidades");
  const ancho = useAncho();
  const [tenantBoardSlug, setTenantBoardSlug] = useState("");
  const [tenantLeads, setTenantLeads] = useState<any[]>([]);
  const [tenantAssignmentRouting, setTenantAssignmentRouting] = useState<LeadAssignmentRoutingSnapshot | null>(null);
  const tenantLeadsVersion = useRef(0);
  const pipelineVersion = useRef(0);
  const boardAlive = useRef(true);
  const boardSnapshot = useRef<TenantBoardSnapshot | null>(null);
  const [loadedBoard, setLoadedBoard] = useState<TenantBoardSnapshot | null>(null);
  const [tenantBoardLoading, setTenantBoardLoading] = useState(false);
  const [tenantBoardError, setTenantBoardError] = useState("");
  const tenantBulkPending = useRef(false);
  const [tenantBulkLoading, setTenantBulkLoading] = useState(false);
  const unreadSummaryVersion = useRef(0);
  const currentTenantBoardSlug = useRef(tenantBoardSlug);
  currentTenantBoardSlug.current = tenantBoardSlug;
  const [tenantStageFilter, setTenantStageFilter] = useState("");
  const [tenantBulkStage, setTenantBulkStage] =
    useState<LeadStage>("contactado");
  const [tenantSelectedLeadKeys, setTenantSelectedLeadKeys] = useState<
    string[]
  >([]);
  const [employeeScopeUserId, setEmployeeScopeUserId] = useState("");
  const [employeeCategorias, setEmployeeCategorias] = useState("");
  const [employeeZonas, setEmployeeZonas] = useState("");
  const [employeePermisos, setEmployeePermisos] = useState("");
  const [heatmapData, setHeatmapData] = useState<{
    top_categories?: any[];
    top_zones?: any[];
    heatmap_points?: any[];
  } | null>(null);
  const [heatmapCategoryFilter, setHeatmapCategoryFilter] = useState("");
  const [heatmapZoneFilter, setHeatmapZoneFilter] = useState("");
  const [heatmapTypeFilter, setHeatmapTypeFilter] = useState("");
  const [assigneeSuggestions, setAssigneeSuggestions] = useState<
    Record<string, any[]>
  >({});
  const [tenantEncuestas, setTenantEncuestas] = useState<any[]>([]);
  const [globalEncuestas, setGlobalEncuestas] = useState<any[]>([]);
  const [realtimeAi, setRealtimeAi] = useState<any>(null);
  const [tenantHealth, setTenantHealth] = useState<any[]>([]);
  const [employeeWorkload, setEmployeeWorkload] = useState<any[]>([]);
  const [balanceLoadEnabled, setBalanceLoadEnabled] = useState(true);
  const [requiredPermission, setRequiredPermission] = useState("");
  const [unreadSummary, setUnreadSummary] = useState<{
    total_tickets_with_unread?: number;
    items?: any[];
  }>({ total_tickets_with_unread: 0, items: [] });
  const [unreadSinceMinutes, setUnreadSinceMinutes] = useState(60);

  const isCurrentBoard = (snapshot: TenantBoardSnapshot) => boardAlive.current
    && boardSnapshot.current === snapshot && tenantLeadsVersion.current === snapshot.version
    && normalizeBoardTenantSlug(currentTenantBoardSlug.current) === snapshot.slug;
  const retireTenantBoard = () => {
    tenantLeadsVersion.current += 1; unreadSummaryVersion.current += 1;
    boardSnapshot.current = null; setLoadedBoard(null);
    setTenantLeads([]); setTenantSelectedLeadKeys([]); setTenantAssignmentRouting(null);
    setTenantEncuestas([]); setEmployeeWorkload([]);
    setUnreadSummary({ total_tickets_with_unread: 0, items: [] });
    setTenantBoardLoading(false); setTenantBoardError("");
    if (timelineBoard.current) {
      timelineVersion.current += 1; timelineBoard.current = null;
      setSelectedTimelineLead(null); setTimelineEvents([]); setTimelineNote("");
    }
  };
  useEffect(() => {
    boardAlive.current = true;
    return () => { boardAlive.current = false; tenantLeadsVersion.current += 1; unreadSummaryVersion.current += 1; timelineVersion.current += 1; boardSnapshot.current = null; };
  }, []);

  const organizaciones = useMemo(() => [...new Set([...Object.keys(data.by_tenant || {}), ...tenantHealth.map((row) => String(row?.tenant_slug || ""))])]
    .filter((slug) => slug && slug !== "sin_tenant").sort(), [data.by_tenant, tenantHealth]);
  // A whole name is asked to the service, so a small organization is not hidden behind the newest cases of the rest.
  // Half a name only narrows what is already here: asking for it would bring nothing.
  const organizacionExacta = useMemo(() => {
    const slug = normalizeBoardTenantSlug(tenantSlug);
    return slug && (!organizaciones.length || organizaciones.includes(slug)) ? slug : "";
  }, [tenantSlug, organizaciones]);

  const fetchPipeline = async () => {
    const version = ++pipelineVersion.current;
    setLoading(true);
    const failedSections: string[] = [];
    const [
      pipelineResult,
      interactionsResult,
      qualityResult,
      strategicResult,
      heatmapResult,
      realtimeResult,
      surveysResult,
      healthResult,
    ] = await Promise.allSettled([
      enterpriseService.getLeadsPipeline({
        tenant_slug: organizacionExacta || undefined,
        since_days: sinceDays,
      }),
      enterpriseService.getLeadInteractions({
        tenant_slug: organizacionExacta || undefined,
        limit: 20,
        since_days: sinceDays,
      }),
      enterpriseService.getCatalogQuality({
        tenant_slug: organizacionExacta || undefined,
        limit: 100,
      }),
      enterpriseService.getStrategicOverview({
        since_days: sinceDays,
      }),
      enterpriseService.getStrategicHeatmapCategoriesZones({
        since_days: sinceDays,
      }),
      enterpriseService.getRealtimeAiOverview({
        minutes: 60,
      }),
      enterpriseService.getGlobalEncuestasOverview(),
      enterpriseService.getTenantHealth({
        since_days: sinceDays,
      }),
    ]);

    // An older answer never replaces the period chosen after it.
    if (!boardAlive.current || version !== pipelineVersion.current) return;
    if (pipelineResult.status === "fulfilled") {
      setData(pipelineResult.value || {});
    } else {
      console.error("No se pudo cargar pipeline comercial", pipelineResult.reason);
      setData({});
      failedSections.push("oportunidades");
    }

    if (interactionsResult.status === "fulfilled") {
      setInteractions(
        interactionsResult.value?.items || interactionsResult.value?.interactions || [],
      );
    } else {
      console.error("No se pudieron cargar interacciones de leads", interactionsResult.reason);
      setInteractions([]);
      failedSections.push("interacciones");
    }

    if (qualityResult.status === "fulfilled") {
      setCatalogQuality(qualityResult.value?.items || []);
    } else {
      console.error("No se pudo cargar calidad de catalogo", qualityResult.reason);
      setCatalogQuality([]);
      failedSections.push("calidad del catálogo");
    }

    if (strategicResult.status === "fulfilled") {
      setStrategicOverview(strategicResult.value || null);
    } else {
      console.error("No se pudo cargar overview estrategico", strategicResult.reason);
      setStrategicOverview(null);
      failedSections.push("resumen general");
    }

    if (heatmapResult.status === "fulfilled") {
      setHeatmapData(heatmapResult.value || null);
    } else {
      console.error("No se pudo cargar heatmap estrategico", heatmapResult.reason);
      setHeatmapData(null);
      failedSections.push("temas y zonas");
    }

    if (realtimeResult.status === "fulfilled") {
      setRealtimeAi(realtimeResult.value || null);
    } else {
      console.error("No se pudo cargar realtime AI", realtimeResult.reason);
      setRealtimeAi(null);
      failedSections.push("actividad en vivo");
    }

    if (surveysResult.status === "fulfilled") {
      setGlobalEncuestas(surveysResult.value?.items || []);
    } else {
      console.error("No se pudo cargar encuestas globales", surveysResult.reason);
      setGlobalEncuestas([]);
      failedSections.push("encuestas");
    }

    if (healthResult.status === "fulfilled") {
      setTenantHealth(healthResult.value?.items || []);
    } else {
      console.error("No se pudo cargar tenant health", healthResult.reason);
      setTenantHealth([]);
      failedSections.push("evaluación de organizaciones");
    }

    if (failedSections.length) {
      toast.error(`No se pudo traer: ${failedSections.slice(0, 3).join(", ")}${failedSections.length > 3 ? "..." : ""}.`);
    }
    setLoading(false);
  };

  useEffect(() => { trackFrontendEvent("catalog_quality_queue_opened"); }, []);
  useEffect(() => { void fetchPipeline(); }, [sinceDays, organizacionExacta]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setSearchParams((antes) => {
    const next = new URLSearchParams(antes);
    next.delete("tenant_slug");
    next.delete("sla_only");
    next.delete("q");
    if (tenantSlug) next.set("tenant_slug", tenantSlug);
    next.set("since_days", String(sinceDays));
    next.set("sort", sortBy);
    if (slaOnly) next.set("sla_only", "1");
    if (leadSearch.trim()) next.set("q", leadSearch.trim());
    return next;
    }, { replace: true });
  }, [tenantSlug, sinceDays, sortBy, slaOnly, leadSearch, setSearchParams]);

  useEffect(() => {
    if (slaOnly) trackFrontendEvent("lead_sla_filter_enabled");
  }, [slaOnly]);

  const items = data.items || [];
  const filteredItems = useMemo(() => {
    const query = plano(leadSearch).trim();
    const base = items.filter((item) => {
      const matchesStage = activeStage
        ? (item.stage || "nuevo") === activeStage
        : true;
      if (!matchesStage) return false;
      if (tenantSlug.trim() && !contiene(`${item.tenant_slug ?? ""} ${item.tenant_nombre ?? ""}`, tenantSlug)) return false;
      if (!query) return true;
      const haystack = [
        normalizeLeadField(item, "nombre", "name"),
        normalizeLeadField(item, "tenant_slug"),
        normalizeLeadField(item, "email"),
        normalizeLeadField(item, "telefono", "phone"),
        normalizeLeadField(item, "nro_ticket", "ticket_id"),
        normalizeLeadField(item, "stage"),
        normalizeLeadField(item, "ticket_type"),
      ]
        .join(" ");
      return plano(haystack).includes(query);
    });
    const sorted =
      sortBy === "relevance"
        ? base.sort(
            (a, b) => (b.relevance_score || 0) - (a.relevance_score || 0),
          )
        : base.sort(
            (a, b) => toTimestamp(b.created_at) - toTimestamp(a.created_at),
          );
    return sorted;
  }, [items, activeStage, sortBy, leadSearch, tenantSlug]);

  const filteredInteractions = interactions
    .filter((entry) => (slaOnly ? Boolean(entry.sla_breached) : true))
    .slice()
    .sort((a, b) => (b.lead_score || 0) - (a.lead_score || 0));

  const leadKey = (item: LeadItem) =>
    `${item.ticket_type || "municipio"}:${getLeadTicketId(item) || `sin-id:${normalizeLeadField(item, "tenant_slug")}:${item.nro_ticket || ""}`}`;
  const resolveLeadTenantSlug = (item: LeadItem) =>
    normalizeLeadField(item, "tenant_slug") ||
    tenantBoardSlug.trim() ||
    tenantSlug.trim();
  const selectedFilteredLeadCount = filteredItems.filter((item) =>
    selectedLeadKeys.includes(leadKey(item)),
  ).length;
  const buildTenantCasePath = (item: LeadItem) => {
    const slug = resolveLeadTenantSlug(item);
    const ticketId = getLeadTicketId(item);
    const ticketType = item.ticket_type || "municipio";
    if (!slug || !ticketId) return "";
    const params = new URLSearchParams({
      ticket_type: String(ticketType),
      ticket_id: String(ticketId),
    });
    return `/t/${encodeURIComponent(slug)}/tickets?${params.toString()}`;
  };
  const buildTenantOrderPath = (item: LeadItem) => {
    const slug = resolveLeadTenantSlug(item);
    const orderId = getLeadOrderId(item);
    if (!slug || !orderId) return "";
    return `/t/${encodeURIComponent(slug)}/pedidos/${encodeURIComponent(orderId)}`;
  };
  const handleOpenTenantCase = (item: LeadItem) => {
    const path = buildTenantCasePath(item);
    if (!path) {
      toast.error("Faltan datos para abrir el caso.");
      return;
    }
    navigate(path);
  };
  const handleOpenTenantOrder = (item: LeadItem) => {
    const path = buildTenantOrderPath(item);
    if (!path) {
      toast.error("Este caso no tiene un pedido.");
      return;
    }
    navigate(path);
  };
  const handleToggleLeadSelection = (item: LeadItem) => {
    const key = leadKey(item);
    setSelectedLeadKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleStageChange = async (item: LeadItem, nextStage: string, note: string): Promise<boolean> => {
    const ticketId = getLeadTicketId(item);
    const ticketType = item.ticket_type || "municipio";
    const slug = resolveLeadTenantSlug(item);
    if (!ticketId) { toast.error(SIN_IDENTIDAD); return false; }
    const cambio = { stage: nextStage, note: note || undefined };
    try {
      if (slug) await enterpriseService.updateTenantLeadStage(slug, ticketType, ticketId, cambio);
      else await enterpriseService.updateLeadStage(ticketId, { ...cambio, ticket_type: ticketType });
    } catch (error) {
      toast.error(error instanceof ApiError && error.status === 403 ? "Tu usuario no puede cambiar la etapa de este caso." : "No se confirmó el cambio. Revisá la etapa antes de reintentar.");
      return false;
    }
    if (!boardAlive.current) return false;
    toast.success(`Pasó a «${nombreEtapa(nextStage)}».`);
    setSelectedTimelineLead((actual) => (actual === item ? { ...item, stage: nextStage } : actual));
    setData((antes) => ({ ...antes, items: antes.items?.map((fila) => (fila === item ? { ...fila, stage: nextStage } : fila)) }));
    void fetchPipeline();
    return true;
  };

  const handleBulkStageUpdate = async () => {
    const elegidos = filteredItems.filter((item) => selectedLeadKeys.includes(leadKey(item)));
    const updates = elegidos
      .map((item) => ({ ticket_type: (item.ticket_type || "municipio") as string, ticket_id: getLeadTicketId(item), tenant_slug: resolveLeadTenantSlug(item) || undefined }))
      .filter((it) => it.ticket_id);
    if (!updates.length) { toast.error("Elegí casos de la lista."); return; }
    setMoviendo(true);
    try {
      const respuesta = await enterpriseService.bulkUpdateLeadStage({ stage: String(bulkStage), updates }) as { changed?: unknown; errors?: unknown[] } | null;
      if (!boardAlive.current) return;
      const fallas = (Array.isArray(respuesta?.errors) ? respuesta.errors.length : 0) + elegidos.length - updates.length;
      if (fallas) toast.error(`${fallas === 1 ? "Un caso no se movió" : `${fallas} casos no se movieron`}. Revisá la lista.`); else toast.success("Listo, los casos cambiaron de etapa.");
      setSelectedLeadKeys([]);
      void fetchPipeline();
    } catch { if (boardAlive.current) toast.error("No se confirmó el cambio. Revisá la lista antes de reintentar."); }
    finally { if (boardAlive.current) { setMoviendo(false); setConfirmar(null); } }
  };

  const handleOpenTimeline = async (item: LeadItem) => {
    const snapshot = boardSnapshot.current?.rows.includes(item) ? boardSnapshot.current
      : selectedTimelineLead === item ? timelineBoard.current : null;
    if (snapshot && !isCurrentBoard(snapshot)) return;
    const version = ++timelineVersion.current;
    const ticketId = getLeadTicketId(item);
    const ticketType = item.ticket_type || "municipio";
    const slug = resolveLeadTenantSlug(item);
    timelineBoard.current = snapshot;
    setSelectedTimelineLead(item); setTimelineEvents([]); setTimelineNote("");
    if (!ticketId) { toast.error(SIN_IDENTIDAD); return; }
    try {
      const resp = slug
        ? await enterpriseService.getTenantLeadTimeline(slug, ticketType, ticketId)
        : await enterpriseService.getLeadTimeline(ticketType, ticketId);
      if (!boardAlive.current || version !== timelineVersion.current || (snapshot && !isCurrentBoard(snapshot))) return;
      setTimelineEvents(resp?.items || resp?.timeline || []);
    } catch { if (boardAlive.current && version === timelineVersion.current) toast.error("No se pudo verificar el historial del caso."); }
  };

  const handleSuggestAssignee = async (item: LeadItem, pedido: { categoria: string; zona: string }) => {
    const slug = item.tenant_slug;
    if (!slug) return;
    try {
      const response = await enterpriseService.suggestAssignee(slug, { categoria: pedido.categoria.trim() || undefined, zona: pedido.zona.trim() || undefined, required_permission: requiredPermission || undefined });
      const suggestions = response?.items || response?.suggestions || [];
      const ordered = balanceLoadEnabled ? suggestions.slice().sort((a: any, b: any) => (a?.workload_open_tickets || 0) - (b?.workload_open_tickets || 0)) : suggestions;
      if (!boardAlive.current) return;
      setAssigneeSuggestions((prev) => ({ ...prev, [leadKey(item)]: ordered.slice(0, 3) }));
      if (!ordered.length) toast.message("Nadie del equipo coincide con ese tema y esa zona.");
    } catch { if (boardAlive.current) toast.error("No se pudo consultar al equipo. Probá de nuevo."); }
  };

  const handleAddTimelineNote = async () => {
    if (!selectedTimelineLead || !timelineNote.trim()) return;
    const snapshot = timelineBoard.current;
    if (snapshot && !isCurrentBoard(snapshot)) return;
    const ticketId = getLeadTicketId(selectedTimelineLead);
    const ticketType = selectedTimelineLead.ticket_type || "municipio";
    const slug = resolveLeadTenantSlug(selectedTimelineLead);
    if (!ticketId) { toast.error(SIN_IDENTIDAD); return; }
    const nota = { note: timelineNote.trim() };
    try {
      if (slug) await enterpriseService.addTenantLeadTimelineNote(slug, ticketType, ticketId, nota);
      else await enterpriseService.addLeadTimelineNote(ticketType, ticketId, nota);
    } catch { if (boardAlive.current) toast.error("No se guardó la nota. Tu texto sigue en el cuadro."); return; }
    if (!boardAlive.current || (snapshot && !isCurrentBoard(snapshot))) return;
    setTimelineNote("");
    void handleOpenTimeline(selectedTimelineLead);
  };

  const handleRunPlaybook = async (dryRun: boolean) => {
    setMoviendo(true);
    try {
      const resp = await enterpriseService.runLeadsPlaybook({ dry_run: dryRun, only_sla_breached: true, limit: 50 });
      if (!boardAlive.current) return;
      setRetomar({ items: resp?.items || [], anotado: !dryRun });
      if (!dryRun) setConfirmar(null);
    } catch { if (boardAlive.current) toast.error(dryRun ? "No se pudo preparar la lista. Probá de nuevo." : "No se confirmó la anotación. Revisá el historial de un caso antes de reintentar."); }
    finally { if (boardAlive.current) setMoviendo(false); }
  };

  const openWhatsApp = (phone: string) =>
    window.open(
      `https://wa.me/${phone.replace(/\D/g, "")}`,
      "_blank",
      "noopener,noreferrer",
    );

  const fetchTenantLeads = async (requestedSlug = currentTenantBoardSlug.current) => {
    const slug = normalizeBoardTenantSlug(requestedSlug);
    if (!slug || slug !== normalizeBoardTenantSlug(currentTenantBoardSlug.current) || !boardAlive.current) return;
    retireTenantBoard();
    const version = tenantLeadsVersion.current;
    setTenantBoardLoading(true);
    const isCurrent = () => boardAlive.current && version === tenantLeadsVersion.current
      && slug === normalizeBoardTenantSlug(currentTenantBoardSlug.current);
    try {
      const [response, routing] = await Promise.all([
        enterpriseService.getTenantLeads(slug, { stage: tenantStageFilter || undefined, limit: 100 }),
        getEmployeeRoutingV2(slug).catch(() => null),
      ]);
      if (!isCurrent()) return;
      if (normalizeBoardTenantSlug(response.tenant_slug) !== slug) throw new Error("La lista no corresponde a la organización seleccionada.");
      const receivedRows = response?.items || response?.leads || [];
      if (!Array.isArray(receivedRows) || receivedRows.some(row => row.tenant_slug && normalizeBoardTenantSlug(row.tenant_slug) !== slug)) {
        throw new Error("Los casos no corresponden a la organización seleccionada.");
      }
      const rows = receivedRows.map(row => ({ ...row, tenant_slug: slug }));
      const snapshot = { slug, version, rows };
      boardSnapshot.current = snapshot; setLoadedBoard(snapshot); setTenantLeads(rows);
      setTenantAssignmentRouting(routing ? { tenantSlug: slug, raw: routing.raw } : null);
      setTenantBoardLoading(false);
      // Auxiliary outages do not revoke the independently verified cases.
      const [surveys, workload] = await Promise.allSettled([
        enterpriseService.getTenantEncuestasOverview(slug),
        enterpriseService.getTenantEmployeesWorkload(slug),
      ]);
      if (!isCurrentBoard(snapshot)) return;
      setTenantEncuestas(surveys.status === 'fulfilled' ? surveys.value?.items || [] : []);
      setEmployeeWorkload(workload.status === 'fulfilled' ? workload.value?.items || [] : []);
    } catch (error) {
      if (!isCurrent()) return;
      retireTenantBoard();
      setTenantBoardError("No se pudieron verificar los casos. Volvé a cargar esta organización.");
      toast.error("No se pudieron cargar los casos de la organización.");
    } finally { if (isCurrent()) setTenantBoardLoading(false); }
  };

  const handleTenantBulkStage = async () => {
    const snapshot = boardSnapshot.current;
    if (!snapshot || !isCurrentBoard(snapshot) || tenantBoardLoading || tenantBulkPending.current) return;
    const updates = snapshot.rows
      .filter((lead) => tenantSelectedLeadKeys.includes(leadKey(lead)))
      .map((lead) => ({
        ticket_type: (lead.ticket_type || "municipio") as string,
        ticket_id: getLeadTicketId(lead),
      }))
      .filter((item) => item.ticket_id);
    if (!updates.length) {
      toast.error("Seleccioná casos válidos de esta organización.");
      return;
    }
    tenantBulkPending.current = true; setTenantBulkLoading(true);
    try {
      await enterpriseService.bulkUpdateTenantLeadStage(
        snapshot.slug,
        { stage: String(tenantBulkStage), updates },
      );
      if (!isCurrentBoard(snapshot)) return;
      toast.success("Etapa actualizada.");
      setTenantSelectedLeadKeys([]);
      void fetchTenantLeads(snapshot.slug);
    } catch (error) {
      if (isCurrentBoard(snapshot)) {
        retireTenantBoard();
        setTenantBoardError("No se confirmó el cambio. Volvé a cargar los casos antes de reintentar.");
        toast.error("No se confirmó el cambio. Volvé a cargar los casos antes de reintentar.");
      }
    } finally { tenantBulkPending.current = false; if (boardAlive.current) setTenantBulkLoading(false); }
  };

  const fetchUnreadSummary = async (slug: string, isCurrent: () => boolean) => {
    if (!boardAlive.current || !isCurrent()) return;
    try {
      const summary = await enterpriseService.getTenantUnreadSummary(slug, {
        since_minutes: unreadSinceMinutes,
      });
      if (!boardAlive.current || !isCurrent()) return;
      setUnreadSummary({
        total_tickets_with_unread: summary?.total_tickets_with_unread || 0,
        items: summary?.items || [],
      });
    } catch { /* A failed periodic read cannot replace the verified board. */ }
  };

  useEffect(() => {
    const version = ++unreadSummaryVersion.current;
    const snapshot = loadedBoard;
    const slug = snapshot?.slug || (!tenantBoardSlug.trim() ? normalizeBoardTenantSlug(tenantSlug) : null);
    if (!slug) return;
    const isCurrent = () => unreadSummaryVersion.current === version && (!snapshot || isCurrentBoard(snapshot));
    void fetchUnreadSummary(slug, isCurrent);
    const timer = window.setInterval(() => void fetchUnreadSummary(slug, isCurrent), 30000);
    return () => { window.clearInterval(timer); unreadSummaryVersion.current += 1; };
  }, [loadedBoard, tenantBoardSlug, tenantSlug, unreadSinceMinutes]);

  const handleUpdateEmployeeScope = async () => {
    if (!employeeScopeUserId.trim()) return;
    const parseCsv = (value: string) =>
      value
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
    try {
      await enterpriseService.updateEmployeeScope(employeeScopeUserId.trim(), {
        categorias: parseCsv(employeeCategorias),
        zonas: parseCsv(employeeZonas),
        permisos: parseCsv(employeePermisos),
      });
      toast.success("Permisos actualizados.");
    } catch (error) {
      console.error(error);
      toast.error("No se pudieron guardar los permisos.");
    }
  };

  const cuentasEtapa = useMemo(() => {
    const cuentas: Record<string, number> = {};
    for (const item of items) { const etapa = normalizeLeadField(item, "stage") || "nuevo"; cuentas[etapa] = (cuentas[etapa] ?? 0) + 1; }
    return cuentas;
  }, [items]);
  const nombreOrganizacion = (item: LeadItem) => normalizeLeadField(item, "tenant_nombre", "tenant_slug");
  const aFila = (item: LeadItem): FilaOportunidad => ({
    clave: leadKey(item), nombre: normalizeLeadField(item, "nombre", "name").replace(/^Lead$/, "") || "Sin nombre", organizacion: nombreOrganizacion(item),
    numero: normalizeLeadField(item, "nro_ticket", "ticket_id"), etapa: normalizeLeadField(item, "stage") || "nuevo", creado: item.created_at, telefono: normalizeLeadField(item, "telefono", "phone"), pedido: getLeadOrderId(item),
  });
  const elegido = selectedTimelineLead;
  const ficha: DatosFicha | null = elegido ? { ...aFila(elegido), correo: normalizeLeadField(elegido, "email"), origen: getLeadSourceLabel(elegido) } : null;
  const cerrarFicha = () => {
    const clave = elegido ? leadKey(elegido) : "";
    timelineVersion.current += 1; timelineBoard.current = null;
    setSelectedTimelineLead(null); setTimelineEvents([]); setTimelineNote("");
    requestAnimationFrame(() => document.getElementById(`op-${clave}`)?.focus());
  };
  const abrirFicha = (item: LeadItem) => {
    void handleOpenTimeline(item);
    requestAnimationFrame(() => document.getElementById("ficha-oportunidad")?.focus({ preventScroll: ancho }));
  };
  const copiar = (texto: string, aviso: string) => void navigator.clipboard.writeText(texto).then(() => toast.success(aviso), () => toast.error("El navegador no permitió copiar."));
  const fichaEnTelefono = !ancho && ficha !== null && (parte === "oportunidades" || parte === "organizacion");
  const interaccionesVisibles = filteredInteractions.slice(0, 20);
  const puntosVisibles = (heatmapData?.heatmap_points || []).filter((p: any) => contiene(p?.categoria, heatmapCategoryFilter) && contiene(p?.zona, heatmapZoneFilter) && contiene(p?.tipo, heatmapTypeFilter)).length;
  const numeroO = (valor: string) => (loading ? "Cargando…" : valor);

  return (
    <section aria-label="Seguimiento comercial" className="grid gap-3">
      <SolapasPanel nombre="Seguimiento comercial" panelId="crm-comercial" activa={parte} onCambiar={(id) => setParte(id as Parte)} className={cn(fichaEnTelefono && "hidden")}
        solapas={[...(inicio ? [{ id: "inicio", label: inicio.label, icon: inicio.icon }] : []), { id: "oportunidades", label: "Oportunidades", icon: Columns3 }, { id: "organizacion", label: "Una organización", icon: Building2 }, { id: "plataforma", label: "Toda la plataforma", icon: Globe2 }]} />

      {/* The three parts stay mounted: each one keeps what was loaded and chosen while another is in view. */}
      <div id="crm-comercial" role="tabpanel" aria-labelledby={idSolapa("crm-comercial", parte)} className="grid gap-3">
        {inicio && parte === "inicio" ? inicio.nodo : null}
        <div className={cn("grid gap-3", (parte !== "oportunidades" || fichaEnTelefono) && "hidden")}>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-[12rem] flex-[2_1_14rem]"><span className="sr-only">Buscar oportunidades</span><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input aria-label="Buscar oportunidades" className={cn(CAMPO, "w-full pl-9")} placeholder="Nombre, correo, teléfono o número" value={leadSearch} onChange={(e) => setLeadSearch(e.target.value)} /></label>
            <input aria-label="Filtrar CRM por organización" list="crm-organizaciones" className={cn(CAMPO, "min-w-[10rem] flex-[1_1_10rem] max-sm:order-1")} placeholder="Todas las organizaciones" value={tenantSlug} onChange={(e) => setTenantSlug(e.target.value)} />
            <datalist id="crm-organizaciones">{organizaciones.map((slug) => <option key={slug} value={slug} />)}</datalist>
            <select aria-label="Período" className={cn(CAMPO, "max-sm:order-3 max-sm:flex-1")} value={sinceDays} onChange={(e) => setSinceDays(Number(e.target.value))}>{[...new Set([...PERIODOS, sinceDays])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{d === 365 ? "Último año" : `Últimos ${d} días`}</option>)}</select>
            <select aria-label="Orden" className={cn(CAMPO, "max-sm:order-3 max-sm:flex-1")} value={sortBy} onChange={(e) => setSortBy(e.target.value as "recent" | "relevance")}><option value="recent">Más nuevas</option><option value="relevance">Más importantes</option></select>
            <Button type="button" variant="outline" className="group min-h-11 max-sm:order-2" onClick={fetchPipeline} disabled={loading}><RefreshCw aria-hidden="true" className={cn("h-4 w-4 sm:mr-2 transition-transform group-hover:rotate-45 motion-reduce:transform-none", loading && "animate-spin motion-reduce:animate-none")} /><span className="sr-only sm:not-sr-only">Actualizar</span></Button>
          </div>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <EmbudoEtapas cuentas={cuentasEtapa} activa={activeStage} onElegir={setActiveStage} />
            <div role="group" aria-label="Métricas de la selección comercial" title="Cuenta los casos de esta lista, no todo el CRM" className="grid grid-cols-3 gap-4 rounded-xl border border-border bg-card px-4 py-3 lg:flex lg:h-20 lg:items-center">
              <p><span className="block text-xs text-muted-foreground">Casos</span><strong className="font-bold tabular-nums">{numeroO(metricCount(data.total))}</strong></p>
              <p><span className="block text-xs text-muted-foreground">Ganados</span><strong className="font-bold tabular-nums">{numeroO(typeof data.total === "number" && data.total > 0 ? metricPercent(data.conversion_rate, true) : "No disponible")}</strong></p>
              <p><span className="block text-xs text-muted-foreground">Primera respuesta</span><strong className="font-bold tabular-nums">{numeroO(typeof data.avg_first_response_seconds === "number" && Number.isFinite(data.avg_first_response_seconds) && data.avg_first_response_seconds >= 0 ? `${Math.round(data.avg_first_response_seconds / 60)} min` : "No disponible")}</strong></p>
            </div>
          </div>
        </div>

        <div className={cn("grid gap-3 lg:grid-cols-[minmax(0,1fr)_24rem]", (parte === "plataforma" || parte === "inicio") && "hidden")}>
          <div className={cn("min-w-0", fichaEnTelefono && "hidden")}>
            <div className={cn("flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:h-[calc(100dvh-27rem)] lg:min-h-[26rem]", parte !== "oportunidades" && "hidden")}>
              <div className="flex min-h-14 flex-wrap items-center gap-2 border-b border-border px-3 py-1.5">
                {selectedFilteredLeadCount ? <>
                  <strong className="text-sm">{selectedFilteredLeadCount === 1 ? "1 elegido" : `${selectedFilteredLeadCount} elegidos`}</strong>
                  <label className="flex items-center gap-2 text-sm">Mover a<select className={CAMPO} value={bulkStage} onChange={(e) => setBulkStage(e.target.value as LeadStage)}>{ETAPAS.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select></label>
                  <Button type="button" className="min-h-11" onClick={() => setConfirmar("mover")}>Mover</Button>
                  <Button type="button" variant="ghost" className="min-h-11" onClick={() => setSelectedLeadKeys([])}>Cancelar</Button>
                </> : <>
                  <p role="status" className="text-sm text-muted-foreground">{loading ? "Trayendo los casos…" : `${filteredItems.length} ${filteredItems.length === 1 ? "caso" : "casos"}${activeStage ? ` en «${nombreEtapa(activeStage)}»` : ""}`}{data.truncated && !loading ? <span className="block text-xs">Son los más nuevos. Para ver todos, elegí una organización o menos días.</span> : null}</p>
                  <Button type="button" variant="ghost" className="group ml-auto min-h-11" disabled={moviendo} onClick={() => void handleRunPlaybook(true)}><Clock3 aria-hidden="true" className="mr-1.5 h-4 w-4 transition-transform group-hover:rotate-45 motion-reduce:transform-none" />¿Cuáles conviene retomar?</Button>
                </>}
              </div>
              {retomar ? <div className="border-b border-border bg-amber-50 p-3 text-sm text-foreground dark:bg-amber-950/40">
                <p className="font-semibold">{retomar.anotado ? `Quedaron anotados ${retomar.items.length} casos para retomar.` : retomar.items.length ? `${retomar.items.length} casos llevan más de media hora sin movimiento y tienen teléfono o correo.` : "No hay casos demorados con teléfono o correo."}</p>
                {retomar.items.length ? <p className="mt-0.5 text-muted-foreground">Son casos de todas las organizaciones. No se manda ningún mensaje.</p> : null}
                <div className="mt-2 flex flex-wrap gap-2">{!retomar.anotado && retomar.items.length ? <Button type="button" variant="outline" className="min-h-11" onClick={() => setConfirmar("retomar")}><Wand2 aria-hidden="true" className="mr-1.5 h-4 w-4" />Anotarlo en cada caso</Button> : null}<Button type="button" variant="ghost" className="min-h-11" onClick={() => setRetomar(null)}>Cerrar</Button></div>
              </div> : null}
              {filteredItems.length ? <ListaOportunidades filas={filteredItems.map(aFila)} elegida={elegido ? leadKey(elegido) : null} marcadas={selectedLeadKeys} vista={`${activeStage}|${sortBy}|${leadSearch}|${tenantSlug}`} onWhatsApp={openWhatsApp}
                onMarcar={(clave) => { const item = filteredItems.find((x) => leadKey(x) === clave); if (item) handleToggleLeadSelection(item); }} onElegir={(clave) => { const item = filteredItems.find((x) => leadKey(x) === clave); if (item) abrirFicha(item); }} />
                : loading ? null : <p className="p-8 text-center text-sm text-muted-foreground">{leadSearch || activeStage || tenantSlug ? "Nada coincide con lo que buscás." : "No entraron casos en este período."}</p>}
            </div>

            <div className={cn("grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm", parte !== "organizacion" && "hidden")}>
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void fetchTenantLeads(); }}>
                <label className="grid min-w-[12rem] flex-1 gap-1 text-sm font-semibold">Organización<input className={cn(CAMPO, "font-normal")} list="crm-organizaciones" placeholder="por ejemplo, mi-municipio" value={tenantBoardSlug} onChange={(e) => { currentTenantBoardSlug.current = e.target.value; retireTenantBoard(); setTenantBoardSlug(e.target.value); }} /></label>
                <label className="grid gap-1 text-sm font-semibold">Etapa<select className={cn(CAMPO, "font-normal")} value={tenantStageFilter} onChange={(e) => { retireTenantBoard(); setTenantStageFilter(e.target.value); }}><option value="">Todas</option>{ETAPAS.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select></label>
                <Button type="submit" className="min-h-11" disabled={tenantBoardLoading || tenantBulkLoading || !normalizeBoardTenantSlug(tenantBoardSlug)}>{tenantBoardLoading ? <Loader2 aria-hidden="true" className="mr-1.5 h-4 w-4 animate-spin motion-reduce:animate-none" /> : null}Ver casos</Button>
              </form>
              {tenantBoardError ? <p role="alert" className="text-sm font-medium text-destructive">{tenantBoardError}</p> : <p role="status" className="text-sm text-muted-foreground">{tenantBoardLoading ? "Trayendo los casos de esta organización…" : loadedBoard ? `${tenantLeads.length} ${tenantLeads.length === 1 ? "caso" : "casos"} de ${loadedBoard.slug}.` : "Elegí una organización para ver sus casos, su equipo y sus encuestas."}</p>}
              <div className={cn("flex flex-wrap items-center gap-2", !loadedBoard && "hidden")}>
                <label className="flex items-center gap-2 text-sm">Pasar los elegidos a<select className={CAMPO} value={tenantBulkStage} onChange={(e) => setTenantBulkStage(e.target.value as LeadStage)}>{ETAPAS.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select></label>
                <Button type="button" variant="outline" className="min-h-11" onClick={handleTenantBulkStage} disabled={!loadedBoard || tenantBoardLoading || tenantBulkLoading || !tenantSelectedLeadKeys.length}>Actualizar etapa</Button>
                {tenantSelectedLeadKeys.length ? <span className="text-sm text-muted-foreground">{efectoEtapa(String(tenantBulkStage), tenantSelectedLeadKeys.length)}</span> : null}
              </div>
              {tenantLeads.length ? <ZonaDesplazable className="max-h-[50dvh] overflow-auto rounded-xl border border-border"><table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-card"><tr className="border-b border-border text-left text-muted-foreground"><th className="p-2"><span className="sr-only">Elegir</span></th><th className="p-2">Caso</th><th className="p-2">Etapa</th><th className="p-2">Responsable</th><th className="p-2"><span className="sr-only">Ficha</span></th></tr></thead>
                <tbody>{tenantLeads.map((lead, idx) => { const fila = aFila(lead), viendo = Number(lead?.collaboration_state?.active_viewers_count || 0), sinLeer = Number(lead?.collaboration_state?.unread_viewer_count || 0); return (
                  <tr key={`${fila.clave}-${idx}`} className={cn("border-b border-border last:border-0", elegido === lead && "bg-primary/10")}>
                    <td className="p-0"><label className="flex h-12 w-11 cursor-pointer items-center justify-center"><span className="sr-only">Elegir el caso {fila.numero}</span><input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" disabled={tenantBoardLoading || tenantBulkLoading} checked={tenantSelectedLeadKeys.includes(leadKey(lead))} onChange={() => setTenantSelectedLeadKeys((prev) => prev.includes(leadKey(lead)) ? prev.filter((k) => k !== leadKey(lead)) : [...prev, leadKey(lead)])} /></label></td>
                    <td className="p-2"><strong className="block font-semibold">{fila.nombre}</strong><span className="text-xs text-muted-foreground">{[fila.numero && `n.º ${fila.numero}`, fila.pedido && `pedido ${fila.pedido}`, hace(lead.created_at), viendo > 0 && `${viendo} mirándolo`, sinLeer > 0 && `${sinLeer} sin leerlo`].filter(Boolean).join(", ")}</span></td>
                    <td className="p-2"><span className={cn("whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", tonoEtapa(fila.etapa))}>{nombreEtapa(fila.etapa)}</span>{lead?.assigned_employee_workload_open_tickets !== undefined ? <span className="ml-2 text-xs text-muted-foreground">{lead.assigned_employee_workload_open_tickets} abiertos</span> : null}</td>
                    <td className="p-2"><LeadAutoAssignmentButton lead={lead} tenantSlug={loadedBoard?.slug || ""} routingSnapshot={tenantAssignmentRouting} requiredPermission={requiredPermission} onConfirmed={() => { if (loadedBoard && isCurrentBoard(loadedBoard)) return fetchTenantLeads(loadedBoard.slug); }} /></td>
                    <td className="p-2 text-right"><Button type="button" variant="outline" className="min-h-11" onClick={() => abrirFicha(lead)}>Abrir</Button></td>
                  </tr>); })}</tbody></table></ZonaDesplazable> : null}

              <Plegado titulo="Mensajes sin leer" icono={Bell} cuenta={Number(unreadSummary?.total_tickets_with_unread || 0)}>
                <label className="flex items-center gap-2 text-sm">De los últimos<select className={CAMPO} value={unreadSinceMinutes} onChange={(e) => setUnreadSinceMinutes(Number(e.target.value))}>{[...new Set([30, 60, 240, 1440, unreadSinceMinutes])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m < 60 ? `${m} minutos` : m === 60 ? "60 minutos" : m === 1440 ? "24 horas" : `${m / 60} horas`}</option>)}</select></label>
                {(unreadSummary?.items || []).length ? <ul className="grid gap-1.5 text-sm">{(unreadSummary?.items || []).slice(0, 8).map((item: any, idx: number) => <li key={`unread-${idx}`} className="flex justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2"><span>Caso {item?.nro_ticket || item?.ticket_id || "sin número"}</span><span className="text-muted-foreground">{[`${item?.unread_count || 0} sin leer`, hace(item?.last_message_at), Number(item?.collaboration_state?.active_viewers_count || 0) > 0 && "alguien lo está mirando"].filter(Boolean).join(", ")}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">No hay mensajes esperando.</p>}
              </Plegado>
              <Plegado titulo="Carga del equipo" cuenta={employeeWorkload.length}>
                <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={balanceLoadEnabled} onChange={(e) => setBalanceLoadEnabled(e.target.checked)} />Al sugerir responsable, primero quien tiene menos casos</label>
                <label className="grid gap-1 text-sm">Permiso que tiene que tener (si querés)<input className={CAMPO} value={requiredPermission} onChange={(e) => setRequiredPermission(e.target.value)} /></label>
                {employeeWorkload.length ? <ul className="grid gap-1.5 text-sm">{employeeWorkload.map((emp, idx) => <li key={`workload-${idx}`} className="flex justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2"><span><strong className="font-semibold">{emp?.name || emp?.nombre || "Sin nombre"}</strong><span className="block text-xs text-muted-foreground">{[...(Array.isArray(emp?.categorias) ? emp.categorias : []), ...(Array.isArray(emp?.zonas) ? emp.zonas : [])].join(", ")}</span></span><span className="text-muted-foreground">{emp?.workload_open_tickets ?? 0} abiertos</span></li>)}</ul> : <p className="text-sm text-muted-foreground">Elegí una organización para ver a su equipo.</p>}
              </Plegado>
              <Plegado titulo="Encuestas" cuenta={tenantEncuestas.length}>
                {tenantEncuestas.length ? <ul className="grid gap-1.5 text-sm">{tenantEncuestas.map((item, idx) => <li key={`tenant-survey-${idx}`} className="flex justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2"><span>{item?.name || item?.encuesta || `Encuesta ${idx + 1}`}</span><span className="text-muted-foreground">{item?.responses ?? item?.count ?? 0} respuestas</span></li>)}</ul> : <p className="text-sm text-muted-foreground">Esta organización no tiene encuestas para mostrar.</p>}
              </Plegado>
              <Plegado titulo="Qué puede ver una persona del equipo">
                <form className="grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void handleUpdateEmployeeScope(); }}>
                  <label className="grid gap-1 text-sm">Número de usuario<input inputMode="numeric" className={CAMPO} value={employeeScopeUserId} onChange={(e) => setEmployeeScopeUserId(e.target.value)} /></label>
                  <label className="grid gap-1 text-sm">Temas, separados por coma<input className={CAMPO} value={employeeCategorias} onChange={(e) => setEmployeeCategorias(e.target.value)} /></label>
                  <label className="grid gap-1 text-sm">Zonas, separadas por coma<input className={CAMPO} value={employeeZonas} onChange={(e) => setEmployeeZonas(e.target.value)} /></label>
                  <label className="grid gap-1 text-sm">Permisos, separados por coma<input className={CAMPO} value={employeePermisos} onChange={(e) => setEmployeePermisos(e.target.value)} /></label>
                  <Button type="submit" variant="outline" className="min-h-11 justify-self-start" disabled={!employeeScopeUserId.trim()}>Guardar permisos</Button>
                </form>
              </Plegado>
            </div>
          </div>

          <aside aria-label="Ficha del caso" className={cn("min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:sticky lg:top-20 lg:self-start", ficha ? (parte === "organizacion" ? "lg:h-[calc(100dvh-17.5rem)]" : "lg:h-[calc(100dvh-27rem)] lg:min-h-[26rem]") : "hidden lg:block")}>
            {ficha && elegido ? <FichaOportunidad key={leadKey(elegido)} ficha={ficha} eventos={timelineEvents} nota={timelineNote} onNota={setTimelineNote} onGuardarNota={handleAddTimelineNote} onEtapa={(etapa, nota) => handleStageChange(elegido, etapa, nota)} onWhatsApp={() => openWhatsApp(ficha.telefono)} onCopiar={copiar} onVolver={cerrarFicha}
              onAbrirCaso={buildTenantCasePath(elegido) ? () => handleOpenTenantCase(elegido) : undefined} onAbrirPedido={buildTenantOrderPath(elegido) ? () => handleOpenTenantOrder(elegido) : undefined}
              sugerencias={(assigneeSuggestions[leadKey(elegido)] || []).map((s: any) => ({ nombre: s?.name || s?.nombre || "Sin nombre", puntaje: typeof s?.workload_open_tickets === "number" ? `${s.workload_open_tickets} abiertos` : "" }))} onSugerir={elegido.tenant_slug ? (pedido) => handleSuggestAssignee(elegido, pedido) : undefined} />
              : <div className="flex min-h-[16rem] flex-col items-center justify-center gap-2 p-8 text-center text-muted-foreground"><Columns3 aria-hidden="true" className="h-8 w-8 text-primary" /><p>Elegí un caso para ver cómo contactarlo, en qué etapa está y qué se habló.</p></div>}
          </aside>
        </div>

        <div className={cn("grid gap-3 lg:grid-cols-6", parte !== "plataforma" && "hidden")}>
          <Cuadro titulo="Cómo viene la plataforma" nota={`Últimos ${sinceDays} días. El filtro de organización del listado no se aplica acá.`} ancho="todo">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{[
              ["Casos", metricCount(strategicOverview?.totals?.total_leads)], ["Abiertos", metricCount(strategicOverview?.totals?.open_leads)], ["Demorados", metricCount(strategicOverview?.totals?.sla_breached)],
              ["Ganados", typeof strategicOverview?.totals?.total_leads === "number" && strategicOverview.totals.total_leads > 0 ? metricPercent(strategicOverview?.totals?.win_rate) : "No disponible"],
              ["Conversaciones ahora", metricCount(realtimeAi?.active_sessions)], ["Con responsable", metricPercent(realtimeAi?.coverage_ratio, true)],
            ].map(([nombre, valor]) => <div key={nombre} className="rounded-xl bg-muted/60 px-3 py-2"><dt className="text-xs text-muted-foreground">{nombre}</dt><dd className="text-lg font-bold tabular-nums">{numeroO(valor)}</dd></div>)}</dl>
          </Cuadro>
          <Cuadro ancho="medio" titulo="Organizaciones, de mejor a peor" nota="Puntaje de 0 a 100 según configuración y actividad. No mide si el servicio está en línea.">
            {tenantHealth.length ? <ZonaDesplazable className="max-h-72 overflow-auto"><table className="w-full text-sm"><thead className="sticky top-0 bg-card text-left text-muted-foreground"><tr><th className="py-2 pr-2">Organización</th><th className="p-2">Puntaje</th><th className="p-2">Ganados</th><th className="p-2">Demorados</th><th className="p-2">Encuestas</th></tr></thead>
              <tbody>{tenantHealth.slice().sort((a, b) => (b?.health_score || 0) - (a?.health_score || 0)).map((row, idx) => <tr key={`health-${idx}`} className="border-t border-border"><td className="py-1 pr-2 font-medium">{row?.tenant_slug ? <Link to={`/superadmin?section=organizations&organization=${encodeURIComponent(row.tenant_slug)}`} className="inline-flex min-h-9 items-center rounded-md underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{row.tenant_nombre || row.tenant_slug}</Link> : "Sin dato"}</td><td className="whitespace-nowrap p-2"><span className={cn("rounded px-2 py-0.5 text-xs font-semibold", typeof row?.health_score !== "number" ? "bg-muted text-foreground" : row.health_score >= 80 ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" : row.health_score >= 60 ? "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" : "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200")}>{metricScore(row?.health_score)}</span></td><td className="p-2">{metricPercent(row?.win_rate)}</td><td className="p-2">{metricCount(row?.sla_breached)}</td><td className="p-2">{metricCount(row?.survey_responses)}</td></tr>)}</tbody></table></ZonaDesplazable> : <Vacio>{loading ? "Trayendo…" : "Todavía no hay evaluaciones."}</Vacio>}
          </Cuadro>
          <Cuadro ancho="medio" titulo="De qué se habla y dónde" nota={`${puntosVisibles} ${puntosVisibles === 1 ? "caso con ubicación" : "casos con ubicación"} con estos filtros.`}>
            <div className="grid grid-cols-3 gap-2">{([["Tema", heatmapCategoryFilter, setHeatmapCategoryFilter], ["Zona", heatmapZoneFilter, setHeatmapZoneFilter], ["Tipo", heatmapTypeFilter, setHeatmapTypeFilter]] as const).map(([nombre, valor, poner]) => <label key={nombre} className="min-w-0"><span className="sr-only">{nombre}</span><input className={cn(CAMPO, "w-full")} placeholder={nombre} value={valor} onChange={(e) => poner(e.target.value)} /></label>)}</div>
            <div className="mt-3 grid max-h-56 gap-4 overflow-y-auto sm:grid-cols-2">
              <Barras titulo="Temas" filas={(heatmapData?.top_categories || []).map((c: any) => ({ nombre: c?.categoria || "", cuantos: c?.count ?? 0 }))} elegida={heatmapCategoryFilter} onElegir={setHeatmapCategoryFilter} />
              <Barras titulo="Zonas" filas={(heatmapData?.top_zones || []).map((z: any) => ({ nombre: z?.zona || "", cuantos: z?.count ?? 0 }))} elegida={heatmapZoneFilter} onElegir={setHeatmapZoneFilter} />
            </div>
          </Cuadro>
          <Cuadro titulo="Conversaciones para mirar primero" accion={<Button type="button" variant={slaOnly ? "default" : "outline"} aria-pressed={slaOnly} className="min-h-11" onClick={() => setSlaOnly((v) => !v)}>Solo demoradas</Button>}>
            {interaccionesVisibles.length ? <ul className="grid max-h-72 gap-1.5 overflow-y-auto text-sm">{interaccionesVisibles.map((entry, i) => <li key={`int-${i}`} className="rounded-lg bg-muted/60 px-3 py-2"><p className="flex items-center justify-between gap-2"><strong className="font-semibold">{entry.lead_name || "Sin nombre"}</strong><span className="flex items-center gap-2 text-xs text-muted-foreground">{entry.sla_breached ? <Badge variant="destructive">Demorada</Badge> : null}{typeof entry.lead_score === "number" ? `prioridad ${entry.lead_score}` : null}</span></p>{entry.last_message ? <p className="mt-0.5 line-clamp-2 text-muted-foreground">{entry.last_message}</p> : null}</li>)}</ul> : <Vacio>{loading ? "Trayendo…" : slaOnly ? "No hay conversaciones demoradas." : "No hay conversaciones en este período."}</Vacio>}
          </Cuadro>
          <Cuadro titulo="Productos para revisar" nota="Lo que se cargó con dudas en los catálogos.">
            {catalogQuality.length ? <ul className="grid max-h-72 gap-1.5 overflow-y-auto text-sm">{catalogQuality.map((item, idx) => { const c = item.confidence_score, grave = item.review_required || (typeof c === "number" && c < 0.65); return <li key={`q-${idx}`} className="rounded-lg bg-muted/60 px-3 py-2"><p className="flex items-center justify-between gap-2"><strong className="font-semibold">{item.product_name || "Sin nombre"}</strong><span className={cn("whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold", grave ? "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200" : typeof c === "number" && c < 0.85 ? "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" : "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200")}>{grave ? "Hay que revisarlo" : typeof c === "number" && c < 0.85 ? "Conviene mirarlo" : Array.isArray(item.quality_issues) && item.quality_issues.length ? "Con observaciones" : "Bien"}</span></p><p className="text-xs text-muted-foreground">{[item.tenant_slug, typeof c === "number" && `${(c * 100).toFixed(0)} % de seguridad`, Array.isArray(item.quality_issues) && item.quality_issues.join(", ")].filter(Boolean).join(". ")}</p></li>; })}</ul> : <Vacio>{loading ? "Trayendo…" : "No hay productos esperando revisión."}</Vacio>}
          </Cuadro>
          <Cuadro titulo="Encuestas con más respuestas">
            {globalEncuestas.length ? <ul className="grid max-h-72 gap-1.5 overflow-y-auto text-sm">{globalEncuestas.slice().sort((a, b) => (b?.responses || 0) - (a?.responses || 0)).map((item, idx) => <li key={`global-survey-${idx}`} className="flex justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2"><span><strong className="font-semibold">{item?.name || item?.encuesta || item?.tenant_slug || (item?.tenant_id ? `Organización ${item.tenant_id}` : "Sin nombre")}</strong>{item?.tenant_slug && (item?.name || item?.encuesta) ? <span className="block text-xs text-muted-foreground">{item.tenant_slug}</span> : null}</span><span className="text-muted-foreground">{item?.responses ?? item?.count ?? 0} respuestas</span></li>)}</ul> : <Vacio>{loading ? "Trayendo…" : "No hay encuestas con respuestas."}</Vacio>}
          </Cuadro>
        </div>
      </div>

      <AlertDialog open={confirmar !== null} onOpenChange={(abierto) => { if (!abierto && !moviendo) setConfirmar(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmar === "mover" ? `¿Pasar ${selectedFilteredLeadCount === 1 ? "1 caso" : `${selectedFilteredLeadCount} casos`} a «${nombreEtapa(String(bulkStage))}»?` : `¿Anotarlo en ${retomar?.items.length ?? 0} casos?`}</AlertDialogTitle>
            <AlertDialogDescription>{confirmar === "mover" ? efectoEtapa(String(bulkStage), selectedFilteredLeadCount) : "En el historial de cada caso queda escrito que conviene retomarlo. Son casos de las organizaciones clientes. No se manda ningún mensaje ni cambia su estado."}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel className="min-h-11" disabled={moviendo}>Cancelar</AlertDialogCancel>
            <Button type="button" className="min-h-11" disabled={moviendo} onClick={() => void (confirmar === "mover" ? handleBulkStageUpdate() : handleRunPlaybook(false))}>{moviendo ? <Loader2 aria-hidden="true" className="mr-1.5 h-4 w-4 animate-spin motion-reduce:animate-none" /> : null}{confirmar === "mover" ? "Mover" : "Anotar"}</Button></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
};

const CAMPO = "min-h-11 rounded-xl border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:text-sm";

const Vacio = ({ children }: { children: React.ReactNode }) => <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;

function Cuadro({ titulo, nota, accion, ancho, children }: { titulo: string; nota?: string; accion?: React.ReactNode; ancho?: "medio" | "todo"; children: React.ReactNode }) {
  return <section aria-label={titulo} className={cn("min-w-0 rounded-2xl border border-border bg-card p-4 shadow-sm", ancho === "todo" ? "lg:col-span-6" : ancho === "medio" ? "lg:col-span-3" : "lg:col-span-2")}>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold text-foreground">{titulo}</h2>{nota ? <p className="text-xs text-muted-foreground">{nota}</p> : null}</div>{accion}</div>{children}</section>;
}

function Plegado({ titulo, icono: Icono, cuenta, children }: { titulo: string; icono?: typeof Bell; cuenta?: number; children: React.ReactNode }) {
  return <details className="group rounded-xl border border-border"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm font-semibold text-foreground hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
    {Icono ? <Icono aria-hidden="true" className="h-4 w-4 text-primary" /> : null}{titulo}{cuenta ? <span className="rounded-full bg-primary/10 px-2 text-xs tabular-nums">{cuenta}</span> : null}<ChevronDown aria-hidden="true" className="ml-auto h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" /></summary><div className="grid gap-2 p-3 pt-1">{children}</div></details>;
}

/** Ranking that answers to the pointer: each bar filters by itself. */
function Barras({ titulo, filas, elegida, onElegir }: { titulo: string; filas: Array<{ nombre: string; cuantos: number }>; elegida: string; onElegir: (nombre: string) => void }) {
  const mayor = Math.max(1, ...filas.map((f) => f.cuantos));
  return <div className="min-w-0"><h3 className="mb-1.5 text-xs font-semibold text-muted-foreground">{titulo}</h3>{filas.length ? <ul className="grid gap-1">{filas.map((f, i) => { const activa = Boolean(f.nombre) && elegida === f.nombre; return <li key={`${f.nombre}-${i}`}><button type="button" aria-pressed={activa} disabled={!f.nombre} onClick={() => onElegir(activa ? "" : f.nombre)} className={cn("group relative flex min-h-9 w-full items-center justify-between gap-2 overflow-hidden rounded-lg border px-2.5 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary", activa ? "border-primary" : "border-transparent hover:border-primary/50")}>
    <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-primary/10 transition-[background-color] group-hover:bg-primary/20" style={{ width: `${(f.cuantos / mayor) * 100}%` }} /><span className="relative truncate">{f.nombre ? f.nombre.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()) : "Sin dato"}</span><span className="relative tabular-nums text-muted-foreground">{f.cuantos}</span></button></li>; })}</ul> : <p className="text-sm text-muted-foreground">Sin datos.</p>}</div>;
}

export default SuperadminLeadsPipeline;
