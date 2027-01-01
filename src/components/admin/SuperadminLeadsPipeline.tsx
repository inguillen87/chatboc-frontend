import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { enterpriseService } from "@/services/enterpriseService";
import { toast } from "sonner";
import {
  Bell,
  Copy,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
} from "lucide-react";
import { trackFrontendEvent } from "@/utils/frontendTelemetry";
import { getEmployeeRoutingV2 } from "@/api/v2/saas";
import LeadAutoAssignmentButton, { type LeadAssignmentRoutingSnapshot } from "./LeadAutoAssignmentButton";
import { plano } from '@/utils/buscar';
import { ZonaDesplazable } from '@/components/ui/zona-desplazable';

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
  items?: LeadItem[];
}
interface TenantBoardSnapshot { slug: string; version: number; rows: LeadItem[] }
const normalizeBoardTenantSlug = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const slug = value.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{0,79}$/.test(slug) ? slug : null;
};
const STAGES: LeadStage[] = [
  "nuevo",
  "contactado",
  "calificado",
  "demo_agendada",
  "propuesta_enviada",
  "ganado",
  "perdido",
];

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
  const t = value ? new Date(value).getTime() : 0;
  return Number.isFinite(t) ? t : 0;
};
const minutesSince = (value?: string) =>
  toTimestamp(value)
    ? Math.floor((Date.now() - toTimestamp(value)) / 60000)
    : null;
const normalizeStageLabel = (stage?: string) =>
  (stage || "nuevo").replaceAll("_", " ");
const getStageBadgeVariant = (
  stage?: string,
): "default" | "secondary" | "destructive" | "outline" => {
  switch (stage) {
    case "ganado":
      return "default";
    case "perdido":
      return "destructive";
    case "demo_agendada":
    case "propuesta_enviada":
      return "secondary";
    default:
      return "outline";
  }
};

const metricCount = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString('es-AR') : 'No disponible';
const metricPercent = (value: unknown, ratio = false) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= (ratio ? 1 : 100) ? `${(value * (ratio ? 100 : 1)).toFixed(1)}%` : 'No disponible';
const metricScore = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? `${value.toFixed(0)} / 100` : 'No disponible';

