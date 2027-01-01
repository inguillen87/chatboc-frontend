import { TicketInboxPage } from "@/components/tickets/inbox/TicketInboxPage";
import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Database,
  ImageOff,
  Inbox,
  MailCheck,
  Layers3,
  MapPinned,
  MessageSquare,
  RefreshCw,
  School,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";

import {
  getTenantOpsQaPlaybookV2,
  getTenantAdminExperienceV2,
  normalizeOmnichannelInboxItemV2,
  runTenantOpsQaCheckV2,
  type OmnichannelInboxItem,
  type ProductionSmokeE2EFlow,
  type ProductionSmokeE2EReadiness,
  type TenantAdminExperienceV2,
  type TenantOpsQaExecutionV2,
  type TenantOpsQaPlaybookV2,
} from "@/api/v2/saas";
import CatalogQualityCommandCenter from "@/components/admin/CatalogQualityCommandCenter";
import EmployeeRoutingMatrix from "@/components/admin/EmployeeRoutingMatrix";
import WhatsappOperationsHub from "@/components/admin/WhatsappOperationsHub";
import { TicketConversationPane } from "@/components/tickets/inbox/TicketConversationPane";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useTenant } from "@/context/TenantContext";
import { useUser } from "@/hooks/useUser";
import { ApiError, getErrorMessage } from "@/utils/api";
import { hasRequiredRole } from "@/utils/roles";

type AnyRecord = Record<string, any>;

const MODULE_ICONS: Record<string, React.ElementType> = {
  profile: Building2,
  inbox: Inbox,
  analytics: Activity,
  surveys_votings: MessageSquare,
  employees: Users,
  marketplace: Store,
  transactions: CreditCard,
  widget_whatsapp: Layers3,
  education: School,
};

const USER_PORTAL_MODULE_IDS = new Set([
  "portal",
  "portal_user",
  "portal_usuario",
  "portal_cliente",
  "portal_vecino",
  "user-portal",
  "user_portal",
  "client-portal",
  "client_portal",
  "customer-portal",
  "customer_portal",
  "neighbor-portal",
  "neighbor_portal",
]);

const isRecord = (value: unknown): value is AnyRecord =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const asArray = (value: unknown): AnyRecord[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

const asString = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  return "";
};

const asStringList = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.map(asString).map((item) => item.trim()).filter(Boolean);
  }
  if (isRecord(value)) {
    return Object.keys(value).filter(Boolean);
  }
  const single = asString(value).trim();
  return single ? [single] : [];
};

const first = (record: AnyRecord | undefined | null, keys: string[]) => {
  if (!record) return undefined;
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) return record[key];
  }
  return undefined;
};

const asNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const formatNumber = (value: unknown) => {
  const numeric = asNumber(value);
  return numeric === null ? "—" : numeric.toLocaleString("es-AR");
};

const formatScore = (value: unknown) => {
  const numeric = asNumber(value);
  if (numeric === null) return "—";
  const normalized = numeric > 1 ? numeric : numeric * 100;
  return `${Math.round(normalized)}%`;
};

const StatePill = ({
  value,
  tone = "neutral",
}: {
  value: React.ReactNode;
  tone?: "ready" | "warning" | "danger" | "neutral";
}) => {
  const classes = {
    ready: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-400/30 dark:text-emerald-200",
    warning: "border-amber-200 bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-200",
    danger: "border-red-200 bg-red-50 text-red-700 dark:bg-red-500/10 dark:border-red-400/30 dark:text-red-200",
    neutral: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200",
  } as const;
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${classes[tone]}`}>
      {value}
    </span>
  );
};

const MetricCard = ({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  icon: React.ElementType;
}) => (
  <div className="rounded-2xl border border-border/60 bg-background/80 p-4 shadow-sm">
    <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
      <Icon className="h-4 w-4" />
    </div>
    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
    <p className="mt-2 text-2xl font-black tracking-tight text-foreground">{value}</p>
    {detail ? <p className="mt-1 text-xs text-muted-foreground">{detail}</p> : null}
  </div>
);

const EmptyPanel = ({ label }: { label: string }) => (
  <div className="rounded-2xl border border-dashed border-border/70 bg-muted/20 p-5 text-sm text-muted-foreground">
    {label}
  </div>
);

const readLeadLabel = (lead: AnyRecord, index: number) => {
  const contact = isRecord(lead.contact) ? lead.contact : {};
  return String(
    first(contact, ["name", "nombre", "email", "phone", "telefono"]) ||
      first(lead, ["contact_name", "name", "nombre", "intent", "ticket_id", "id"]) ||
      `Lead ${index + 1}`,
  );
};

const readLeadTicket = (lead: AnyRecord | null): OmnichannelInboxItem | null =>
  lead ? normalizeOmnichannelInboxItemV2(lead) : null;

const renderRecordValue = (value: unknown) => {
  if (value === undefined || value === null || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

const cleanOperationalError = (error: unknown) => {
  const message = getErrorMessage(error, "No se pudo cargar el perfil operativo del tenant.");
  const cleanMessage = /<html|<body|internal server error/i.test(message)
    ? "El perfil operativo del tenant no pudo cargarse desde el servidor."
    : message;
  const requestId = error instanceof ApiError ? error.requestId : undefined;
  return requestId ? `${cleanMessage} Request ID: ${requestId}` : cleanMessage;
};

export default function TenantAdminOperatingSystem({ tenantSlug }: { tenantSlug?: string | null }) {
  const { currentSlug } = useTenant();
  const { user } = useUser();
  const effectiveSlug = tenantSlug || currentSlug;
  const canManageWhatsappFlows = hasRequiredRole(user?.rol, ["tenant_admin", "superadmin"]);
  const [bundle, setBundle] = useState<TenantAdminExperienceV2 | null>(null);
  const [opsQa, setOpsQa] = useState<TenantOpsQaPlaybookV2 | null>(null);
  const [opsQaError, setOpsQaError] = useState<string | null>(null);
  const [runningOpsQaCheck, setRunningOpsQaCheck] = useState<string | null>(null);
  const [opsQaResults, setOpsQaResults] = useState<Record<string, TenantOpsQaExecutionV2>>({});
  const [activeModule, setActiveModule] = useState<string>("summary");
  const [selectedLead, setSelectedLead] = useState<AnyRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBundle = async () => {
    setLoading(true);
    setError(null);
    try {
      const [adminResult, qaResult] = await Promise.allSettled([
        getTenantAdminExperienceV2(effectiveSlug),
        getTenantOpsQaPlaybookV2(effectiveSlug),
      ]);
      if (adminResult.status === "rejected") {
        throw adminResult.reason;
      }
      setBundle(adminResult.value);
      if (qaResult.status === "fulfilled") {
        setOpsQa(qaResult.value);
        setOpsQaError(null);
      } else {
        setOpsQa(null);
        setOpsQaError(cleanOperationalError(qaResult.reason));
      }
    } catch (err) {
      setError(cleanOperationalError(err));
      setBundle(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBundle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveSlug]);

  const runOpsQaCheck = async (checkId: string) => {
    setRunningOpsQaCheck(checkId);
    try {
      const result = await runTenantOpsQaCheckV2(effectiveSlug, checkId);
      setOpsQaResults((current) => ({ ...current, [checkId]: result }));
      setOpsQaError(null);
    } catch (err) {
      setOpsQaError(cleanOperationalError(err));
    } finally {
      setRunningOpsQaCheck(null);
    }
  };

  const tenant = bundle?.tenant ?? {};
  const profile = bundle?.profile ?? {};
  const readiness = isRecord(profile.readiness) ? profile.readiness : {};
  const operations = bundle?.operations ?? {};
  const dashboard = isRecord(operations.dashboard) ? operations.dashboard : {};
  const freshness = isRecord(operations.freshness) ? operations.freshness : {};
  const dashboardSummary = isRecord(dashboard.summary) ? dashboard.summary : {};
  const marketplace = bundle?.marketplace ?? {};
  const marketplaceSummary = isRecord(first(marketplace, ["summary", "image_summary", "media_summary"]))
    ? (first(marketplace, ["summary", "image_summary", "media_summary"]) as AnyRecord)
    : {};
  const surveys = bundle?.surveys_votings ?? {};
  const surveySummary = isRecord(first(surveys, ["summary", "metrics"])) ? (first(surveys, ["summary", "metrics"]) as AnyRecord) : {};
  const education = bundle?.education ?? {};
  const educationProfile = isRecord(first(education, ["profile", "education_profile"])) ? (first(education, ["profile", "education_profile"]) as AnyRecord) : {};
  const leadCapture = bundle?.lead_capture ?? {};
  const leadItems = asArray(first(leadCapture, ["items", "leads", "tickets"]));
  const visibleLeadItems = leadItems.slice(0, 6);
  const hiddenLeadCount = Math.max(0, leadItems.length - visibleLeadItems.length);
  const whatsappExperience = bundle?.whatsapp_experience ?? null;
  const hasWhatsappExperience = Boolean(
    whatsappExperience || (bundle?.whatsapp && Object.keys(bundle.whatsapp).length > 0),
  );

  const modules = useMemo(() => {
    const backendModules = (bundle?.modules ?? []).filter((module) => {
      const id = String(module.id || "").trim().toLowerCase();
      return !USER_PORTAL_MODULE_IDS.has(id);
    });
    if (backendModules.length) {
      const hasWhatsappModule = backendModules.some((module) =>
        ["widget_whatsapp", "whatsapp", "channels"].includes(String(module.id || "")),
      );
      return hasWhatsappExperience && !hasWhatsappModule
        ? [...backendModules, { id: "widget_whatsapp", label: "Widget/WhatsApp/Voz" }]
        : backendModules;
    }
    if (hasWhatsappExperience) return [{ id: "widget_whatsapp", label: "Widget/WhatsApp/Voz" }];
    return [{ id: "summary", label: "Resumen" }];
  }, [bundle, hasWhatsappExperience]);

  useEffect(() => {
    if (!modules.length) return;
    const selectedStillExists = modules.some((module) => String(module.id || "") === activeModule);
    if (!selectedStillExists) {
      const firstModule = modules[0]?.id;
      setActiveModule(typeof firstModule === "string" ? firstModule : "summary");
    }
  }, [activeModule, modules]);

  const activeModuleConfig = useMemo(
    () => modules.find((module) => String(module.id || "") === activeModule) ?? null,
    [activeModule, modules],
  );
  const selectedLeadTicket = useMemo(() => readLeadTicket(selectedLead), [selectedLead]);
  const selectedLeadTicketId = selectedLeadTicket?.ticket_id || selectedLeadTicket?.id;
  const readinessChecks = isRecord(readiness.checks) ? readiness.checks : {};
  const e2eFlowReadiness = bundle?.e2e_flow_readiness ?? opsQa?.e2e_flow_readiness;
  const freshnessSummary = isRecord(freshness.summary) ? freshness.summary : {};
  const canRenderHeatmap = first(freshnessSummary, ["can_render_heatmap", "heatmap_enabled"]);
  const freshnessStatus = String(freshness.status || first(freshness, ["state", "reason_code"]) || "ready");
  const healthScore = first(bundle?.health, ["score", "health_score"]) ?? first(profile, ["health_score", "score"]);
  const readinessScore = first(readiness, ["score", "readiness_score"]);
  const educationAdminMenu = isRecord(education.admin_menu) ? education.admin_menu : {};
  const educationPanelSections = asArray(first(educationAdminMenu, ["panel_sections", "sections", "items"]));
  const educationMediaInputs = asStringList(
    first(educationProfile, ["media_inputs", "inputs", "supported_media"]) ??
      first(education, ["media_inputs", "supported_media"]),
  );

  if (loading) {
    return (
      <div className="rounded-3xl border border-border/60 bg-background/80 p-8 text-sm text-muted-foreground shadow-sm">
        Cargando sistema operativo del tenant...
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="rounded-3xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:bg-red-500/10 dark:border-red-400/30 dark:text-red-200">
        <div className="flex items-center gap-2 font-semibold">
          <AlertTriangle className="h-4 w-4" />
          {error || "No hay bundle disponible."}
        </div>
        <Button type="button" variant="outline" size="sm" className="mt-4" onClick={loadBundle}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Reintentar
        </Button>
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div className="rounded-[28px] border border-border/60 bg-background/90 p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border bg-primary/10 text-primary">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-black tracking-tight">
                  {String(first(profile, ["display_name", "name", "nombre"]) || first(tenant, ["nombre", "name", "slug"]) || "Tenant")}
                </h1>
                <StatePill value={String(first(tenant, ["vertical", "tipo"]) || "tenant")} />
                <StatePill value={`Plan ${String(first(tenant, ["plan"]) || "—")}`} />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {String(first(bundle.frontend_contract, ["render_as"]) || "tenant_admin_operating_system")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatePill value={`Health ${formatScore(healthScore)}`} tone="ready" />
            <StatePill value={`Readiness ${formatScore(readinessScore)}`} tone="ready" />
            <StatePill
              value={freshnessStatus}
              tone={freshnessStatus === "fresh" || freshnessStatus === "ready" ? "ready" : freshnessStatus === "empty" ? "danger" : "warning"}
            />
          </div>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Tickets abiertos" value={formatNumber(first(dashboardSummary, ["open_tickets", "tickets_open", "open"]))} icon={Inbox} />
        <MetricCard label="Vencidos" value={formatNumber(first(dashboardSummary, ["overdue_tickets", "sla_breached", "breached"]))} icon={ShieldCheck} />
        <MetricCard label="Leads" value={formatNumber(first(leadCapture, ["open_leads", "total", "count"]) ?? leadItems.length)} icon={MessageSquare} />
        <MetricCard label="Sin imagen" value={formatNumber(first(marketplaceSummary, ["missing_images", "products_without_image", "missing"]))} icon={ImageOff} />
      </div>

      <OpsQaCommandCenter
        playbook={opsQa}
        error={opsQaError}
        results={opsQaResults}
        runningCheckId={runningOpsQaCheck}
        onRunCheck={runOpsQaCheck}
      />

      <ConversationalFlowReadinessPanel readiness={e2eFlowReadiness} />

      <div className="grid gap-5 xl:grid-cols-[260px_minmax(0,1fr)]">
        <Card className="h-fit border-border/60">
          <CardHeader>
            <CardTitle className="text-base">Módulos</CardTitle>
            <CardDescription>Menú operativo de la organización.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {modules.map((module, index) => {
              const id = String(module.id || `module_${index + 1}`);
              const Icon = MODULE_ICONS[id] || Database;
              const selected = activeModule === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveModule(id)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-sm transition ${
                    selected ? "border-primary bg-primary/10 text-primary" : "border-border/60 hover:bg-muted/50"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4" />
                    {String(module.label || module.title || id)}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </CardContent>
        </Card>

        <div className="space-y-5">
          {["widget_whatsapp", "whatsapp", "channels"].includes(activeModule) ? (
            <WhatsappOperationsHub
              tenantSlug={effectiveSlug}
              initialExperience={whatsappExperience ?? bundle.whatsapp}
              canManageFlows={canManageWhatsappFlows}
            />
          ) : null}

          {activeModule === "marketplace" ? (
            <CatalogQualityCommandCenter tenantSlug={effectiveSlug} marketplace={marketplace} />
          ) : null}

          {activeModule === "employees" ? (
            <EmployeeRoutingMatrix tenantSlug={effectiveSlug} />
          ) : null}

          {activeModule === "transactions" ? (
            <TransactionsModulePanel experience={whatsappExperience ?? bundle.whatsapp} />
          ) : null}

          {activeModule === "inbox" ? <TicketInboxPage expectedTenantSlug={effectiveSlug} /> : null}
          {activeModule !== "inbox" && <Card className="border-border/60">
            <CardHeader>
              <CardTitle className="text-base">
                {String(modules.find((item) => item.id === activeModule)?.label || "Resumen operativo")}
              </CardTitle>
              <CardDescription>
                Estados, vistas y acciones se actualizan desde la configuración de la organización.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {activeModuleConfig ? (
                <ModuleContractSummary module={activeModuleConfig} />
              ) : null}
              <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-border/60 p-4">
                <div className="mb-3 flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
                  Readiness
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {Object.entries(readinessChecks).length ? (
                    Object.entries(readinessChecks).map(([key, value]) => (
                      <div key={key} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                        <span>{key.replace(/_/g, " ")}</span>
                        <StatePill value={value ? "OK" : "Pendiente"} tone={value ? "ready" : "warning"} />
                      </div>
                    ))
                  ) : (
                    <EmptyPanel label="Sin checks de readiness en el bundle." />
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-border/60 p-4">
                <div className="mb-3 flex items-center gap-2 font-semibold">
                  <MapPinned className="h-4 w-4 text-primary" />
                  Operaciones
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between rounded-lg border px-3 py-2">
                    <span>Freshness</span>
                    <StatePill value={freshnessStatus} tone={freshnessStatus === "empty" ? "danger" : freshnessStatus === "degraded" ? "warning" : "ready"} />
                  </div>
                  <div className="flex justify-between rounded-lg border px-3 py-2">
                    <span>Heatmap</span>
                    <span>{canRenderHeatmap === false ? "Sin datos" : "Listo"}</span>
                  </div>
                  <div className="flex justify-between rounded-lg border px-3 py-2">
                    <span>Refresh</span>
                    <span>{String(first(bundle.frontend_contract, ["primary_refresh_seconds"]) || 30)}s</span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-border/60 p-4">
                <div className="mb-3 flex items-center gap-2 font-semibold">
                  <Store className="h-4 w-4 text-primary" />
                  Marketplace
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <MetricCard label="Con imagen" value={formatNumber(first(marketplaceSummary, ["with_images", "products_with_image"]))} icon={CheckCircle2} />
                  <MetricCard label="Sin imagen" value={formatNumber(first(marketplaceSummary, ["missing_images", "products_without_image"]))} icon={ImageOff} />
                  <MetricCard label="Bulk" value={first(marketplace, ["media_capabilities", "bulk_import"]) ? "Activo" : "—"} icon={Database} />
                </div>
              </div>

              <div className="rounded-2xl border border-border/60 p-4">
                <div className="mb-3 flex items-center gap-2 font-semibold">
                  <MessageSquare className="h-4 w-4 text-primary" />
                  Encuestas y leads
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <MetricCard label="Respuestas" value={formatNumber(first(surveySummary, ["responses", "survey_responses"]))} icon={MessageSquare} />
                  <MetricCard label="Votos live" value={formatNumber(first(surveySummary, ["votaciones_live", "live_votes"]))} icon={Activity} />
                  <MetricCard label="Leads abiertos" value={formatNumber(first(leadCapture, ["open_leads", "open"]))} icon={Inbox} />
                </div>
              </div>
              </div>
            </CardContent>
          </Card>}

          {activeModule !== "inbox" && leadItems.length ? (
            <Card className="border-border/60">
              <CardHeader className="gap-2 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <MailCheck className="h-4 w-4 text-primary" />
                    Lead capture / Inbox 360
                  </CardTitle>
                  <CardDescription>
                    Drawer operativo con contacto, origen, intención y próximo paso desde lead_capture.items[].
                  </CardDescription>
                </div>
                <StatePill value={`${leadItems.length} items`} tone="ready" />
              </CardHeader>
              <CardContent className="grid gap-2">
                {visibleLeadItems.map((lead, index) => {
                  const contact = isRecord(lead.contact) ? lead.contact : {};
                  const label = readLeadLabel(lead, index);
                  return (
                    <button
                      key={String(first(lead, ["id", "ticket_id"]) || index)}
                      type="button"
                      onClick={() => setSelectedLead(lead)}
                      className="grid gap-3 rounded-[8px] border border-border/60 bg-background p-3 text-left transition hover:border-primary/40 hover:bg-primary/5 md:grid-cols-[1fr_auto]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate font-semibold">{label}</span>
                          <StatePill value={String(first(lead, ["status", "estado"]) || "nuevo")} />
                          {first(lead, ["channel", "canal"]) ? <StatePill value={String(first(lead, ["channel", "canal"]))} /> : null}
                        </div>
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {String(first(contact, ["name", "nombre", "email", "phone"]) || first(lead, ["intent", "next_action"]) || "Sin detalle adicional")}
                        </p>
                      </div>
                      <div className="text-xs font-medium text-primary">
                        Abrir 360
                      </div>
                    </button>
                  );
                })}
                {hiddenLeadCount ? (
                  <div className="rounded-[8px] border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-200">
                    <div className="font-semibold">
                      {hiddenLeadCount} leads ocultos en esta vista compacta.
                    </div>
                    <p className="mt-1 text-xs text-amber-800 dark:text-amber-200">
                      Abrir el pipeline para priorizar por SLA, estado, próximo paso y responsable sin perder casos.
                    </p>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {educationProfile.is_education || educationPanelSections.length || educationMediaInputs.length ? (
            <Card className="border-border/60">
              <CardHeader>
                <CardTitle className="text-base">Educación</CardTitle>
                <CardDescription>Secciones escolares configuradas para este tenant.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {educationMediaInputs.length ? (
                  <div className="rounded-2xl border border-border/60 p-4">
                    <div className="mb-3 text-sm font-semibold">Media inputs</div>
                    <div className="flex flex-wrap gap-2">
                      {educationMediaInputs.map((input) => (
                        <StatePill key={input} value={input} />
                      ))}
                    </div>
                  </div>
                ) : null}
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {educationPanelSections.map((section, index) => (
                    <div key={String(section.id || index)} className="rounded-2xl border p-4">
                      <div className="font-semibold">{String(section.label || section.title || section.id || "Seccion")}</div>
                      <div className="mt-1 text-xs text-muted-foreground">{String(section.route || section.endpoint || section.status || "Disponible en el panel")}</div>
                      <ModuleContractSummary module={section} compact />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      <Sheet open={Boolean(selectedLead)} onOpenChange={(open) => !open && setSelectedLead(null)}>
        <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-[720px]">
          <SheetHeader className="border-b bg-muted/20 p-5 text-left">
            <SheetTitle>Lead 360</SheetTitle>
            <SheetDescription>
              Vista compacta para soporte, ventas o mesa de entrada.
            </SheetDescription>
          </SheetHeader>
          {selectedLead && selectedLeadTicket && selectedLeadTicketId ? (
            <div className="h-[calc(100vh-92px)] min-h-[520px]">
              <TicketConversationPane
                ticketId={String(selectedLeadTicketId)}
                ticket={selectedLeadTicket}
                tenantSlug={effectiveSlug}
                onActionComplete={loadBundle}
              />
            </div>
          ) : selectedLead ? (
            <div className="space-y-4 p-5">
              <div className="rounded-[8px] border bg-background p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Resumen</p>
                <h3 className="mt-2 text-xl font-black tracking-tight">{readLeadLabel(selectedLead, 0)}</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  <StatePill value={String(first(selectedLead, ["status", "estado"]) || "nuevo")} />
                  <StatePill value={String(first(selectedLead, ["channel", "canal"]) || "canal")} />
                  <StatePill value={`Ticket ${String(first(selectedLead, ["ticket_id", "id"]) || "—")}`} />
                </div>
              </div>

              <LeadDetailBlock
                title="Contacto"
                record={isRecord(selectedLead.contact) ? selectedLead.contact : selectedLead}
                keys={["name", "nombre", "email", "phone", "telefono", "whatsapp"]}
              />
              <LeadDetailBlock
                title="Operación"
                record={selectedLead}
                keys={["intent", "next_action", "created_at", "source", "origin"]}
              />

              {isRecord(selectedLead.source_metadata) ? (
                <LeadDetailBlock
                  title="Metadata"
                  record={selectedLead.source_metadata}
                  keys={["origin", "channel", "demo_session_id", "widget_id", "contact_key"]}
                />
              ) : null}
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </section>
  );
}

const LeadDetailBlock = ({
  title,
  record,
  keys,
}: {
  title: string;
  record: AnyRecord;
  keys: string[];
}) => (
  <div className="rounded-[8px] border bg-background p-4">
    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{title}</p>
    <div className="mt-3 space-y-2">
      {keys.map((key) => (
        <div key={key} className="grid grid-cols-[120px_minmax(0,1fr)] gap-3 text-sm">
          <span className="text-muted-foreground">{key.replace(/_/g, " ")}</span>
          <span className="min-w-0 truncate font-medium">{renderRecordValue(record[key])}</span>
        </div>
      ))}
    </div>
  </div>
);

export const TransactionsModulePanel = ({ experience }: { experience?: AnyRecord | null }) => {
  const root = isRecord(experience) ? experience : {};
  const templateBlueprint = isRecord(root.template_blueprint) ? root.template_blueprint : {};
  const templateGroups = isRecord(templateBlueprint.operational_template_groups)
    ? templateBlueprint.operational_template_groups
    : {};
  const financeGroup = isRecord(templateGroups.financial_services) ? templateGroups.financial_services : {};
  const financeTemplates = asArray(financeGroup.items);
  const webviewBlueprint = isRecord(root.webview_blueprint) ? root.webview_blueprint : {};
  const webviewFlows = asArray(webviewBlueprint.flows);
  const financeFlows = webviewFlows.filter((flow) => String(flow.id || "").startsWith("finance_"));
  const qaPlaybook = isRecord(root.qa_playbook) ? root.qa_playbook : {};
  const financeScenarios = asArray(qaPlaybook.scenarios).filter((scenario) =>
    String(scenario.id || "").includes("finance"),
  );
  const financeRuntime = isRecord(root.finance_transactional) ? root.finance_transactional : {};
  const financeSummary = isRecord(financeRuntime.summary) ? financeRuntime.summary : {};
  const financeJourneys = asArray(financeRuntime.journeys);
  const financeCrm = isRecord(financeRuntime.crm_operating_model) ? financeRuntime.crm_operating_model : {};
  const financeQueues = asArray(financeCrm.queues);
  const financeAnalytics = isRecord(financeRuntime.analytics_model) ? financeRuntime.analytics_model : {};
  const financeFunnels = asStringList(financeAnalytics.funnels);
  const financeRiskSignals = asStringList(financeAnalytics.risk_signals);
  const financeSecurity = isRecord(financeRuntime.security_policy) ? financeRuntime.security_policy : {};
  const activationPlan = isRecord(financeRuntime.activation_plan) ? financeRuntime.activation_plan : {};
  const activationCapabilities = asArray(activationPlan.required_capabilities);
  const activationTracks = asArray(activationPlan.launch_tracks);
  const activationNextActions = asArray(activationPlan.next_actions);
  const activationQuestions = asArray(activationPlan.setup_questions);
  const activationState = String(first(activationPlan, ["go_live_state", "status"]) || "sin plan");
  const commerce = isRecord(root.commerce) ? root.commerce : {};
  const checkout = isRecord(commerce.checkout_experience) ? commerce.checkout_experience : {};
  const readyFinanceFlows = financeFlows.filter((flow) => String(flow.status || "").toLowerCase() === "ready").length;
  const flowDataContracts = financeFlows.flatMap((flow) => {
    const meta = isRecord(flow.meta_flow_blueprint) ? flow.meta_flow_blueprint : {};
    return asStringList(meta.data_contract);
  });

  return (
    <Card className="border-border/60">
      <CardHeader className="gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <CreditCard className="h-4 w-4 text-primary" />
            Transacciones in-chat
          </CardTitle>
          <CardDescription>
            Alta digital, KYC, cobranza, pago seguro y firma desde WhatsApp o webview firmado.
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatePill value={checkout.ready ? "Checkout listo" : "Checkout pendiente"} tone={checkout.ready ? "ready" : "warning"} />
          <StatePill value={`${financeFlows.length} webviews`} tone={financeFlows.length ? "ready" : "warning"} />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-4">
          <MetricCard label="Journeys" value={formatNumber(first(financeSummary, ["journeys"]) ?? financeJourneys.length)} icon={Layers3} />
          <MetricCard label="Webviews" value={formatNumber(first(financeSummary, ["webview_flows"]) ?? financeFlows.length)} icon={CreditCard} />
          <MetricCard label="Listos" value={formatNumber(first(financeSummary, ["ready_flows"]) ?? readyFinanceFlows)} icon={CheckCircle2} />
          <MetricCard label="QA" value={formatNumber(first(financeSummary, ["qa_scenarios"]) ?? financeScenarios.length)} icon={ShieldCheck} />
        </div>

        {Object.keys(activationPlan).length ? (
          <div className="rounded-[8px] border border-primary/20 bg-primary/[0.03] p-4">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <h3 className="font-semibold text-foreground">Plan de salida a producción finance</h3>
                <p className="text-xs text-muted-foreground">
                  Checklist operativo para activar pagos, KYC, firma, soporte y cobranzas sin sacar al usuario de WhatsApp.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatePill value={activationState.replace(/_/g, " ")} tone={activationState === "ready" ? "ready" : "warning"} />
                <StatePill value={`${formatNumber(first(activationPlan, ["ready_tracks"]) ?? 0)} tracks listos`} />
                <StatePill value={`${formatNumber(first(activationPlan, ["blocking_count"]) ?? 0)} bloqueos`} tone={(first(activationPlan, ["blocking_count"]) ?? 0) ? "warning" : "ready"} />
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
              <div className="grid gap-3 lg:grid-cols-2">
                {activationTracks.length ? (
                  activationTracks.slice(0, 6).map((track) => {
                    const ready = Boolean(track.ready);
                    const surfaces = asStringList(track.surfaces);
                    const templates = asStringList(track.required_templates);
                    return (
                      <div key={String(track.id)} className="rounded-[8px] border border-border/60 bg-background/90 p-4">
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <StatePill value={ready ? "listo" : "setup"} tone={ready ? "ready" : "warning"} />
                          <StatePill value={String(track.webview_flow || "webview")} />
                        </div>
                        <p className="font-semibold text-foreground">{String(track.label || track.id)}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {surfaces.slice(0, 4).map((surface) => surface.replace(/_/g, " ")).join(" + ") || "Superficie pendiente"}
                        </p>
                        <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">
                          Templates: {templates.slice(0, 3).join(" + ") || "pendientes"}
                        </p>
                      </div>
                    );
                  })
                ) : (
                  <EmptyPanel label="Sin tracks de activación finance en el contrato." />
                )}
              </div>

              <div className="space-y-3">
                <div className="rounded-[8px] border border-border/60 bg-background/90 p-4">
                  <h4 className="text-sm font-semibold text-foreground">Faltantes criticos</h4>
                  <div className="mt-3 space-y-2">
                    {activationNextActions.length ? (
                      activationNextActions.slice(0, 5).map((action) => (
                        <div key={String(action.id)} className="rounded-xl border border-border/60 px-3 py-2 text-sm">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-foreground">{String(action.label || action.id)}</span>
                            <StatePill value={String(action.owner || "ops")} tone={String(action.severity || "") === "ready" ? "ready" : "warning"} />
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">{String(action.action || "Completar configuracion")}</p>
                        </div>
                      ))
                    ) : (
                      <StatePill value="sin bloqueos" tone="ready" />
                    )}
                  </div>
                </div>

                <div className="rounded-[8px] border border-border/60 bg-background/90 p-4">
                  <h4 className="text-sm font-semibold text-foreground">Capacidades requeridas</h4>
                  <div className="mt-3 grid gap-2">
                    {activationCapabilities.slice(0, 6).map((capability) => {
                      const ready = Boolean(capability.ready);
                      return (
                        <div key={String(capability.id)} className="flex items-center justify-between gap-3 rounded-lg bg-muted/30 px-3 py-2 text-xs">
                          <span className="min-w-0 truncate font-medium">{String(capability.label || capability.id)}</span>
                          <StatePill value={ready ? "ok" : "pendiente"} tone={ready ? "ready" : "warning"} />
                        </div>
                      );
                    })}
                    {!activationCapabilities.length ? (
                      <StatePill value="capacidades pendientes" tone="warning" />
                    ) : null}
                  </div>
                </div>

                {activationQuestions.length ? (
                  <div className="rounded-[8px] border border-border/60 bg-background/90 p-4">
                    <h4 className="text-sm font-semibold text-foreground">Onboarding del tenant</h4>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {activationQuestions.map((question) => (
                        <StatePill key={String(question.id)} value={String(question.label || question.id)} />
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        <div className="rounded-[8px] border border-border/60 bg-background/90 p-4">
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h3 className="font-semibold text-foreground">Journeys financieros WhatsApp-first</h3>
              <p className="text-xs text-muted-foreground">
                Alta, KYC, cobranzas, pagos, firma, remesas, seguros y financiación con webview firmado y CRM.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatePill value={financeRuntime.enabled ? "habilitado" : "bloqueado"} tone={financeRuntime.enabled ? "ready" : "warning"} />
              <StatePill value={checkout.ready ? "checkout listo" : "checkout pendiente"} tone={checkout.ready ? "ready" : "warning"} />
            </div>
          </div>
          {financeJourneys.length ? (
            <div className="grid gap-3 lg:grid-cols-2">
              {financeJourneys.map((journey) => {
                const ready = Boolean(journey.ready);
                const templates = asStringList(journey.templates);
                const events = asStringList(journey.analytics_events);
                const segments = asStringList(journey.segments);
                return (
                  <div key={String(journey.id)} className="rounded-[8px] border border-border/60 bg-muted/10 p-4">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <StatePill value={ready ? "ready" : "setup"} tone={ready ? "ready" : "warning"} />
                      <StatePill value={String(journey.webview_flow || "webview")} />
                    </div>
                    <p className="font-semibold text-foreground">{String(journey.label || journey.id)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      CRM: {String(journey.crm_stage || "operacion")} · Evento: {String(journey.success_event || "updated")}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {segments.slice(0, 4).map((segment) => (
                        <StatePill key={segment} value={segment.replace(/_/g, " ")} />
                      ))}
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <ContractLine label="Templates" value={templates.slice(0, 3).join(" + ") || "pendiente"} />
                      <ContractLine label="Eventos" value={events.slice(0, 3).join(" + ") || "pendiente"} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyPanel label="El backend todavía no expuso el runtime finance_transactional para este tenant." />
          )}
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="rounded-2xl border border-border/60 bg-muted/10 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-foreground">Flujos operativos</h3>
                <p className="text-xs text-muted-foreground">Cada flujo debe confirmar por backend antes de cerrar la operación.</p>
              </div>
              <StatePill value="server-to-server" tone="ready" />
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              {financeFlows.length ? (
                financeFlows.map((flow) => {
                  const meta = isRecord(flow.meta_flow_blueprint) ? flow.meta_flow_blueprint : {};
                  const screens = asArray(meta.screens);
                  const confirmations = asStringList(flow.server_confirmation);
                  const status = String(flow.status || "review");
                  return (
                    <div key={String(flow.id)} className="rounded-2xl border border-border/60 bg-background/85 p-4">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <StatePill value={status.replace(/_/g, " ")} tone={status === "ready" ? "ready" : status.includes("blocked") ? "danger" : "warning"} />
                        <StatePill value={String(flow.surface || "webview")} />
                      </div>
                      <p className="font-semibold text-foreground">{String(flow.label || flow.id)}</p>
                      <p className="mt-1 break-all text-xs text-muted-foreground">{String(flow.url_template || "sin URL")}</p>
                      {screens.length ? (
                        <div className="mt-3 grid gap-1">
                          {screens.slice(0, 3).map((screen) => (
                            <div key={String(screen.id)} className="flex items-center justify-between rounded-lg bg-muted/30 px-2 py-1 text-xs">
                              <span className="font-medium">{String(screen.title || screen.id)}</span>
                              <span className="text-muted-foreground">{String(screen.id || "")}</span>
                            </div>
                          ))}
                        </div>
                      ) : null}
                      {confirmations.length ? (
                        <p className="mt-3 text-xs text-muted-foreground">
                          Confirma: {confirmations.slice(0, 3).join(" + ")}
                        </p>
                      ) : null}
                    </div>
                  );
                })
              ) : (
                <EmptyPanel label="El backend todavía no expuso flujos finance para este tenant." />
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-border/60 bg-background/85 p-4">
              <h3 className="font-semibold text-foreground">Plantillas finance</h3>
              <div className="mt-3 space-y-2">
                {financeTemplates.length ? (
                  financeTemplates.slice(0, 8).map((template) => (
                    <div key={String(template.id)} className="rounded-xl border border-border/60 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold">{String(template.id || "template")}</span>
                        <StatePill value={String(first(template, ["stage", "entrypoint"]) || "utility")} />
                      </div>
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {String(first(template, ["friendly_name", "label"]) || first(template, ["twilio_type"]) || "")}
                      </p>
                    </div>
                  ))
                ) : (
                  <EmptyPanel label="Sin grupo financial_services en el contrato." />
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-border/60 bg-background/85 p-4">
              <h3 className="font-semibold text-foreground">Datos auditables</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {flowDataContracts.length ? (
                  Array.from(new Set(flowDataContracts)).slice(0, 8).map((item) => (
                    <StatePill key={item} value={item.replace(/_/g, " ")} />
                  ))
                ) : (
                  <StatePill value="contrato pendiente" tone="warning" />
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-border/60 bg-background/85 p-4">
              <h3 className="font-semibold text-foreground">Colas CRM finance</h3>
              <div className="mt-3 space-y-2">
                {financeQueues.length ? (
                  financeQueues.map((queue) => (
                    <div key={String(queue.id)} className="flex items-center justify-between gap-3 rounded-xl border border-border/60 px-3 py-2 text-sm">
                      <span className="min-w-0 truncate font-medium">{String(queue.label || queue.id)}</span>
                      <StatePill value={`${String(queue.sla_minutes || "SLA")} min`} />
                    </div>
                  ))
                ) : (
                  <EmptyPanel label="Sin colas CRM finance declaradas." />
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-border/60 bg-background/85 p-4">
              <h3 className="font-semibold text-foreground">Analítica y riesgo</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {[...financeFunnels.slice(0, 3), ...financeRiskSignals.slice(0, 3)].map((item) => (
                  <StatePill key={item} value={item.replace(/_/g, " ")} />
                ))}
                {!financeFunnels.length && !financeRiskSignals.length ? (
                  <StatePill value="modelo pendiente" tone="warning" />
                ) : null}
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 dark:bg-emerald-500/10 dark:border-emerald-400/30 dark:text-emerald-200">
              <h3 className="font-semibold">Política de seguridad</h3>
              <div className="mt-3 grid gap-2 text-xs">
                <ContractLine label="Tarjeta en chat" value={financeSecurity.card_data_in_chat_allowed ? "permitido" : "no permitido"} />
                <ContractLine label="Identidad en chat" value={financeSecurity.identity_data_in_chat_allowed ? "permitido" : "no permitido"} />
                <ContractLine label="Confirmación" value={financeSecurity.requires_server_to_server_confirmation ? "server-to-server" : "manual"} />
              </div>
            </div>

            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
              <h3 className="font-semibold text-foreground">QA operativo</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {financeScenarios.length
                  ? "Hay escenarios reproducibles para alta, KYC, cobranza, pago, firma y servicios financieros."
                  : "Falta scenario finance en el playbook QA."}
              </p>
              {financeScenarios.length ? (
                <div className="mt-3 space-y-2">
                  {financeScenarios.map((scenario) => (
                    <div key={String(scenario.id)} className="flex items-center justify-between rounded-xl bg-background/80 px-3 py-2 text-sm">
                      <span className="font-medium">{String(scenario.label || scenario.id)}</span>
                      <StatePill value={String(scenario.status || "ready")} tone={String(scenario.status || "") === "ready" ? "ready" : "warning"} />
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

const qaTone = (status?: string | null, ok?: boolean): "ready" | "warning" | "danger" | "neutral" => {
  const normalized = String(status || "").toLowerCase();
  if (ok || normalized === "pass" || normalized === "ready") return "ready";
  if (["fail", "critical", "blocked", "danger"].includes(normalized)) return "danger";
  if (["warning", "degraded"].includes(normalized)) return "warning";
  return "neutral";
};

const readFlowEntry = (flow: ProductionSmokeE2EFlow) =>
  flow.frontend_entry || flow.endpoint || flow.next_action || flow.qa_scenario_id || flow.id;

const readFlowAutomationState = (flow: ProductionSmokeE2EFlow) => {
  const automation = flow.automation ?? {};
  const safeValue = String(first(automation, ["safe_by_default", "read_only", "safe"]) ?? "").toLowerCase();
  const liveValue = String(first(automation, ["live_side_effects", "sends_real_message"]) ?? "").toLowerCase();
  const runner = asString(first(automation, ["runner", "command", "script", "job_id"]));
  const safe = ["true", "1", "yes", "read_only"].includes(safeValue) || !["true", "1", "yes"].includes(liveValue);
  return {
    label: runner || (safe ? "Automatización segura" : "Automatización con efectos"),
    tone: safe ? "ready" : "warning",
  } as const;
};

const FlowListPreview = ({ title, items }: { title: string; items: string[] }) => {
  const visible = items.slice(0, 3);
  if (!visible.length) return null;
  return (
    <div className="rounded-[8px] border border-border/60 bg-muted/20 p-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{title}</p>
      <ul className="mt-2 space-y-1 text-xs leading-5 text-muted-foreground">
        {visible.map((item, index) => (
          <li key={`${title}-${index}`} className="flex gap-2">
            <span className="font-semibold text-primary">{index + 1}.</span>
            <span className="min-w-0">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

const readEvidenceHighlights = (flow: ProductionSmokeE2EFlow): string[] => {
  const evidence = flow.evidence ?? {};
  const entries = Object.entries(evidence)
    .filter(([, value]) => value !== undefined && value !== null && value !== "" && typeof value !== "object")
    .slice(0, 3);
  return entries.map(([key, value]) => `${key.replace(/_/g, " ")}: ${String(value)}`);
};

const flowFamilyLabel = (flow: ProductionSmokeE2EFlow) => {
  const id = `${flow.id} ${flow.surface || ""}`.toLowerCase();
  if (id.includes("claim") || id.includes("municipio") || id.includes("gobierno")) return "Reclamos";
  if (id.includes("catalog") || id.includes("checkout") || id.includes("order") || id.includes("pyme")) return "Marketplace";
  if (id.includes("survey") || id.includes("vote") || id.includes("encuesta")) return "Encuestas";
  if (id.includes("finance")) return "Finance";
  if (id.includes("analytics") || id.includes("heatmap") || id.includes("map")) return "Mapas";
  if (id.includes("school") || id.includes("colegio")) return "Colegios";
  return "Omnicanal";
};

export const ConversationalFlowReadinessPanel = ({
  readiness,
}: {
  readiness?: ProductionSmokeE2EReadiness | null;
}) => {
  const flows = readiness?.flows ?? [];
  if (!flows.length) return null;

  const summary = readiness?.summary ?? {};
  const ready = asNumber(first(summary, ["ready", "ready_flows"])) ?? flows.filter((flow) => flow.ready).length;
  const total = asNumber(first(summary, ["total", "flows_total"])) ?? flows.length;
  const webviews = asNumber(first(summary, ["webview_flows", "webviews"])) ?? null;
  const needsAttention = Math.max(0, total - ready);

  return (
    <section className="rounded-[28px] border border-border/60 bg-background/90 p-5 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Layers3 className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-black tracking-tight">Webviews y flujos conversacionales</h2>
              <p className="text-sm text-muted-foreground">
                Reclamos, pedidos, encuestas, pagos, mapas y soporte conectados a WhatsApp, widget y CRM.
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatePill value={`${ready}/${total} listos`} tone={ready === total ? "ready" : "warning"} />
          <StatePill value={`${needsAttention} por cerrar`} tone={needsAttention ? "warning" : "ready"} />
          {webviews !== null ? <StatePill value={`${webviews} webviews`} tone={webviews ? "ready" : "warning"} /> : null}
        </div>
      </div>

      <div className="mt-4 grid gap-3 xl:grid-cols-4">
        <MetricCard label="Listos" value={formatNumber(ready)} icon={CheckCircle2} />
        <MetricCard label="Pendientes" value={formatNumber(needsAttention)} icon={AlertTriangle} />
        <MetricCard label="Meta Flow" value={formatNumber(first(summary, ["meta_flow_ready"]))} icon={Layers3} />
        <MetricCard label="QA" value={formatNumber(first(summary, ["qa_scenarios"]))} icon={ShieldCheck} />
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        {flows.slice(0, 8).map((flow) => {
          const evidence = readEvidenceHighlights(flow);
          return (
            <article key={flow.id} className="rounded-[8px] border border-border/60 bg-muted/10 p-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatePill value={flowFamilyLabel(flow)} />
                    <StatePill value={flow.status || (flow.ready ? "ready" : "needs_attention")} tone={qaTone(flow.status, flow.ready)} />
                  </div>
                  <h3 className="mt-2 text-sm font-black text-foreground">{flow.label}</h3>
                  <p className="mt-1 break-all text-xs text-muted-foreground">
                    {readFlowEntry(flow)}
                  </p>
                </div>
                {flow.meta_flow_ready !== null && flow.meta_flow_ready !== undefined ? (
                  <StatePill value={flow.meta_flow_ready ? "Flow listo" : "Flow pendiente"} tone={flow.meta_flow_ready ? "ready" : "warning"} />
                ) : null}
              </div>

              <div className="mt-3 grid gap-2 md:grid-cols-2">
                <ContractLine label="Entrada" value={readFlowEntry(flow)} />
                <ContractLine label="Próxima acción" value={flow.next_action || "validar flujo"} />
              </div>

              {evidence.length ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {evidence.map((item) => (
                    <StatePill key={`${flow.id}-${item}`} value={item} />
                  ))}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
};

export const OpsQaCommandCenter = ({
  playbook,
  error,
  results,
  runningCheckId,
  onRunCheck,
}: {
  playbook: TenantOpsQaPlaybookV2 | null;
  error: string | null;
  results: Record<string, TenantOpsQaExecutionV2>;
  runningCheckId: string | null;
  onRunCheck: (checkId: string) => void;
}) => {
  if (!playbook && !error) return null;

  const summary = playbook?.summary ?? {};
  const checks = playbook?.checks ?? [];
  const critical = checks.filter((check) => !check.ok && String(check.severity || "").toLowerCase() === "critical");
  const visibleChecks = [...critical, ...checks.filter((check) => !critical.some((item) => item.id === check.id))].slice(0, 8);
  const e2e = playbook?.e2e_flow_readiness;
  const e2eSummary = e2e?.summary ?? {};
  const e2eFlows = e2e?.flows ?? [];
  const e2eReady = asNumber(first(e2eSummary, ["ready", "ready_flows"])) ?? e2eFlows.filter((flow) => flow.ready).length;
  const e2eTotal = asNumber(first(e2eSummary, ["total", "flows_total"])) ?? e2eFlows.length;

  return (
    <section className="rounded-[28px] border border-border/60 bg-background/90 p-5 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-black tracking-tight">QA operativo del tenant</h2>
              <p className="text-sm text-muted-foreground">
                Validación segura de WhatsApp, widget, reclamos, pedidos, encuestas, mapas y ruteo.
              </p>
            </div>
          </div>
        </div>
        {playbook ? (
          <div className="flex flex-wrap gap-2">
            <StatePill value={`Score ${formatScore(playbook.score)}`} tone={qaTone(playbook.status, playbook.status === "pass")} />
            <StatePill value={String(playbook.status || "sin estado")} tone={qaTone(playbook.status, playbook.status === "pass")} />
            <StatePill value={playbook.safe_by_default ? "Read-only" : "Revisar"} tone={playbook.safe_by_default ? "ready" : "warning"} />
          </div>
        ) : null}
      </div>

      {error ? (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-200">
          {error}
        </div>
      ) : null}

      {playbook ? (
        <>
          <div className="mt-4 grid gap-3 md:grid-cols-4">
            <MetricCard label="Checks" value={formatNumber(first(summary, ["checks_total", "total"]))} icon={CheckCircle2} />
            <MetricCard label="Pasaron" value={formatNumber(first(summary, ["passed", "ok"]))} icon={ShieldCheck} />
            <MetricCard label="Warnings" value={formatNumber(first(summary, ["warnings"]))} icon={AlertTriangle} />
            <MetricCard label="Criticos" value={formatNumber(first(summary, ["critical_failed"]))} icon={AlertTriangle} />
          </div>

          {e2eFlows.length ? (
            <div className="mt-4 rounded-[8px] border border-primary/20 bg-primary/5 p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Matriz operativa</p>
                  <h3 className="mt-1 text-base font-black tracking-tight text-foreground">Flujos E2E listos para probar y vender</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Reclamos, pedidos, encuestas, WhatsApp, widget y webviews se ven como experiencias reales, con pasos y criterios claros.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <StatePill value={`${e2eReady}/${e2eTotal} listos`} tone={e2eReady === e2eTotal ? "ready" : "warning"} />
                  <StatePill value={e2e?.status || "sin estado"} tone={qaTone(e2e?.status, e2eReady === e2eTotal)} />
                  <StatePill value="Read-only primero" tone="ready" />
                </div>
              </div>

              <div className="mt-4 grid gap-3 xl:grid-cols-2">
                {e2eFlows.slice(0, 8).map((flow) => {
                  const automationState = readFlowAutomationState(flow);
                  return (
                    <div key={flow.id} className="rounded-[8px] border border-border/60 bg-background p-4 shadow-sm">
                      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-semibold text-foreground">{flow.label}</h4>
                            <StatePill value={flow.status || (flow.ready ? "ready" : "needs_attention")} tone={qaTone(flow.status, flow.ready)} />
                          </div>
                          <p className="mt-1 break-all text-xs text-muted-foreground">{readFlowEntry(flow)}</p>
                        </div>
                        <StatePill value={flow.surface || "omnicanal"} />
                      </div>

                      <div className="mt-3 grid gap-2 md:grid-cols-2">
                        <ContractLine label="Entrada" value={readFlowEntry(flow)} />
                        <ContractLine label="QA scenario" value={flow.qa_scenario_id || flow.next_action || "pendiente"} />
                      </div>

                      <div className="mt-3 grid gap-2 md:grid-cols-2">
                        <FlowListPreview title="Pasos manuales" items={flow.manual_test_steps} />
                        <FlowListPreview title="Criterios" items={flow.acceptance_criteria} />
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        <StatePill value={automationState.label} tone={automationState.tone} />
                        {flow.meta_flow_ready !== null && flow.meta_flow_ready !== undefined ? (
                          <StatePill value={flow.meta_flow_ready ? "Meta Flow listo" : "Meta Flow pendiente"} tone={flow.meta_flow_ready ? "ready" : "warning"} />
                        ) : null}
                        {flow.next_action ? <StatePill value={flow.next_action} /> : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="mt-4 grid gap-3 xl:grid-cols-2">
            {visibleChecks.map((check) => {
              const result = results[check.id];
              const isRunning = runningCheckId === check.id;
              return (
                <div key={check.id} className="rounded-[8px] border border-border/60 bg-background p-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-foreground">{check.label}</h3>
                        <StatePill value={check.status || (check.ok ? "pass" : "warning")} tone={qaTone(check.status, check.ok)} />
                      </div>
                      <p className="mt-1 break-all text-xs text-muted-foreground">
                        {check.endpoint || check.next_action || check.id}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={check.ok ? "outline" : "default"}
                      disabled={Boolean(runningCheckId)}
                      onClick={() => onRunCheck(check.id)}
                    >
                      {isRunning ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Activity className="mr-2 h-4 w-4" />}
                      Probar
                    </Button>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <ContractLine label="Acción" value={String(check.next_action || "continue")} />
                    <ContractLine label="Modo" value="read_only" />
                  </div>
                  {result ? (
                    <div className="mt-3 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatePill value={result.status || (result.ok ? "pass" : "warning")} tone={qaTone(result.status, result.ok)} />
                        <span className="font-semibold text-foreground">Resultado ejecutado</span>
                      </div>
                      <p className="mt-1 text-muted-foreground">
                        {String(result.next_action || "Sin acción siguiente")} · Score {formatScore(result.playbook_score)}
                      </p>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      ) : null}
    </section>
  );
};

const ModuleContractSummary = ({
  module,
  compact = false,
}: {
  module: AnyRecord;
  compact?: boolean;
}) => {
  const secondaryEndpoints = asArray(module.secondary_endpoints);
  const widgets = asArray(module.widgets);
  const endpoint = asString(module.endpoint).trim();
  const route = asString(module.route).trim();

  if (!endpoint && !route && !secondaryEndpoints.length && !widgets.length) {
    return null;
  }

  return (
    <div className={compact ? "mt-3 space-y-2 text-xs" : "rounded-2xl border border-border/60 bg-muted/10 p-4 text-sm"}>
      {!compact ? (
        <div className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Contrato del modulo
        </div>
      ) : null}
      <div className="grid gap-2 md:grid-cols-2">
        {route ? <ContractLine label="Route" value={route} /> : null}
        {endpoint ? <ContractLine label="Endpoint" value={endpoint} /> : null}
      </div>
      {secondaryEndpoints.length ? (
        <div className="mt-3">
          <div className="mb-2 text-xs font-semibold text-muted-foreground">Secondary endpoints</div>
          <div className="flex flex-wrap gap-2">
            {secondaryEndpoints.map((item, index) => (
              <StatePill
                key={`${asString(first(item, ["id", "endpoint", "route", "label"])) || "endpoint"}-${index}`}
                value={asString(first(item, ["label", "endpoint", "route", "id"])) || `endpoint_${index + 1}`}
              />
            ))}
          </div>
        </div>
      ) : null}
      {widgets.length ? (
        <div className="mt-3">
          <div className="mb-2 text-xs font-semibold text-muted-foreground">Widgets</div>
          <div className="flex flex-wrap gap-2">
            {widgets.map((item, index) => (
              <StatePill
                key={`${asString(first(item, ["id", "label", "type"])) || "widget"}-${index}`}
                value={asString(first(item, ["label", "id", "type"])) || `widget_${index + 1}`}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};

const ContractLine = ({ label, value }: { label: string; value: string }) => (
  <div className="grid min-w-0 gap-1 rounded-[8px] border bg-background px-3 py-2">
    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</span>
    <span className="truncate font-medium text-foreground">{value}</span>
  </div>
);