const SuperadminLeadsPipeline: React.FC = () => {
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
  const [playbookPreview, setPlaybookPreview] = useState<any[]>([]);
  const [tenantBoardSlug, setTenantBoardSlug] = useState("");
  const [tenantLeads, setTenantLeads] = useState<any[]>([]);
  const [tenantAssignmentRouting, setTenantAssignmentRouting] = useState<LeadAssignmentRoutingSnapshot | null>(null);
  const tenantLeadsVersion = useRef(0);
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

  const fetchPipeline = async () => {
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
        tenant_slug: tenantSlug || undefined,
        since_days: sinceDays,
      }),
      enterpriseService.getLeadInteractions({
        tenant_slug: tenantSlug || undefined,
        limit: 20,
        since_days: sinceDays,
      }),
      enterpriseService.getCatalogQuality({
        tenant_slug: tenantSlug || undefined,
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

    if (pipelineResult.status === "fulfilled") {
      setData(pipelineResult.value || {});
    } else {
      console.error("No se pudo cargar pipeline comercial", pipelineResult.reason);
      setData({});
      failedSections.push("pipeline");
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
      failedSections.push("catalogo");
    }

    if (strategicResult.status === "fulfilled") {
      setStrategicOverview(strategicResult.value || null);
    } else {
      console.error("No se pudo cargar overview estrategico", strategicResult.reason);
      setStrategicOverview(null);
      failedSections.push("estrategia");
    }

    if (heatmapResult.status === "fulfilled") {
      setHeatmapData(heatmapResult.value || null);
    } else {
      console.error("No se pudo cargar heatmap estrategico", heatmapResult.reason);
      setHeatmapData(null);
      failedSections.push("heatmap");
    }

    if (realtimeResult.status === "fulfilled") {
      setRealtimeAi(realtimeResult.value || null);
    } else {
      console.error("No se pudo cargar realtime AI", realtimeResult.reason);
      setRealtimeAi(null);
      failedSections.push("realtime");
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
      failedSections.push("health");
    }

    if (failedSections.length) {
      toast.error(`No se cargaron ${failedSections.slice(0, 3).join(", ")}${failedSections.length > 3 ? "..." : ""}.`);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchPipeline();
    trackFrontendEvent("catalog_quality_queue_opened");
  }, []);

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    next.delete("tenant_slug");
    next.delete("sla_only");
    next.delete("q");
    if (tenantSlug) next.set("tenant_slug", tenantSlug);
    next.set("since_days", String(sinceDays));
    next.set("sort", sortBy);
    if (slaOnly) next.set("sla_only", "1");
    if (leadSearch.trim()) next.set("q", leadSearch.trim());
    setSearchParams(next);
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
  }, [items, activeStage, sortBy, leadSearch]);

  const filteredInteractions = interactions
    .filter((entry) => (slaOnly ? Boolean(entry.sla_breached) : true))
    .slice()
    .sort((a, b) => (b.lead_score || 0) - (a.lead_score || 0));

  const leadKey = (item: LeadItem) =>
    `${item.ticket_type || "municipio"}:${item.nro_ticket || item.ticket_id || item.id || ""}`;
  const resolveLeadTenantSlug = (item: LeadItem) =>
    normalizeLeadField(item, "tenant_slug") ||
    tenantBoardSlug.trim() ||
    tenantSlug.trim();
  const selectedFilteredLeadCount = filteredItems.filter((item) =>
    selectedLeadKeys.includes(leadKey(item)),
  ).length;
  const buildTenantCasePath = (item: LeadItem) => {
    const slug = resolveLeadTenantSlug(item);
    const ticketId = item.nro_ticket || item.ticket_id || item.id;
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
      toast.error("Este lead no tiene pedido vinculado.");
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

  const handleStageChange = async (item: LeadItem, nextStage: string) => {
    const ticketId = item.nro_ticket || item.ticket_id;
    const ticketType = item.ticket_type || "municipio";
    const slug = resolveLeadTenantSlug(item);
    if (!ticketId) return;
    const note =
      window.prompt("Nota de cambio de etapa (opcional):", "") || undefined;
    if (slug) {
      await enterpriseService.updateTenantLeadStage(slug, ticketType, ticketId, {
        stage: nextStage,
        note,
      });
    } else {
      await enterpriseService.updateLeadStage(ticketId, {
        stage: nextStage,
        note,
        ticket_type: ticketType,
      });
    }
    fetchPipeline();
  };

  const handleBulkStageUpdate = async () => {
    const updates = filteredItems
      .filter((item) => selectedLeadKeys.includes(leadKey(item)))
      .map((item) => ({
        ticket_type: (item.ticket_type || "municipio") as string,
        ticket_id: (item.nro_ticket || item.ticket_id) as string | number,
      }))
      .filter((it) => it.ticket_id);
    if (!updates.length) return toast.error("Seleccioná leads válidos.");
    await enterpriseService.bulkUpdateLeadStage({
      stage: String(bulkStage),
      updates,
    });
    setSelectedLeadKeys([]);
    fetchPipeline();
  };

  const handleOpenTimeline = async (item: LeadItem) => {
    const snapshot = boardSnapshot.current?.rows.includes(item) ? boardSnapshot.current
      : selectedTimelineLead === item ? timelineBoard.current : null;
    if (snapshot && !isCurrentBoard(snapshot)) return;
    const version = ++timelineVersion.current;
    const ticketId = item.nro_ticket || item.ticket_id;
    const ticketType = item.ticket_type || "municipio";
    const slug = resolveLeadTenantSlug(item);
    if (!ticketId) return;
    timelineBoard.current = snapshot;
    setSelectedTimelineLead(item); setTimelineEvents([]); setTimelineNote("");
    try {
      const resp = slug
        ? await enterpriseService.getTenantLeadTimeline(slug, ticketType, ticketId)
        : await enterpriseService.getLeadTimeline(ticketType, ticketId);
      if (!boardAlive.current || version !== timelineVersion.current || (snapshot && !isCurrentBoard(snapshot))) return;
      setTimelineEvents(resp?.items || resp?.timeline || []);
    } catch { if (boardAlive.current && version === timelineVersion.current) toast.error("No se pudo verificar el historial del caso."); }
  };

  const handleSuggestAssignee = async (item: LeadItem) => {
    const slug = item.tenant_slug;
    if (!slug) return toast.error("Lead sin tenant_slug para sugerencia.");
    const categoria =
      window.prompt("Categoría para sugerencia:", "") || undefined;
    const zona = window.prompt("Zona para sugerencia:", "") || undefined;
    try {
      const response = await enterpriseService.suggestAssignee(slug, {
        categoria,
        zona,
        required_permission: requiredPermission || undefined,
      });
      const suggestions = response?.items || response?.suggestions || [];
      const ordered = balanceLoadEnabled
        ? suggestions
            .slice()
            .sort(
              (a: any, b: any) =>
                (a?.workload_open_tickets || 0) -
                (b?.workload_open_tickets || 0),
            )
        : suggestions;
      setAssigneeSuggestions((prev) => ({
        ...prev,
        [leadKey(item)]: ordered.slice(0, 3),
      }));
      toast.success("Sugerencias cargadas.");
    } catch (error) {
      console.error(error);
      toast.error("No se pudieron obtener sugerencias de responsable.");
    }
  };

  const handleAddTimelineNote = async () => {
    if (!selectedTimelineLead || !timelineNote.trim()) return;
    const snapshot = timelineBoard.current;
    if (snapshot && !isCurrentBoard(snapshot)) return;
    const ticketId =
      selectedTimelineLead.nro_ticket || selectedTimelineLead.ticket_id;
    const ticketType = selectedTimelineLead.ticket_type || "municipio";
    const slug = resolveLeadTenantSlug(selectedTimelineLead);
    if (!ticketId) return;
    if (slug) {
      await enterpriseService.addTenantLeadTimelineNote(slug, ticketType, ticketId, {
        note: timelineNote.trim(),
      });
    } else {
      await enterpriseService.addLeadTimelineNote(ticketType, ticketId, {
        note: timelineNote.trim(),
      });
    }
    if (!boardAlive.current || (snapshot && !isCurrentBoard(snapshot))) return;
    setTimelineNote("");
    handleOpenTimeline(selectedTimelineLead);
  };

  const handleRunPlaybook = async (dryRun: boolean) => {
    if (!dryRun) {
      const confirmed = window.confirm(
        "¿Confirmás ejecutar playbook en productivo?",
      );
      if (!confirmed) return;
    }
    const resp = await enterpriseService.runLeadsPlaybook({
      dry_run: dryRun,
      only_sla_breached: true,
      limit: 50,
    });
    setPlaybookPreview(resp?.items || []);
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
        ticket_id: (lead.nro_ticket || lead.ticket_id) as string | number,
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
      toast.success("Scope de empleado actualizado.");
    } catch (error) {
      console.error(error);
      toast.error("No se pudo actualizar scope de empleado.");
    }
  };

  return (
    <section className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Seguimiento comercial</CardTitle>
          <CardDescription>
            Oportunidades, etapas, historial y acciones comerciales por organización.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-2">
            <input
              className="h-10 rounded border px-3 text-sm"
              aria-label="Filtrar CRM por organización"
              placeholder="Identificador de organización"
              value={tenantSlug}
              onChange={(e) => setTenantSlug(e.target.value)}
            />
            <input
              className="h-10 min-w-[220px] rounded border px-3 text-sm"
              aria-label="Buscar oportunidades"
              placeholder="Contacto, organización, correo o caso"
              value={leadSearch}
              onChange={(e) => setLeadSearch(e.target.value)}
            />
            <input
              className="h-10 w-24 rounded border px-3 text-sm"
              type="number"
              value={sinceDays}
              onChange={(e) => setSinceDays(Number(e.target.value) || 30)}
            />
            <select
              className="h-10 rounded border px-3 text-sm"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as "recent" | "relevance")
              }
            >
              <option value="recent">Más recientes</option>
              <option value="relevance">Mayor relevancia</option>
            </select>
            <Button
              variant={slaOnly ? "default" : "outline"}
              onClick={() => setSlaOnly((v) => !v)}
            >
              {slaOnly ? "Solo SLA vencido" : "Filtrar SLA vencido"}
            </Button>
            <Button onClick={fetchPipeline} disabled={loading}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Actualizar
            </Button>
          </div>

          <div className="space-y-3" aria-label="Métricas de la selección comercial">
            <p className="text-xs text-muted-foreground">Selección devuelta por el servicio para el período y la organización elegidos. Puede estar limitada; no representa todo el CRM.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Card><CardContent className="pt-6"><p className="text-xs text-muted-foreground">Casos en la selección</p><p className="text-2xl font-bold">{loading ? 'Cargando…' : metricCount(data.total)}</p></CardContent></Card>
              <Card><CardContent className="pt-6"><p className="text-xs text-muted-foreground">Conversión en la selección</p><p className="text-2xl font-bold">{loading ? 'Cargando…' : typeof data.total === 'number' && data.total > 0 ? metricPercent(data.conversion_rate, true) : 'No disponible'}</p></CardContent></Card>
              <Card><CardContent className="pt-6"><p className="text-xs text-muted-foreground">Primera respuesta promedio</p><p className="text-2xl font-bold">{loading ? 'Cargando…' : typeof data.avg_first_response_seconds === 'number' && Number.isFinite(data.avg_first_response_seconds) && data.avg_first_response_seconds >= 0 ? `${Math.round(data.avg_first_response_seconds)} s` : 'No disponible'}</p></CardContent></Card>
            </div>
          </div>
          <details className="rounded-lg border p-4">
            <summary className="cursor-pointer text-sm font-medium">Resumen comercial de toda la plataforma</summary>
            <p className="my-3 text-xs text-muted-foreground">Datos globales de los últimos {sinceDays} días. El filtro de organización del listado no se aplica a este resumen.</p>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div><dt className="text-xs text-muted-foreground">Casos globales</dt><dd>{loading ? 'Cargando…' : metricCount(strategicOverview?.totals?.total_leads)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Casos abiertos globales</dt><dd>{loading ? 'Cargando…' : metricCount(strategicOverview?.totals?.open_leads)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">SLA vencido global</dt><dd>{loading ? 'Cargando…' : metricCount(strategicOverview?.totals?.sla_breached)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Tasa de ganados global</dt><dd>{loading ? 'Cargando…' : typeof strategicOverview?.totals?.total_leads === 'number' && strategicOverview.totals.total_leads > 0 ? metricPercent(strategicOverview?.totals?.win_rate) : 'No disponible'}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Sesiones en tiempo real</dt><dd>{loading ? 'Cargando…' : metricCount(realtimeAi?.active_sessions)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Cobertura de asignación</dt><dd>{loading ? 'Cargando…' : metricPercent(realtimeAi?.coverage_ratio, true)}</dd></div>
            </dl>
          </details>

          <Card>
            <CardHeader>
              <CardTitle>Interacciones (lead_score desc)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {filteredInteractions.map((entry, i) => (
                <div
                  key={`int-${i}`}
                  className="rounded border px-3 py-2 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <p className="font-medium">{entry.lead_name || "Lead"}</p>
                    {entry.sla_breached ? (
                      <Badge variant="destructive">SLA</Badge>
                    ) : null}
                  </div>
                  <p
                    className="text-xs text-muted-foreground"
                    title={`urgencia: ${entry.urgency_score ?? "—"} · completitud: ${entry.completeness_score ?? "—"} · actividad: ${entry.activity_score ?? "—"}`}
                  >
                    lead_score: {entry.lead_score ?? "—"} · relevance:{" "}
                    {entry.relevance_score ?? "—"}
                  </p>
                  {entry.last_message ? (
                    <p className="text-xs mt-1">{entry.last_message}</p>
                  ) : null}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Cola de calidad de catálogo</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="p-2">Tenant</th>
                    <th className="p-2">Producto</th>
                    <th className="p-2">Confidence</th>
                    <th className="p-2">Issues</th>
                    <th className="p-2">Review</th>
                    <th className="p-2">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {catalogQuality.map((item, idx) => {
                    const c = item.confidence_score;
                    const status =
                      item.review_required ||
                      (typeof c === "number" && c < 0.65)
                        ? { label: "Crítico", cls: "bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-200" }
                        : typeof c === "number" && c < 0.85
                          ? {
                              label: "Revisar",
                              cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-200",
                            }
                          : typeof c === "number" &&
                              c >= 0.85 &&
                              Array.isArray(item.quality_issues) &&
                              item.quality_issues.length
                            ? {
                                label: "Observación",
                                cls: "bg-blue-100 text-blue-700 dark:bg-blue-500/10 dark:text-blue-200",
                              }
                            : {
                                label: "OK",
                                cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-200",
                              };
                    return (
                      <tr key={`q-${idx}`} className="border-b">
                        <td className="p-2">{item.tenant_slug || "—"}</td>
                        <td className="p-2">{item.product_name || "—"}</td>
                        <td className="p-2">
                          {typeof c === "number"
                            ? `${(c * 100).toFixed(0)}%`
                            : "—"}
                        </td>
                        <td className="p-2">
                          {Array.isArray(item.quality_issues) &&
                          item.quality_issues.length
                            ? item.quality_issues.join(", ")
                            : "—"}
                        </td>
                        <td className="p-2">
                          {item.review_required ? (
                            <Badge variant="destructive">Requerida</Badge>
                          ) : (
                            <Badge variant="outline">No</Badge>
                          )}
                        </td>
                        <td className="p-2">
                          <span
                            className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold ${status.cls}`}
                          >
                            {status.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Mapa de calor estratégico (CEO)</CardTitle>
              <CardDescription>
                Filtros por categoría/zona/tipo con top categorías y zonas.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <input
                  className="h-9 rounded border px-3 text-sm"
                  placeholder="Filtrar categoría"
                  value={heatmapCategoryFilter}
                  onChange={(e) => setHeatmapCategoryFilter(e.target.value)}
                />
                <input
                  className="h-9 rounded border px-3 text-sm"
                  placeholder="Filtrar zona"
                  value={heatmapZoneFilter}
                  onChange={(e) => setHeatmapZoneFilter(e.target.value)}
                />
                <input
                  className="h-9 rounded border px-3 text-sm"
                  placeholder="Filtrar tipo"
                  value={heatmapTypeFilter}
                  onChange={(e) => setHeatmapTypeFilter(e.target.value)}
                />
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                    Top categorías
                  </p>
                  <div className="space-y-1">
                    {(heatmapData?.top_categories || []).map(
                      (c: any, idx: number) => (
                        <button
                          key={`cat-${idx}`}
                          className="flex w-full items-center justify-between rounded border px-2 py-1 text-sm"
                          onClick={() =>
                            setHeatmapCategoryFilter(c?.categoria || "")
                          }
                        >
                          <span>{c?.categoria || "—"}</span>
                          <Badge variant="outline">{c?.count ?? 0}</Badge>
                        </button>
                      ),
                    )}
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                    Top zonas
                  </p>
                  <div className="space-y-1">
                    {(heatmapData?.top_zones || []).map(
                      (z: any, idx: number) => (
                        <button
                          key={`zone-${idx}`}
                          className="flex w-full items-center justify-between rounded border px-2 py-1 text-sm"
                          onClick={() => setHeatmapZoneFilter(z?.zona || "")}
                        >
                          <span>{z?.zona || "—"}</span>
                          <Badge variant="outline">{z?.count ?? 0}</Badge>
                        </button>
                      ),
                    )}
                  </div>
                </div>
              </div>
              <div className="rounded border p-3 text-sm text-muted-foreground">
                Points visibles:{" "}
                {
                  (heatmapData?.heatmap_points || []).filter(
                    (p: any) =>
                      (!heatmapCategoryFilter ||
                        (p?.categoria || "")
                          .toLowerCase()
                          .includes(heatmapCategoryFilter.toLowerCase())) &&
                      (!heatmapZoneFilter ||
                        (p?.zona || "")
                          .toLowerCase()
                          .includes(heatmapZoneFilter.toLowerCase())) &&
                      (!heatmapTypeFilter ||
                        (p?.tipo || "")
                          .toLowerCase()
                          .includes(heatmapTypeFilter.toLowerCase())),
                  ).length
                }
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Leads</CardTitle>
              <CardDescription>
                {filteredItems.length} resultados visibles
                {leadSearch.trim() ? ` para “${leadSearch.trim()}”` : ""}.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 overflow-x-auto">
              <div className="flex flex-wrap gap-2">
                <select
                  className="h-9 rounded border px-2 text-sm"
                  value={bulkStage}
                  onChange={(e) => setBulkStage(e.target.value as LeadStage)}
                >
                  {STAGES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  onClick={handleBulkStageUpdate}
                  disabled={!selectedFilteredLeadCount}
                >
                  Mover {selectedFilteredLeadCount || 0}
                </Button>
                {!selectedFilteredLeadCount ? (
                  <span className="text-xs text-muted-foreground">
                    Selecciona leads visibles para aplicar bulk stage.
                  </span>
                ) : null}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleRunPlaybook(true)}
                >
                  Playbook preview
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleRunPlaybook(false)}
                >
                  Playbook ejecutar
                </Button>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="p-2">Sel</th>
                    <th className="p-2">Lead</th>
                    <th className="p-2">Tenant</th>
                    <th className="p-2">Stage</th>
                    <th className="p-2">Contacto</th>
                    <th className="p-2">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((item) => {
                    const name =
                      normalizeLeadField(item, "nombre", "name") ||
                      "Sin nombre";
                    const phone = normalizeLeadField(item, "telefono", "phone");
                    const email = normalizeLeadField(item, "email");
                    const mins = minutesSince(item.created_at);
                    return (
                      <tr key={leadKey(item)} className="border-b align-top">
                        <td className="p-2">
                          <input
                            type="checkbox"
                            checked={selectedLeadKeys.includes(leadKey(item))}
                            onChange={() => handleToggleLeadSelection(item)}
                          />
                        </td>
                        <td className="p-2">
                          <div className="space-y-1">
                            <div className="font-medium">{name}</div>
                            <div className="flex flex-wrap gap-1 text-xs text-muted-foreground">
                              <Badge variant="outline">
                                {normalizeLeadField(item, "ticket_type") ||
                                  "municipio"}
                              </Badge>
                              {getLeadSourceLabel(item) ? (
                                <Badge variant="secondary">
                                  {getLeadSourceLabel(item)}
                                </Badge>
                              ) : null}
                              {getLeadOrderId(item) ? (
                                <Badge variant="outline">
                                  Pedido {getLeadOrderId(item)}
                                </Badge>
                              ) : null}
                              {item.nro_ticket || item.ticket_id ? (
                                <Badge variant="outline">
                                  #
                                  {normalizeLeadField(
                                    item,
                                    "nro_ticket",
                                    "ticket_id",
                                  )}
                                </Badge>
                              ) : null}
                              {typeof item.relevance_score === "number" ? (
                                <Badge variant="outline">
                                  score {item.relevance_score}
                                </Badge>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="p-2">
                          <div className="space-y-1">
                            <div>
                              {normalizeLeadField(item, "tenant_slug") || "—"}
                            </div>
                            {typeof mins === "number" ? (
                              <div className="text-xs text-muted-foreground">
                                hace {mins} min
                              </div>
                            ) : null}
                          </div>
                        </td>
                        <td className="p-2">
                          <div className="space-y-2">
                            <Badge
                              variant={getStageBadgeVariant(
                                normalizeLeadField(item, "stage") || "nuevo",
                              )}
                              className="capitalize"
                            >
                              {normalizeStageLabel(
                                normalizeLeadField(item, "stage") || "nuevo",
                              )}
                            </Badge>
                            <select
                              className="h-8 rounded border px-2 text-xs"
                              value={
                                normalizeLeadField(item, "stage") || "nuevo"
                              }
                              onChange={(e) =>
                                handleStageChange(item, e.target.value)
                              }
                            >
                              {STAGES.map((s) => (
                                <option key={`${leadKey(item)}-${s}`} value={s}>
                                  {normalizeStageLabel(s)}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="p-2">
                          <div className="space-y-2">
                            <div className="text-sm">
                              {email || phone || "—"}
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {phone ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openWhatsApp(phone)}
                                >
                                  <MessageCircle className="mr-2 h-4 w-4" />
                                  WhatsApp
                                </Button>
                              ) : null}
                              {phone ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    navigator.clipboard
                                      .writeText(phone)
                                      .then(() =>
                                        toast.success("Teléfono copiado"),
                                      )
                                  }
                                >
                                  <Phone className="mr-2 h-4 w-4" />
                                  Copiar tel.
                                </Button>
                              ) : null}
                              {email ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    window.open(
                                      `mailto:${email}`,
                                      "_blank",
                                      "noopener,noreferrer",
                                    )
                                  }
                                >
                                  <Mail className="mr-2 h-4 w-4" />
                                  Email
                                </Button>
                              ) : null}
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  navigator.clipboard
                                    .writeText(
                                      [email, phone]
                                        .filter(Boolean)
                                        .join(" | "),
                                    )
                                    .then(() => toast.success("Datos copiados"))
                                }
                              >
                                <Copy className="mr-2 h-4 w-4" />
                                Copiar ficha
                              </Button>
                            </div>
                            {(assigneeSuggestions[leadKey(item)] || [])
                              .length ? (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {assigneeSuggestions[leadKey(item)].map(
                                  (s: any, idx: number) => (
                                    <span
                                      key={`asg-${idx}`}
                                      className="inline-flex rounded border px-1.5 py-0.5 text-[10px]"
                                    >
                                      {s?.name || s?.nombre || "responsable"} (
                                      {s?.score ?? "—"})
                                    </span>
                                  ),
                                )}
                              </div>
                            ) : null}
                          </div>
                        </td>
                        <td className="p-2">
                          <div className="flex flex-wrap gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenTimeline(item)}
                            >
                              Timeline
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenTenantCase(item)}
                              disabled={!buildTenantCasePath(item)}
                            >
                              Abrir caso
                            </Button>
                            {buildTenantOrderPath(item) ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenTenantOrder(item)}
                              >
                                Abrir pedido
                              </Button>
                            ) : null}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleSuggestAssignee(item)}
                            >
                              Sugerir responsable
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Timeline de lead</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {selectedTimelineLead ? (
                <p className="text-xs text-muted-foreground">
                  {normalizeLeadField(selectedTimelineLead, "nombre", "name")}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Elegí un lead para ver timeline.
                </p>
              )}
              <div className="flex gap-2">
                <input
                  className="h-9 flex-1 rounded border px-3 text-sm"
                  value={timelineNote}
                  onChange={(e) => setTimelineNote(e.target.value)}
                  placeholder="Agregar nota"
                />
                <Button size="sm" onClick={handleAddTimelineNote}>
                  Guardar
                </Button>
              </div>
              {timelineEvents.map((evt, idx) => (
                <div
                  key={`t-${idx}`}
                  className="rounded border px-3 py-2 text-sm"
                >
                  <p className="font-medium">
                    {evt.event_type || "evento"}{" "}
                    {evt.stage ? `· ${evt.stage}` : ""}
                  </p>
                  {evt.note ? <p className="text-xs">{evt.note}</p> : null}
                  {evt.created_at ? (
                    <p className="text-[11px] text-muted-foreground">
                      {evt.created_at}
                    </p>
                  ) : null}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Resultado playbook</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {playbookPreview.map((item, idx) => (
                <div
                  key={`pb-${idx}`}
                  className="rounded border px-3 py-2 text-sm"
                >
                  <p className="font-medium">Ticket #{item.ticket_id || "—"}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {(item.actions || []).map((a: any, i: number) => (
                      <span
                        key={`a-${i}`}
                        className="inline-flex rounded border px-2 py-0.5 text-xs"
                      >
                        {a.channel || "canal"} · {a.status || "pending"}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Casos de la organización</CardTitle>
              <CardDescription>
                Revisá la organización y los casos antes de actualizar su etapa.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <input
                  className="h-9 rounded border px-3 text-sm"
                  placeholder="tenant slug"
                  value={tenantBoardSlug}
                  onChange={(e) => { currentTenantBoardSlug.current = e.target.value; retireTenantBoard(); setTenantBoardSlug(e.target.value); }}
                />
                <select
                  className="h-9 rounded border px-2 text-sm"
                  value={tenantStageFilter}
                  onChange={(e) => { retireTenantBoard(); setTenantStageFilter(e.target.value); }}
                >
                  <option value="">todas etapas</option>
                  {STAGES.map((s) => (
                    <option key={`tenant-stage-${s}`} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <Button size="sm" disabled={tenantBoardLoading || tenantBulkLoading || !normalizeBoardTenantSlug(tenantBoardSlug)} onClick={() => void fetchTenantLeads()}>
                  Cargar casos
                </Button>
              </div>
              {tenantBoardLoading ? <p role="status">Verificando casos de esta organización…</p> : tenantBoardError ? <p role="alert">{tenantBoardError}</p> : loadedBoard ? <p>Casos verificados de {loadedBoard.slug}.</p> : <p>Cargá la organización para verificar sus casos antes de operar.</p>}
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={balanceLoadEnabled}
                    onChange={(e) => setBalanceLoadEnabled(e.target.checked)}
                  />{" "}
                  Balancear carga
                </label>
                <input
                  className="h-9 rounded border px-3 text-sm"
                  placeholder="permiso requerido (opcional)"
                  value={requiredPermission}
                  onChange={(e) => setRequiredPermission(e.target.value)}
                />
                <select
                  className="h-9 rounded border px-2 text-sm"
                  value={tenantBulkStage}
                  onChange={(e) =>
                    setTenantBulkStage(e.target.value as LeadStage)
                  }
                >
                  {STAGES.map((s) => (
                    <option key={`tenant-bulk-${s}`} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleTenantBulkStage}
                  disabled={!loadedBoard || tenantBoardLoading || tenantBulkLoading || !tenantSelectedLeadKeys.length}
                >
                  Actualizar etapa
                </Button>
              </div>

              <div className="rounded border p-3">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Bell className="h-4 w-4" /> Notificaciones admin
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      className="h-8 w-20 rounded border px-2 text-xs"
                      type="number"
                      value={unreadSinceMinutes}
                      onChange={(e) =>
                        setUnreadSinceMinutes(Number(e.target.value) || 60)
                      }
                    />
                    <Badge
                      variant={
                        Number(unreadSummary?.total_tickets_with_unread || 0) >
                        0
                          ? "destructive"
                          : "outline"
                      }
                    >
                      {unreadSummary?.total_tickets_with_unread || 0}
                    </Badge>
                  </div>
                </div>
                <div className="space-y-1 text-xs">
                  {(unreadSummary?.items || [])
                    .slice(0, 8)
                    .map((item: any, idx: number) => (
                      <div
                        key={`unread-${idx}`}
                        className="flex items-center justify-between gap-2 rounded border px-2 py-1"
                      >
                        <span>
                          {item?.ticket_type || "ticket"} #
                          {item?.ticket_id || "—"}
                        </span>
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          <span className="text-muted-foreground">
                            {item?.unread_count || 0} · {item?.last_message_at || "—"}
                          </span>
                          {Number(item?.collaboration_state?.active_viewers_count || 0) > 0 ? (
                            <Badge variant="outline">
                              {Number(item?.collaboration_state?.active_viewers_count || 0)} activos
                            </Badge>
                          ) : null}
                          {Number(item?.collaboration_state?.unread_viewer_count || 0) > 0 ? (
                            <Badge variant="destructive">
                              {Number(item?.collaboration_state?.unread_viewer_count || 0)} unread viewers
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  {!(unreadSummary?.items || []).length ? (
                    <p className="text-muted-foreground">
                      Sin tickets con mensajes no-admin.
                    </p>
                  ) : null}
                </div>
              </div>

              <ZonaDesplazable className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="p-2">Sel</th>
                      <th className="p-2">Lead</th>
                      <th className="p-2">Etapa</th>
                      <th className="p-2">Timeline</th>
                      <th className="p-2">Delegación</th>
                      <th className="p-2">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tenantLeads.map((lead, idx) => (
                      <tr key={`tenant-lead-${idx}`} className="border-b">
                        <td className="p-2">
                          <input
                            type="checkbox"
                            disabled={tenantBoardLoading || tenantBulkLoading}
                            checked={tenantSelectedLeadKeys.includes(
                              leadKey(lead),
                            )}
                            onChange={() =>
                              setTenantSelectedLeadKeys((prev) =>
                                prev.includes(leadKey(lead))
                                  ? prev.filter((k) => k !== leadKey(lead))
                                  : [...prev, leadKey(lead)],
                              )
                            }
                          />
                        </td>
                        <td className="p-2">
                          <div className="space-y-1">
                            <div>
                              {normalizeLeadField(lead, "nombre", "name") ||
                                "Sin nombre"}{" "}
                              #{lead.nro_ticket || lead.ticket_id || "—"}
                            </div>
                            <div className="flex flex-wrap gap-1">
                              <Badge variant="outline">
                                {normalizeLeadField(lead, "ticket_type") || "ticket"}
                              </Badge>
                              {getLeadSourceLabel(lead) ? (
                                <Badge variant="secondary">
                                  {getLeadSourceLabel(lead)}
                                </Badge>
                              ) : null}
                              {getLeadOrderId(lead) ? (
                                <Badge variant="outline">
                                  Pedido {getLeadOrderId(lead)}
                                </Badge>
                              ) : null}
                            </div>
                            {(Number(lead?.collaboration_state?.active_viewers_count || 0) > 0 ||
                              Number(lead?.collaboration_state?.unread_viewer_count || 0) > 0) ? (
                              <div className="flex flex-wrap gap-1">
                                {Number(lead?.collaboration_state?.active_viewers_count || 0) > 0 ? (
                                  <Badge variant="outline">
                                    {Number(lead?.collaboration_state?.active_viewers_count || 0)} activos
                                  </Badge>
                                ) : null}
                                {Number(lead?.collaboration_state?.unread_viewer_count || 0) > 0 ? (
                                  <Badge variant="destructive">
                                    {Number(lead?.collaboration_state?.unread_viewer_count || 0)} unread viewers
                                  </Badge>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        </td>
                        <td className="p-2">
                          {normalizeLeadField(lead, "stage") || "nuevo"}
                          {lead?.assigned_employee_workload_open_tickets !==
                          undefined ? (
                            <Badge variant="outline" className="ml-2">
                              carga{" "}
                              {lead.assigned_employee_workload_open_tickets}
                            </Badge>
                          ) : null}
                        </td>
                        <td className="p-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenTimeline(lead)}
                          >
                            Abrir
                          </Button>
                        </td>
                        <td className="p-2">
                          <LeadAutoAssignmentButton
                            lead={lead}
                            tenantSlug={loadedBoard?.slug || ""}
                            routingSnapshot={tenantAssignmentRouting}
                            requiredPermission={requiredPermission}
                            onConfirmed={() => { if (loadedBoard && isCurrentBoard(loadedBoard)) return fetchTenantLeads(loadedBoard.slug); }}
                          />
                        </td>
                        <td className="p-2">
                          <div className="flex flex-wrap gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenTenantCase(lead)}
                              disabled={!buildTenantCasePath(lead)}
                            >
                              Abrir caso
                            </Button>
                            {buildTenantOrderPath(lead) ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenTenantOrder(lead)}
                              >
                                Abrir pedido
                              </Button>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                Sin pedido vinculado
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ZonaDesplazable>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Encuestas del tenant</CardTitle>
              <CardDescription>
                Resumen operativo con cantidad de respuestas.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {tenantEncuestas.length ? (
                tenantEncuestas.map((item, idx) => (
                  <div
                    key={`tenant-survey-${idx}`}
                    className="flex items-center justify-between rounded border px-3 py-2"
                  >
                    <span>
                      {item?.name || item?.encuesta || `Encuesta ${idx + 1}`}
                    </span>
                    <Badge variant="outline">
                      {item?.responses ?? item?.count ?? 0} respuestas
                    </Badge>
                  </div>
                ))
              ) : (
                <p className="text-muted-foreground">
                  Cargá un tenant para ver encuestas.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Encuestas por tenant (global)</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="p-2">Tenant</th>
                    <th className="p-2">Encuesta</th>
                    <th className="p-2">Respuestas</th>
                  </tr>
                </thead>
                <tbody>
                  {globalEncuestas
                    .slice()
                    .sort((a, b) => (b?.responses || 0) - (a?.responses || 0))
                    .map((item, idx) => (
                      <tr key={`global-survey-${idx}`} className="border-b">
                        <td className="p-2">{item?.tenant_slug || "—"}</td>
                        <td className="p-2">
                          {item?.name || item?.encuesta || "—"}
                        </td>
                        <td className="p-2">
                          {item?.responses ?? item?.count ?? 0}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Carga de empleados (tenant)</CardTitle>
              <CardDescription>
                Open tickets por empleado para balanceo operativo.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="p-2">Empleado</th>
                    <th className="p-2">Categorías</th>
                    <th className="p-2">Zonas</th>
                    <th className="p-2">Carga abierta</th>
                  </tr>
                </thead>
                <tbody>
                  {employeeWorkload.map((emp, idx) => (
                    <tr key={`workload-${idx}`} className="border-b">
                      <td className="p-2">{emp?.name || emp?.nombre || "—"}</td>
                      <td className="p-2">
                        {Array.isArray(emp?.categorias)
                          ? emp.categorias.join(", ")
                          : "—"}
                      </td>
                      <td className="p-2">
                        {Array.isArray(emp?.zonas) ? emp.zonas.join(", ") : "—"}
                      </td>
                      <td className="p-2">
                        <Badge variant="outline">
                          {emp?.workload_open_tickets ?? 0}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Evaluación operativa por organización</CardTitle>
              <CardDescription>
                Índice operativo en escala de 0 a 100. No representa disponibilidad del servicio.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="p-2">Tenant</th>
                    <th className="p-2">Índice operativo</th>
                    <th className="p-2">Win rate</th>
                    <th className="p-2">SLA breached</th>
                    <th className="p-2">Encuestas</th>
                  </tr>
                </thead>
                <tbody>
                  {tenantHealth
                    .slice()
                    .sort(
                      (a, b) => (b?.health_score || 0) - (a?.health_score || 0),
                    )
                    .map((row, idx) => (
                      <tr key={`health-${idx}`} className="border-b">
                        <td className="p-2">{row?.tenant_slug || "—"}</td>
                        <td className="p-2">
                          <span
                            className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold ${typeof row?.health_score !== 'number' ? 'bg-muted text-muted-foreground' : row.health_score >= 80 ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-200" : row.health_score >= 60 ? "bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-200" : "bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-200"}`}
                          >
                            {metricScore(row?.health_score)}
                          </span>
                        </td>
                        <td className="p-2">
                          {metricPercent(row?.win_rate)}
                        </td>
                        <td className="p-2">{metricCount(row?.sla_breached)}</td>
                        <td className="p-2">{metricCount(row?.survey_responses)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Editor scope de empleado</CardTitle>
              <CardDescription>
                Chips CSV: categorías, zonas y permisos por rol.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <input
                className="h-9 w-full rounded border px-3 text-sm"
                placeholder="user_id"
                value={employeeScopeUserId}
                onChange={(e) => setEmployeeScopeUserId(e.target.value)}
              />
              <input
                className="h-9 w-full rounded border px-3 text-sm"
                placeholder="categorías (coma separadas)"
                value={employeeCategorias}
                onChange={(e) => setEmployeeCategorias(e.target.value)}
              />
              <input
                className="h-9 w-full rounded border px-3 text-sm"
                placeholder="zonas (coma separadas)"
                value={employeeZonas}
                onChange={(e) => setEmployeeZonas(e.target.value)}
              />
              <input
                className="h-9 w-full rounded border px-3 text-sm"
                placeholder="permisos (coma separadas)"
                value={employeePermisos}
                onChange={(e) => setEmployeePermisos(e.target.value)}
              />
              <Button size="sm" onClick={handleUpdateEmployeeScope}>
                Guardar scope
              </Button>
            </CardContent>
          </Card>
        </CardContent>
      </Card>
    </section>
  );
};

export default SuperadminLeadsPipeline;
