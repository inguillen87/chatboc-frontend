import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Download,
  ExternalLink,
  FileJson2,
  FileText,
  ImageIcon,
  Link2,
  MapPinned,
  MessageCircle,
  Mic,
  PackageCheck,
  PhoneCall,
  RefreshCw,
  Route,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Video,
  Workflow,
} from "lucide-react";

import {
  getWhatsappExperienceV2,
  normalizeWhatsappExperienceV2,
  type WhatsappExperienceV2,
} from "@/api/v2/saas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import WorkflowStudioReadinessCard from "@/features/whatsappWorkflowStudio/WorkflowStudioReadinessCard";
import WorkflowStudioControlPlanePanel from "@/features/whatsappWorkflowStudio/WorkflowStudioControlPlanePanel";
import { ApiError, apiFetch, getErrorMessage } from "@/utils/api";
import Campo from "@/components/ui/campo";
import { SolapasPanel } from "@/components/ui/solapas-panel";
import { ListasCortas, useListaCorta, useListasCortas } from "@/components/ui/lista-corta";
import { MapaDelCanal } from "@/components/admin/MapaDelCanal";

type AnyRecord = Record<string, any>;

const INPUT_ICONS: Record<string, React.ElementType> = {
  text: MessageCircle,
  emoji: Sparkles,
  location: MapPinned,
  image: ImageIcon,
  audio_note: Mic,
  audio: Mic,
  file_pdf_doc: FileText,
  file: FileText,
  video: Video,
};

const MODULE_ICONS: Record<string, React.ElementType> = {
  catalog: PackageCheck,
  surveys_votings: MessageCircle,
  news_events: FileText,
  promotions: Sparkles,
  links: Link2,
};

const isRecord = (value: unknown): value is AnyRecord =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const asRecord = (value: unknown): AnyRecord => (isRecord(value) ? value : {});

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const first = (record: AnyRecord | undefined | null, keys: string[]) => {
  if (!record) return undefined;
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) return record[key];
  }
  return undefined;
};

const boolish = (value: unknown) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "1", "yes", "si", "on", "enabled"].includes(normalized)) return true;
    if (["false", "0", "no", "off", "disabled"].includes(normalized)) return false;
  }
  return false;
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
  return numeric === null ? "-" : numeric.toLocaleString("es-AR");
};

const formatPercent = (value: unknown) => {
  const numeric = asNumber(value);
  if (numeric === null) return "-";
  const percent = Math.abs(numeric) <= 1 ? numeric * 100 : numeric;
  return `${percent.toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`;
};

const formatBytes = (value: unknown) => {
  const numeric = asNumber(value);
  if (numeric === null || numeric < 0) return "-";
  if (numeric < 1024) return `${numeric.toLocaleString("es-AR")} B`;
  if (numeric < 1024 * 1024) {
    return `${(numeric / 1024).toLocaleString("es-AR", { maximumFractionDigits: 1 })} KB`;
  }
  return `${(numeric / (1024 * 1024)).toLocaleString("es-AR", { maximumFractionDigits: 1 })} MB`;
};

const formatKey = (value: string) =>
  value
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (letter) => letter.toUpperCase());

/** Fixed menus with recorded audio, as people call them. An unknown one falls back to its own name. */
const AUDIO_MENU_LABELS: Record<string, string> = {
  main_menu: "Menú principal",
  claim_categories: "Categorías de reclamo",
  survey_menu: "Encuestas",
  catalog_menu: "Catálogo",
  status_menu: "Estado de trámites",
};

const labelFrom = (record: AnyRecord, fallback: string) =>
  String(first(record, ["label", "title", "name", "nombre", "display_name"]) || formatKey(fallback));

const readText = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : "";

const stableJsonStringify = (value: unknown): string => {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableJsonStringify(item)).join(",")}]`;
  }
  return `{${Object.keys(value as AnyRecord)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableJsonStringify((value as AnyRecord)[key])}`)
    .join(",")}}`;
};

const sha256Hex = async (value: string) => {
  if (!globalThis.crypto?.subtle) return "";
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
};

const appendTenantToEndpoint = (endpoint: string, tenantSlug?: string | null) => {
  if (!tenantSlug || endpoint.includes("tenant_slug=") || endpoint.includes("tenant=")) {
    return endpoint;
  }
  const separator = endpoint.includes("?") ? "&" : "?";
  return `${endpoint}${separator}tenant_slug=${encodeURIComponent(tenantSlug)}`;
};

const newFlowIdempotencyKey = () => {
  const randomId =
    typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `flow-test-${randomId}`;
};

const readLatLng = (...sources: unknown[]) => {
  for (const source of sources) {
    const record = asRecord(source);
    const lat = asNumber(first(record, ["lat", "latitude"]));
    const lng = asNumber(first(record, ["lng", "lon", "longitude"]));
    if (lat !== null && lng !== null) return { lat, lng };
  }
  return null;
};

const buildTrackingExperienceEndpoint = ({
  template,
  kind,
  code,
  pin,
  tenantSlug,
}: {
  template?: unknown;
  kind: "claim" | "order";
  code: string;
  pin?: string;
  tenantSlug?: string | null;
}) => {
  const rawTemplate =
    readText(template) ||
    `/api/public/tracking/experience?kind=${kind}&code={code}${kind === "claim" ? "&pin={pin}" : ""}`;
  const endpoint = rawTemplate
    .replace(/\{kind\}/g, encodeURIComponent(kind))
    .replace(/\{code\}/g, encodeURIComponent(code))
    .replace(/\{nro_ticket\}/g, encodeURIComponent(code))
    .replace(/\{nro_pedido\}/g, encodeURIComponent(code))
    .replace(/\{pin\}/g, encodeURIComponent(pin || ""));
  return appendTenantToEndpoint(endpoint, tenantSlug);
};

const StatusPill = ({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "ready" | "warning" | "danger" | "neutral";
}) => {
  const classes = {
    ready: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-400/30 dark:text-emerald-200",
    warning: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200",
    danger: "border-red-200 bg-red-50 text-red-700 dark:bg-red-500/10 dark:border-red-400/30 dark:text-red-200",
    neutral: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200",
  } as const;

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${classes[tone]}`}>
      {children}
    </span>
  );
};

const EndpointLine = ({ label, value }: { label: string; value?: unknown }) => {
  if (!value) return null;
  return (
    <div className="rounded-xl border border-border/60 bg-muted/20 px-3 py-2">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className="mt-1 break-all font-mono text-xs text-foreground">{String(value)}</p>
    </div>
  );
};

const EmptyState = ({ reason }: { reason?: unknown }) => (
  <div className="rounded-2xl border border-dashed border-border/70 bg-muted/20 p-5 text-sm text-muted-foreground">
    <div className="flex items-center gap-2 font-semibold text-foreground">
      <Settings2 className="h-4 w-4" />
      Configuración pendiente
    </div>
    <p className="mt-2">
      {reason ? String(reason) : "El canal todavía no envió datos operativos completos."}
    </p>
  </div>
);

const CapabilityTile = ({
  icon: Icon,
  label,
  detail,
  enabled,
  endpoint,
}: {
  icon: React.ElementType;
  label: string;
  detail?: React.ReactNode;
  enabled: boolean;
  endpoint?: unknown;
}) => (
  <div className="rounded-2xl border border-border/60 bg-background/80 p-3 transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-sm">
    <div className="mb-3 flex items-center justify-between gap-2">
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Icon className="h-4 w-4" />
      </span>
      <StatusPill tone={enabled ? "ready" : "neutral"}>{enabled ? "Activo" : "Oculto"}</StatusPill>
    </div>
    <p className="font-semibold text-foreground">{label}</p>
    {detail ? <p className="mt-1 text-xs text-muted-foreground">{detail}</p> : null}
    {endpoint ? <p className="mt-2 break-all font-mono text-[11px] text-muted-foreground">{String(endpoint)}</p> : null}
  </div>
);

const toTextList = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => toTextList(item))
      .filter(Boolean);
  }
  if (isRecord(value)) {
    return Object.entries(value)
      .map(([key, item]) => {
        if (!isRecord(item)) return readText(item) || formatKey(key);
        return readText(first(item, ["label", "title", "name", "friendly_name", "template_id", "id"])) || formatKey(key);
      })
      .filter(Boolean);
  }
  const text = readText(value);
  return text ? [text] : [];
};

const uniqueText = (items: string[]) => Array.from(new Set(items.filter(Boolean)));

const firstPositiveNumber = (...values: unknown[]) => {
  for (const value of values) {
    const number = asNumber(value);
    if (number !== null) return number;
  }
  return 0;
};

const countReady = (value: unknown) => firstPositiveNumber(value);

const readinessTone = (ok: boolean, optional?: boolean): "ready" | "warning" | "neutral" =>
  ok ? "ready" : optional ? "neutral" : "warning";

const OperationalCheck = ({
  action,
  detail,
  label,
  ok,
  optional,
}: {
  action?: string;
  detail?: React.ReactNode;
  label: string;
  ok: boolean;
  optional?: boolean;
}) => (
  <div
    role="listitem"
    aria-label={`${label}: ${ok ? "registrado" : optional ? "informativo" : "pendiente"}`}
    className="rounded-2xl border border-border/60 bg-background/85 p-3"
  >
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">{label}</p>
        {detail ? <p className="mt-1 break-all text-xs leading-5 text-muted-foreground">{detail}</p> : null}
      </div>
      {ok ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
      ) : (
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
      )}
    </div>
    {action ? (
      <p className="mt-2 rounded-xl border border-border/60 bg-muted/25 px-2.5 py-1.5 text-[11px] font-semibold text-foreground">
        {action}
      </p>
    ) : null}
    <div className="mt-3">
      <StatusPill tone={readinessTone(ok, optional)}>{ok ? "Registrado" : optional ? "Informativo" : "Pendiente"}</StatusPill>
    </div>
  </div>
);

const ChannelConfigurationPanel = ({ experience }: { experience: WhatsappExperienceV2 }) => {
  const titleId = useId();
  const channel = experience.channel;
  const adminPanel = experience.admin_panel;
  const adminState = asRecord(first(adminPanel, ["state", "whatsapp_state", "tech_provider_state", "provider_state"]));
  const adminAccount = asRecord(first(adminPanel, ["account", "business_account", "whatsapp_business_account"]));
  const channelAccount = asRecord(first(channel, ["account", "business_account", "whatsapp_business_account"]));
  const blueprint = experience.template_blueprint;
  const summary = asRecord(blueprint.registry_summary);
  const policy = experience.message_ux_policy;
  const qaPlaybook = experience.qa_playbook;
  const intelligence = experience.conversation_intelligence;
  const inputs = asRecord(intelligence.inputs);
  const audioInput = asRecord(first(inputs, ["audio_note", "audio", "voice_note", "voice"]));
  const voiceCalls = asRecord(intelligence.voice_calls);
  const audioCache = asRecord(
    first(intelligence, ["audio_cache", "audio_response_cache", "audio_note_cache", "voice_cache"]) ||
      first(audioInput, ["cache", "audio_cache", "transcription_cache"]),
  );
  const accessibility: AnyRecord = {
    ...asRecord(first(policy, ["accessibility", "accessibility_policy", "inclusive_access"])),
    ...asRecord(first(audioInput, ["accessibility", "accessibility_policy"])),
    ...asRecord(first(intelligence, ["accessibility", "accessibility_policy", "inclusive_access"])),
  };
  const fixedMenuAudioCache = asRecord(first(accessibility, ["fixed_menu_audio_cache", "menu_audio_cache", "fixed_menus"]));
  const fixedMenuObservability = asRecord(first(fixedMenuAudioCache, ["observability", "audio_cache", "cache"]));
  const audioCacheSource = Object.keys(audioCache).length > 0 ? audioCache : fixedMenuObservability;
  const audioCacheStorage = asRecord(first(audioCacheSource, ["storage", "publication", "public_storage"]));
  const audioCacheMetrics = asRecord(first(audioCacheSource, ["metrics", "counters"]));
  const audioCacheSummary = asRecord(first(audioCacheSource, ["summary"]));
  const fixedMenuScopes = toTextList(first(fixedMenuAudioCache, ["scope", "menus", "menu_ids"]));
  const audioCacheTtl = first(audioCacheSource, ["ttl_seconds", "ttl"]);
  const audioCacheStatus = readText(first(audioCacheSource, ["status", "cache_status"]));
  const audioCachePublicMode =
    readText(first(audioCacheStorage, ["public_url_mode", "mode"])) ||
    readText(first(audioCacheSource, ["public_url_mode", "mode"])) ||
    "backend_static";
  const audioCacheCdnConfigured =
    boolish(first(audioCacheStorage, ["cdn_configured", "cdn_enabled"])) ||
    boolish(first(audioCacheSource, ["cdn_configured", "cdn_enabled"]));
  const audioCacheCdnHost =
    readText(first(audioCacheStorage, ["cdn_host", "public_host", "host"])) ||
    readText(first(audioCacheSource, ["cdn_host", "public_host", "host"]));
  const audioCachePublicPath =
    readText(first(audioCacheStorage, ["public_path", "path"])) ||
    readText(first(audioCacheSource, ["public_path", "path"])) ||
    "/static/audio_cache";
  const audioCacheFileFormat =
    readText(first(audioCacheStorage, ["file_format", "format"])) ||
    readText(first(audioCacheSource, ["file_format", "format"])) ||
    "mp3";
  const audioCacheEdgeReady =
    boolish(first(audioCacheStorage, ["edge_ready", "edgeReady", "cloudflare_ready", "cloudflareReady"])) ||
    boolish(first(audioCacheSource, ["edge_ready", "edgeReady", "cloudflare_ready", "cloudflareReady"]));
  const audioCacheControl =
    readText(first(audioCacheStorage, ["cache_control", "cacheControl"])) ||
    readText(first(audioCacheSource, ["cache_control", "cacheControl"]));
  const audioCacheNextAction =
    readText(first(audioCacheStorage, ["next_action", "nextAction"])) ||
    readText(first(audioCacheSource, ["next_action", "nextAction"]));
  const audioCachePrivacy = asRecord(first(audioCacheStorage, ["privacy"]) || first(audioCacheSource, ["privacy"]));
  const audioCachePrivacySafe =
    Object.keys(audioCachePrivacy).length > 0
      ? !boolish(first(audioCachePrivacy, ["content_text_exposed", "contentTextExposed"])) &&
        !boolish(first(audioCachePrivacy, ["pii_in_url", "piiInUrl"]))
      : true;
  const audioCacheRequests = first(audioCacheSummary, ["requests"]) ?? first(audioCacheMetrics, ["requests"]);
  const audioCacheHits = first(audioCacheSummary, ["cache_hits", "hits"]) ?? first(audioCacheMetrics, ["cache_hits", "hits"]);
  const audioCacheFailures = first(audioCacheSummary, ["failures"]) ?? first(audioCacheMetrics, ["generation_failures", "provider_failures", "warmup_failures"]);
  const audioCacheHitRate = first(audioCacheSummary, ["hit_rate", "hitRate"]) ?? first(audioCacheMetrics, ["hit_rate", "hitRate"]);
  const audioCacheDetail =
    (audioCacheCdnConfigured ? `CDN ${audioCacheCdnHost || audioCachePublicMode}` : "") ||
    audioCacheStatus ||
    first(audioCacheSource, ["ttl_seconds", "ttl"]) ||
    first(audioInput, ["status", "provider", "endpoint"]) ||
    first(voiceCalls, ["status", "provider"]) ||
    "Contrato de audio expuesto.";

  const phoneNumber = first(channel, ["number", "phone_number", "sender_id"]) || first(adminState, ["sender_id", "phone_number"]);
  const wabaId =
    first(channel, ["waba_id", "whatsapp_business_account_id", "business_account_id"]) ||
    first(channelAccount, ["waba_id", "id", "business_account_id"]) ||
    first(adminAccount, ["waba_id", "id", "business_account_id"]) ||
    first(adminState, ["waba_id", "whatsapp_business_account_id"]);
  const phoneNumberId = first(channel, ["phone_number_id", "meta_phone_number_id"]) || first(adminState, ["phone_number_id"]);
  const webhook =
    first(channel, ["webhook", "inbound_webhook", "webhook_url"]) ||
    first(channel, ["status_webhook", "status_callback_url", "delivery_webhook"]);
  const approvedTemplates = countReady(first(summary, ["operational_approved", "approved", "approved_templates"]));
  const pendingTemplates = countReady(first(summary, ["operational_pending", "pending", "pending_templates"]));
  const blockingTemplates = countReady(first(summary, ["operational_blocking", "blocking", "rejected", "rejected_templates"]));
  const fallbackTemplates = uniqueText(
    [
      first(blueprint, ["fallback_templates", "fallback_template_ids", "fallbacks", "fallback_strategy"]),
      first(summary, ["fallback_templates", "fallback_template_ids"]),
      first(policy, ["fallback_templates", "template_fallbacks", "fallback_strategy", "outside_24h_fallback"]),
    ].flatMap(toTextList),
  );
  const qaScenarioCount = countReady(first(qaPlaybook, ["scenario_count", "total", "total_scenarios"]));
  const qaReadyCount = countReady(first(qaPlaybook, ["ready_count", "executable_now", "ready_scenarios"]));
  const qaRecommended = uniqueText(
    [
      first(qaPlaybook, ["recommended_order", "recommended_next_actions", "next_actions"]),
      asArray(qaPlaybook.scenarios).map((scenario) => first(asRecord(scenario), ["label", "id", "name"])),
    ].flatMap(toTextList),
  );
  const audioCacheExposed =
    Object.keys(audioCacheSource).length > 0 ||
    Object.keys(audioInput).length > 0 ||
    Object.keys(voiceCalls).length > 0;
  const audioCacheReady =
    boolish(first(audioCacheSource, ["enabled", "ready", "cache_enabled", "transcription_cache_enabled"])) ||
    boolish(first(audioInput, ["cache_enabled", "transcription_cache_enabled", "enabled"])) ||
    boolish(first(voiceCalls, ["enabled"]));
  const accessibilityExposed = Object.keys(accessibility).length > 0;
  const accessibilityReady =
    boolish(first(accessibility, ["enabled", "ready", "screen_reader_ready", "audio_transcription", "voice_notes_transcription"])) ||
    toTextList(first(accessibility, ["features", "supported_features", "modes"])).length > 0;

  const checks = [
    {
      id: "number",
      label: "Número o emisor",
      ok: Boolean(phoneNumber),
      detail: phoneNumber || first(channel, ["reason_code", "status"]) || "Sin número o emisor registrado.",
      action: phoneNumber ? undefined : "Revisar la conexión y el emisor asignado.",
    },
    {
      id: "waba",
      label: "WABA / Meta",
      ok: Boolean(wabaId || phoneNumberId),
      detail: wabaId || phoneNumberId || "Falta cuenta de WhatsApp Business o phone_number_id.",
      action: wabaId || phoneNumberId ? undefined : "Completar registro embebido de Meta.",
    },
    {
      id: "templates",
      label: "Plantillas aprobadas",
      ok: approvedTemplates > 0 && blockingTemplates === 0,
      detail: `${formatNumber(approvedTemplates)} aprobadas - ${formatNumber(pendingTemplates)} pendientes - ${formatNumber(blockingTemplates)} bloqueantes`,
      action: approvedTemplates > 0 && blockingTemplates === 0 ? undefined : "Aprobar, refrescar o activar fallback.",
    },
    {
      id: "webhook",
      label: "URL del webhook",
      ok: Boolean(webhook),
      detail: webhook || first(channel, ["webhook_status", "reason_code"]) || "Sin URL registrada.",
      action: webhook ? undefined : "Revisar la configuración de recepción y estados.",
    },
  ];

  if (audioCacheExposed) {
    checks.push({
      id: "audio-cache",
      label: "Audio cache",
      ok: audioCacheReady,
      detail: audioCacheDetail,
      action: audioCacheReady ? undefined : "Activar cache o transcripción de notas de voz.",
    });
  }

  if (accessibilityExposed) {
    checks.push({
      id: "accessibility",
      label: "Accesibilidad",
      ok: accessibilityReady,
      detail:
        toTextList(first(accessibility, ["features", "supported_features", "modes"])).slice(0, 3).join(" + ") ||
        first(accessibility, ["status", "policy", "label"]) ||
        "Política de accesibilidad expuesta.",
      action: accessibilityReady ? undefined : "Completar reglas de accesibilidad conversacional.",
    });
  }

  const completed = checks.filter((check) => check.ok).length;
  const nextActions = uniqueText([
    ...checks.filter((check) => !check.ok && check.action).map((check) => check.action as string),
    ...asArray(blueprint.next_actions).map((item) => {
      const action = asRecord(item);
      return readText(first(action, ["next_action", "label", "friendly_name", "id"]));
    }).filter((item): item is string => Boolean(item)),
    ...toTextList(first(adminPanel, ["next_actions", "recommended_next_actions"])),
  ]).slice(0, 4);
  return (
    <Card role="region" aria-labelledby={titleId} className="border-primary/20 bg-primary/5">
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle id={titleId} className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              Configuración de WhatsApp
            </CardTitle>
            <CardDescription>
              Revisá el emisor, la cuenta, las plantillas y la URL registrados para este canal.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusPill tone={completed === checks.length ? "neutral" : "warning"}>
              {completed} de {checks.length} comprobaciones de configuración
            </StatusPill>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-xl border border-border/60 bg-background/85 px-4 py-3 text-sm">
          <p className="font-semibold text-foreground">Validación de recepción y entrega</p>
          <p className="mt-1 text-muted-foreground">Comprobá ambos pasos en una conversación con el destinatario de prueba autorizado.</p>
        </div>
        <div role="list" className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {checks.map((check) => (
            <OperationalCheck
              key={check.id}
              label={check.label}
              ok={check.ok}
              detail={check.detail}
              action={check.action}
              optional={check.id === "audio-cache" || check.id === "accessibility"}
            />
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-border/60 bg-background/85 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Siguiente acción</p>
            <div className="mt-3 space-y-2">
              {(nextActions.length ? nextActions : ["Correr las pruebas del canal y seguir las plantillas aprobadas."]).map((item) => (
                <div key={item} className="flex gap-2 rounded-xl border border-border/60 bg-muted/20 px-3 py-2 text-xs">
                  <Route className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="font-medium text-foreground">{formatKey(item)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-border/60 bg-background/85 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Plantillas y respaldo</p>
            <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(5.75rem,1fr))] gap-2">
              <Metric label="Aprobadas" value={formatNumber(approvedTemplates)} tone="ready" />
              <Metric label="Pendientes" value={formatNumber(pendingTemplates)} tone={pendingTemplates ? "warning" : "neutral"} />
              <Metric label="Bloqueadas" value={formatNumber(blockingTemplates)} tone={blockingTemplates ? "danger" : "ready"} />
            </div>
            {fallbackTemplates.length ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {fallbackTemplates.slice(0, 4).map((item) => (
                  <StatusPill key={item} tone="ready">
                    Respaldo: {formatKey(item)}
                  </StatusPill>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                Sin plantilla de respaldo definida. Fuera de las 24 h, usá plantillas aprobadas.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-border/60 bg-background/85 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Pruebas del canal</p>
            <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(5.75rem,1fr))] gap-2">
              <Metric label="Listas" value={formatNumber(qaReadyCount)} tone={qaReadyCount ? "ready" : "warning"} />
              <Metric label="Casos" value={formatNumber(qaScenarioCount)} />
              <Metric label="Guía" value={qaPlaybook.local_command ? "Sí" : "No"} tone={qaPlaybook.local_command ? "ready" : "neutral"} />
            </div>
            {qaRecommended.length ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {qaRecommended.slice(0, 4).map((item) => (
                  <StatusPill key={item}>{formatKey(item)}</StatusPill>
                ))}
              </div>
            ) : null}
            {qaPlaybook.local_command ? (
              <p className="mt-3 break-all rounded-xl border border-border/60 bg-muted/30 px-3 py-2 font-mono text-[11px] text-muted-foreground">
                {String(qaPlaybook.local_command)}
              </p>
            ) : null}
          </div>

          <div className="rounded-2xl border border-border/60 bg-background/85 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Audio inclusivo</p>
            <div
              data-testid="whatsapp-audio-cache-metrics"
              className="mt-3 grid grid-cols-2 gap-2 2xl:grid-cols-3"
            >
              <Metric label="Audio guardado" value={audioCacheReady ? "Activo" : "Revisar"} tone={audioCacheReady ? "ready" : "warning"} />
              <Metric label="Menús" value={fixedMenuScopes.length || (fixedMenuAudioCache.enabled ? 1 : 0)} tone={fixedMenuAudioCache.enabled ? "ready" : "neutral"} />
              <Metric label="Pedidos" value={formatNumber(audioCacheRequests)} />
              <Metric label="Reutilizados" value={formatNumber(audioCacheHits)} tone={asNumber(audioCacheHits) ? "ready" : "neutral"} />
              <Metric label="Reutilización" value={formatPercent(audioCacheHitRate)} tone={audioCacheReady ? "ready" : "neutral"} />
              <Metric label="Fallos" value={formatNumber(audioCacheFailures)} tone={asNumber(audioCacheFailures) ? "warning" : "ready"} />
            </div>
            <div
              data-testid="whatsapp-audio-cache-publication"
              className="mt-3 rounded-2xl border border-border/60 bg-muted/20 p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill tone={audioCacheCdnConfigured ? "ready" : "warning"}>
                  {audioCacheCdnConfigured ? "CDN activo" : "Servidor propio"}
                </StatusPill>
                <StatusPill tone={audioCacheEdgeReady ? "ready" : "warning"}>
                  {audioCacheEdgeReady ? "CDN listo" : "CDN pendiente"}
                </StatusPill>
                <StatusPill>{formatKey(audioCachePublicMode)}</StatusPill>
                <StatusPill>{audioCacheFileFormat.toUpperCase()}</StatusPill>
                <StatusPill tone={audioCachePrivacySafe ? "ready" : "danger"}>
                  {audioCachePrivacySafe ? "Sin datos personales" : "Revisar datos personales"}
                </StatusPill>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-muted-foreground">
                {audioCacheCdnHost ? (
                  <p>
                    <span className="font-semibold text-foreground">Servidor:</span> {audioCacheCdnHost}
                  </p>
                ) : null}
                <p>
                  <span className="font-semibold text-foreground">Ruta:</span> {audioCachePublicPath}
                </p>
                {audioCacheControl ? (
                  <p>
                    <span className="font-semibold text-foreground">Conservación:</span> {audioCacheControl}
                  </p>
                ) : null}
                {audioCacheNextAction ? (
                  <p>
                    <span className="font-semibold text-foreground">Acción:</span> {formatKey(audioCacheNextAction)}
                  </p>
                ) : null}
              </div>
            </div>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              Los menús fijos ya tienen su audio listo para personas con discapacidad visual o motriz, sin volver a generarlo en cada consulta.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {fixedMenuScopes.slice(0, 5).map((item) => (
                <StatusPill key={item} tone="ready">{AUDIO_MENU_LABELS[item] ?? formatKey(item)}</StatusPill>
              ))}
              {audioCacheStatus ? <StatusPill tone={audioCacheStatus === "degraded" ? "warning" : "ready"}>{audioCacheStatus === "ready" ? "Listo" : audioCacheStatus === "degraded" ? "Con fallas" : formatKey(audioCacheStatus)}</StatusPill> : null}
              {audioCacheTtl ? <StatusPill>TTL {String(audioCacheTtl)}s</StatusPill> : null}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

const SetupChecklist = ({ experience }: { experience: WhatsappExperienceV2 }) => {
  const channel = experience.channel;
  const rules = experience.enterprise_rules;
  const modules = experience.content_modules;
  const tracking = experience.tracking;
  const claims = asRecord(tracking.claims);
  const orders = asRecord(tracking.orders);
  const intelligence = experience.conversation_intelligence;

  const number = first(channel, ["number", "phone_number", "sender_id"]);
  // What is ready and what is missing, told by what it does. Codes and addresses are for support, not for this screen.
  const checks = [
    { id: "number", label: "Número de WhatsApp", ok: Boolean(number), yes: String(number ?? ""), no: "Todavía no hay un número conectado." },
    { id: "webhook", label: "Recepción de mensajes", ok: Boolean(channel.webhook), yes: "La dirección para recibirlos está lista.", no: "Falta conectar la llegada de mensajes." },
    { id: "enterprise", label: "Horarios y reglas", ok: boolish(rules.configured), yes: "Definidos.", no: "Falta definir cuándo y cómo se atiende." },
    { id: "inputs", label: "Audios, fotos y ubicación", ok: Object.values(asRecord(intelligence.inputs)).some((value) => boolish(asRecord(value).enabled)), yes: "El asistente los entiende.", no: "Por ahora solo entiende texto." },
    { id: "content", label: "Contenido para mostrar", ok: Object.values(modules).some((value) => boolish(asRecord(value).enabled)), yes: "Catálogo, encuestas, novedades o enlaces.", no: "Falta elegir qué puede mostrar." },
    { id: "tracking", label: "Seguimiento", ok: Boolean(claims.experience_endpoint || orders.experience_endpoint), yes: "La persona consulta su caso o pedido sola.", no: "Falta habilitar la consulta de casos o pedidos." },
  ];
  const completed = checks.filter((check) => check.ok).length;

  return (
    <Card className="border-amber-200 bg-amber-50/70 dark:border-amber-400/30 dark:bg-amber-500/10">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base text-amber-950 dark:text-amber-50">
          <AlertTriangle className="h-4 w-4" />
          Qué falta para activar WhatsApp
        </CardTitle>
        <CardDescription className="text-amber-900 dark:text-amber-100">
          Todavía no está activo. Esto es lo que ya está listo y lo que falta.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="mb-2 flex items-center justify-between text-xs font-semibold tabular-nums text-amber-900 dark:text-amber-100">
            <span>Preparación</span>
            <span>
              {completed}/{checks.length}
            </span>
          </div>
          <Progress aria-label="Preparación del canal" value={(completed / checks.length) * 100} className="h-2 bg-amber-100 dark:bg-amber-400/20" />
        </div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
          {checks.map((check) => (
            <div key={check.id} className="rounded-xl border border-amber-200 bg-background/80 px-3 py-2 dark:border-amber-400/30">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">{check.label}</p>
                {check.ok ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                )}
              </div>
              <p className="text-xs leading-5 text-muted-foreground"><span className="sr-only">{check.ok ? "Listo. " : "Falta. "}</span>{check.ok ? check.yes : check.no}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

const ChannelHealth = ({
  experience,
  tenantSlug,
  canManageFlows,
}: {
  experience: WhatsappExperienceV2;
  tenantSlug?: string | null;
  canManageFlows: boolean;
}) => {
  const channel = experience.channel;
  const enabled = boolish(channel.enabled);
  const tone = enabled ? "ready" : "warning";
  const testEndpoint = readText(first(channel, ["test_endpoint", "healthcheck_endpoint", "test_action_endpoint"]));
  const testMethod = readText(first(channel, ["test_method", "healthcheck_method"])) || "POST";
  const testLabel = readText(first(channel, ["test_label", "test_button_label", "healthcheck_label"]));
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);

  const handleTestChannel = async () => {
    if (!testEndpoint) return;
    setTesting(true);
    setTestResult(null);
    try {
      const response = await apiFetch<unknown>(appendTenantToEndpoint(testEndpoint, tenantSlug), {
        method: testMethod.toUpperCase() === "GET" ? "GET" : "POST",
        tenantSlug: tenantSlug || undefined,
      });
      const record = asRecord(response);
      setTestResult(String(first(record, ["message", "status", "reason_code", "request_id"]) || "ok"));
    } catch (err) {
      setTestResult(getErrorMessage(err, "No se pudo probar el canal."));
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card className="border-border/60">
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageCircle className="h-4 w-4 text-primary" />
              Estado del canal
            </CardTitle>
            <CardDescription>{String(first(channel, ["provider", "status", "reason_code"]) || "Canal WhatsApp")}</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone={tone}>{enabled ? "Conectado" : "Configurar"}</StatusPill>
            {canManageFlows && testEndpoint ? (
              <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={handleTestChannel} disabled={testing}>
                {testing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                {testLabel || "Probar canal"}
              </Button>
            ) : null}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <EndpointLine label="Número" value={first(channel, ["number", "phone_number", "sender_id"])} />
          <EndpointLine label="Webhook" value={channel.webhook} />
          <EndpointLine label="Status webhook" value={channel.status_webhook} />
          <EndpointLine label="Reason code" value={channel.reason_code} />
        </div>
        {testResult ? (
          <div
            className="rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground"
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            {testResult}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

const EnterpriseRules = ({ experience }: { experience: WhatsappExperienceV2 }) => {
  const rules = experience.enterprise_rules;
  const window = experience.contact_window;
  const quietHours = asRecord(rules.quiet_hours);
  const blockedKeywords = asArray(rules.blocked_keywords);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Reglas enterprise
          </CardTitle>
          <CardDescription>Límites y política de salida configurados para este canal.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Metric label="Configuradas" value={boolish(rules.configured) ? "Sí" : "No"} tone={boolish(rules.configured) ? "ready" : "warning"} />
          <Metric label="Plantilla fuera de las 24 h" value={boolish(rules.enforce_template_outside_24h) ? "Obligatoria" : "Libre"} />
          <Metric label="Máximo de envíos por hora" value={formatNumber(rules.max_outbound_per_hour)} />
          <Metric label="Horario de silencio" value={`${quietHours.start ?? "-"}-${quietHours.end ?? "-"}`} />
          <Metric label="Palabras bloqueadas" value={formatNumber(blockedKeywords.length)} />
        </CardContent>
      </Card>

      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock3 className="h-4 w-4 text-primary" />
            Ventana de contacto
          </CardTitle>
          <CardDescription>{String(window.window_policy || "Política de conversación")}</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Metric label="Activas 24h" value={formatNumber(window.active_24h)} tone="ready" />
          <Metric label="Contactos conocidos" value={formatNumber(window.known_contacts)} />
        </CardContent>
      </Card>
    </div>
  );
};

const Metric = ({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: React.ReactNode;
  tone?: "ready" | "warning" | "danger" | "neutral";
}) => (
  <div className="rounded-xl border border-border/60 bg-background/80 p-3">
    <p className="text-xs font-semibold leading-4 [overflow-wrap:anywhere] text-muted-foreground">{label}</p>
    <div className="mt-2">
      <StatusPill tone={tone}>{value}</StatusPill>
    </div>
  </div>
);

const ConversationCapabilities = ({ experience }: { experience: WhatsappExperienceV2 }) => {
  const intelligence = experience.conversation_intelligence;
  const inputs = asRecord(intelligence.inputs);
  const voiceCalls = asRecord(intelligence.voice_calls);
  const voiceCapabilities = asRecord(voiceCalls.capabilities);
  const modules = experience.content_modules;
  const tracking = experience.tracking;
  const claims = asRecord(tracking.claims);
  const orders = asRecord(tracking.orders);
  const canRenderVoice =
    boolish(voiceCalls.enabled) &&
    boolish(voiceCapabilities.native_speech_to_speech);
  const actionCapabilities = [
    modules.catalog
      ? {
          id: "catalog",
          icon: MODULE_ICONS.catalog || PackageCheck,
          label: labelFrom(asRecord(modules.catalog), "catalog"),
          detail: first(asRecord(modules.catalog), ["items", "image_coverage_rate"]) !== undefined
            ? `${formatNumber(first(asRecord(modules.catalog), ["items", "items_with_images"]))} items`
            : undefined,
          enabled: boolish(asRecord(modules.catalog).enabled),
          endpoint: asRecord(modules.catalog).endpoint,
        }
      : null,
    modules.surveys_votings
      ? {
          id: "surveys_votings",
          icon: MODULE_ICONS.surveys_votings || MessageCircle,
          label: labelFrom(asRecord(modules.surveys_votings), "surveys_votings"),
          detail: asRecord(modules.surveys_votings).draft_endpoint ? "draft_endpoint" : undefined,
          enabled: boolish(asRecord(modules.surveys_votings).enabled),
          endpoint: asRecord(modules.surveys_votings).endpoint,
        }
      : null,
    claims.experience_endpoint
      ? {
          id: "claims",
          icon: Route,
          label: labelFrom(claims, "claims"),
          detail: claims.public_status_alias || claims.public_status_endpoint || "tracking",
          enabled: true,
          endpoint: claims.experience_endpoint,
        }
      : null,
    orders.experience_endpoint
      ? {
          id: "orders",
          icon: PackageCheck,
          label: labelFrom(orders, "orders"),
          detail: orders.payment_status_endpoint || "tracking",
          enabled: true,
          endpoint: orders.experience_endpoint,
        }
      : null,
    canRenderVoice
      ? {
          id: "voice_calls",
          icon: PhoneCall,
          label: labelFrom(voiceCalls, "voice_calls"),
          detail: voiceCapabilities.recommended_model || voiceCapabilities.contract_version || "native_speech_to_speech",
          enabled: true,
          endpoint: first(voiceCalls, ["endpoint", "session_endpoint"]) || first(voiceCapabilities, ["session_endpoint"]),
        }
      : null,
  ].filter(Boolean) as Array<{
    id: string;
    icon: React.ElementType;
    label: string;
    detail?: React.ReactNode;
    enabled: boolean;
    endpoint?: unknown;
  }>;

  return (
    <Card className="border-border/60">
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-primary" />
              Inteligencia conversacional
            </CardTitle>
            <CardDescription>
              {String(first(asRecord(intelligence.llm_strategy), ["primary", "python_role"]) || "conversation_intelligence")}
            </CardDescription>
          </div>
          {canRenderVoice ? (
            <div className="inline-flex items-center rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground shadow-sm">
              <PhoneCall className="mr-2 h-4 w-4" />
              Voz realtime
            </div>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-5">
          {Object.entries(inputs).map(([key, value]) => {
            const input = asRecord(value);
            const Icon = INPUT_ICONS[key] || MessageCircle;
            const enabled = boolish(input.enabled);
            const videoNotReady = key === "video" && input.analysis_ready === false;
            return (
              <CapabilityTile
                key={key}
                icon={Icon}
                label={labelFrom(input, key)}
                detail={videoNotReady ? "Adjunto recibido; analisis IA pendiente." : first(input, ["payload_key", "endpoint", "provider"])}
                enabled={enabled}
                endpoint={first(input, ["endpoint", "upload_endpoint"])}
              />
            );
          })}
        </div>

        {actionCapabilities.length ? (
          <div className="rounded-2xl border border-border/60 bg-muted/20 p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-foreground">Acciones operativas</p>
                <p className="text-xs text-muted-foreground">Capacidades que WhatsApp puede activar cuando esten disponibles.</p>
              </div>
              <StatusPill>{actionCapabilities.length}</StatusPill>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-5">
              {actionCapabilities.map((item) => (
                <CapabilityTile
                  key={item.id}
                  icon={item.icon}
                  label={item.label}
                  detail={item.detail}
                  enabled={item.enabled}
                  endpoint={item.endpoint}
                />
              ))}
            </div>
          </div>
        ) : null}

        {canRenderVoice ? (
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone="ready">{String(voiceCapabilities.recommended_model || "gpt-realtime")}</StatusPill>
              <StatusPill tone="ready">{String(voiceCapabilities.voice || "voice")}</StatusPill>
              <StatusPill tone="ready">Speech-to-speech</StatusPill>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

const ContentModules = ({ experience }: { experience: WhatsappExperienceV2 }) => {
  const modules = experience.content_modules;
  const catalog = asRecord(modules.catalog);
  const imageCoverage = asNumber(catalog.image_coverage_rate);
  const lowCoverage = imageCoverage !== null && imageCoverage < 80;
  const catalogTasks = [
    {
      id: "upload_image",
      label: "Subir imagen",
      detail: "Producto sin imagen",
      endpoint: catalog.endpoint,
      icon: ImageIcon,
    },
    {
      id: "replace_image",
      label: "Reemplazar imagen",
      detail: "Galeria o principal",
      endpoint: catalog.endpoint,
      icon: ImageIcon,
    },
    {
      id: "bulk_import",
      label: "Importar CSV/XLSX/PDF",
      detail: "Bulk import",
      endpoint: catalog.bulk_import_endpoint,
      icon: FileText,
    },
    {
      id: "pdf_catalog",
      label: "Generar catálogo PDF",
      detail: "Material comercial",
      endpoint: first(catalog, ["pdf_catalog_endpoint", "catalog_pdf_endpoint", "pdf_endpoint"]),
      icon: PackageCheck,
    },
  ].filter((task) => task.endpoint);

  return (
    <Card className="border-border/60">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <PackageCheck className="h-4 w-4 text-primary" />
          Modulos de contenido
        </CardTitle>
        <CardDescription>Catálogo, encuestas, novedades, promociones y links configurables.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          {Object.entries(modules).map(([key, value]) => {
            const module = asRecord(value);
            const Icon = MODULE_ICONS[key] || Link2;
            const enabled = boolish(module.enabled);
            return (
              <div key={key} className="rounded-2xl border border-border/60 p-3">
                <div className="mb-3 flex items-center justify-between">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </span>
                  <StatusPill tone={enabled ? "ready" : "neutral"}>{enabled ? "Activo" : "Off"}</StatusPill>
                </div>
                <p className="font-semibold text-foreground">{labelFrom(module, key)}</p>
                <p className="mt-1 text-xs text-muted-foreground">{String(first(module, ["description", "status", "state"]) || "Listo para configurar")}</p>
                {module.items !== undefined ? <p className="mt-2 text-xs text-muted-foreground">{formatNumber(module.items)} items</p> : null}
              </div>
            );
          })}
        </div>

        {lowCoverage ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-100">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4" />
              Cobertura de imagen baja
            </div>
            <div className="mt-3">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-[0.14em] text-amber-900 dark:text-amber-100">
                <span>Productos con imagen</span>
                <span>{imageCoverage}%</span>
              </div>
              <Progress aria-label="Productos con imagen" value={imageCoverage} className="h-2 bg-amber-100 dark:bg-amber-400/20" />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
              {catalogTasks.length ? (
                catalogTasks.map((task) => {
                  const Icon = task.icon;
                  return (
                    <a
                      key={task.id}
                      href={String(task.endpoint)}
                      className="rounded-2xl border border-amber-200 bg-background/85 p-3 text-foreground transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-sm dark:border-amber-400/30 dark:hover:border-amber-300/60"
                    >
                      <span className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-200">
                        <Icon className="h-4 w-4" />
                      </span>
                      <p className="text-sm font-semibold">{task.label}</p>
                      <p className="mt-1 break-all text-xs text-muted-foreground">{task.detail}</p>
                    </a>
                  );
                })
              ) : (
                <>
                  <EndpointLine label="Imágenes" value={`${imageCoverage}%`} />
                  <EndpointLine label="Editor catálogo" value={catalog.endpoint} />
                  <EndpointLine label="Bulk import" value={catalog.bulk_import_endpoint} />
                </>
              )}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

const toneForSeverity = (severity: unknown): "ready" | "warning" | "danger" | "neutral" => {
  const value = String(severity || "").toLowerCase();
  if (value === "blocking") return "danger";
  if (value === "warning" || value === "ready_with_dependency") return "warning";
  if (value === "ready") return "ready";
  return "neutral";
};

const toneForQaStatus = (status: unknown): "ready" | "warning" | "danger" | "neutral" => {
  const value = String(status || "").toLowerCase();
  if (value === "ready") return "ready";
  if (value.includes("blocked")) return "danger";
  if (value.includes("review") || value.includes("pending") || value.includes("needs")) return "warning";
  return "neutral";
};

const metaCapabilityState = (capability: AnyRecord) => {
  const status = readText(capability.status).toLowerCase();
  if (boolish(capability.active) || status === "active") {
    return { label: "Activo", tone: "ready" as const };
  }
  if (status.includes("error") || status.includes("rejected")) {
    return { label: "Revisar", tone: "danger" as const };
  }
  if (boolish(capability.configured) || status === "configured" || status === "sender_pending") {
    return { label: "Configurado", tone: "warning" as const };
  }
  if (capability.supported_by_provider === false) {
    return { label: "No disponible", tone: "neutral" as const };
  }
  return { label: "Configuración pendiente", tone: "warning" as const };
};

const MetaCapabilityRow = ({
  icon: Icon,
  title,
  capability,
  detail,
  metrics,
}: {
  icon: React.ElementType;
  title: string;
  capability: AnyRecord;
  detail: string;
  metrics?: string[];
}) => {
  const state = metaCapabilityState(capability);
  return (
    <div className="grid grid-cols-1 gap-3 border-b border-border/60 py-4 last:border-b-0 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
          {metrics?.length ? (
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-muted-foreground">
              {metrics.map((metric) => (
                <span key={metric}>{metric}</span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <StatusPill tone={state.tone}>{state.label}</StatusPill>
    </div>
  );
};

const FlowLifecycleStep = ({
  index,
  title,
  detail,
  ready,
  current,
}: {
  index: number;
  title: string;
  detail: string;
  ready: boolean;
  current?: boolean;
}) => (
  <li className="min-w-0 border-l border-border/70 pl-3 first:border-l-0 first:pl-0" aria-current={current ? "step" : undefined}>
    <div className="flex items-center gap-2">
      <span
        aria-hidden="true"
        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
          ready
            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
            : current
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground"
        }`}
      >
        {ready ? <CheckCircle2 className="h-3.5 w-3.5" /> : index}
      </span>
      <p className="truncate text-xs font-semibold text-foreground">
        {title}
        <span className="sr-only">: {ready ? "listo" : current ? "en curso" : "pendiente"}</span>
      </p>
    </div>
    <p className="mt-1.5 text-[11px] leading-4 text-muted-foreground">{detail}</p>
  </li>
);

const MetaPlatformPanel = ({
  experience,
  tenantSlug,
  canManageFlows,
}: {
  experience: WhatsappExperienceV2;
  tenantSlug?: string | null;
  canManageFlows: boolean;
}) => {
  const platform = asRecord(experience.meta_platform);
  const nativeFlows = asRecord(platform.native_flows);
  const flowJsonProfile = asRecord(nativeFlows.flow_json_profile);
  const dataExchange = asRecord(nativeFlows.data_exchange);
  const flowManagement = asRecord(nativeFlows.management);
  const graphManagement = asRecord(flowManagement.graph);
  const businessCalling = asRecord(platform.business_calling);
  const catalog = asRecord(platform.catalog);
  const embeddedSignup = asRecord(platform.embedded_signup);
  const integrationAccess = asRecord(platform.integration_access);
  const candidates = asArray(nativeFlows.flows).map(asRecord);
  const initialFlow = candidates.find((item) => !boolish(item.active)) || candidates[0] || {};
  const initialFlowId = readText(initialFlow.id);
  const initialMetaFlowId = readText(initialFlow.meta_flow_id);
  const flowStateKey = candidates
    .map(
      (item) =>
        `${readText(item.id)}:${readText(item.meta_flow_id)}:${readText(item.registry_status)}:${readText(item.flow_json_sha256)}:${String(boolish(item.meta_flow_publication_verified))}`,
    )
    .join("|");
  const [selectedFlowId, setSelectedFlowId] = useState(() => initialFlowId);
  const [metaFlowId, setMetaFlowId] = useState(() => initialMetaFlowId);
  const [operation, setOperation] = useState<"dry" | "execute" | null>(null);
  const [resultMessage, setResultMessage] = useState("");
  const [executeConfirmation, setExecuteConfirmation] = useState("");
  const [runtimeLocked, setRuntimeLocked] = useState(false);
  const [metaOperation, setMetaOperation] = useState<"dry" | "execute" | null>(null);
  const [metaResultMessage, setMetaResultMessage] = useState("");
  const [metaExecuteConfirmation, setMetaExecuteConfirmation] = useState("");
  const [metaPublicationAttestation, setMetaPublicationAttestation] = useState("");
  const [publishAcknowledged, setPublishAcknowledged] = useState(false);
  const [downloadOperation, setDownloadOperation] = useState(false);
  const [downloadResultMessage, setDownloadResultMessage] = useState("");
  const [testRecipient, setTestRecipient] = useState("");
  const [sendOperation, setSendOperation] = useState<"dry" | "execute" | null>(null);
  const [sendResultMessage, setSendResultMessage] = useState("");
  const [sendConfirmation, setSendConfirmation] = useState("");
  const [recipientValidation, setRecipientValidation] = useState<"idle" | "accepted" | "rejected">("idle");
  const [sendIdempotencyKey, setSendIdempotencyKey] = useState(newFlowIdempotencyKey);
  const [surveySlug, setSurveySlug] = useState("");
  const [surveyContextValidation, setSurveyContextValidation] = useState<
    "idle" | "authorized" | "rejected"
  >("idle");
  const [authorizedSurveyContext, setAuthorizedSurveyContext] = useState<{
    id: string;
    slug: string;
  } | null>(null);
  const [approvedSendFingerprint, setApprovedSendFingerprint] = useState("");
  const requestSequence = useRef(0);
  const sendRequestSequence = useRef(0);

  useEffect(() => {
    requestSequence.current += 1;
    setSelectedFlowId(initialFlowId);
    setMetaFlowId(initialMetaFlowId);
    setOperation(null);
    setResultMessage("");
    setExecuteConfirmation("");
    setRuntimeLocked(false);
    setMetaOperation(null);
    setMetaResultMessage("");
    setMetaExecuteConfirmation("");
    setMetaPublicationAttestation("");
    setPublishAcknowledged(false);
    setDownloadOperation(false);
    setDownloadResultMessage("");
    sendRequestSequence.current += 1;
    setTestRecipient("");
    setSendOperation(null);
    setSendResultMessage("");
    setSendConfirmation("");
    setRecipientValidation("idle");
    setSendIdempotencyKey(newFlowIdempotencyKey());
    setSurveySlug("");
    setSurveyContextValidation("idle");
    setAuthorizedSurveyContext(null);
    setApprovedSendFingerprint("");
  }, [tenantSlug, flowStateKey, initialFlowId, initialMetaFlowId]);

  if (!Object.keys(platform).length) return null;

  const selectedFlow = candidates.find((item) => readText(item.id) === selectedFlowId) || initialFlow;
  const accessKnown = Object.prototype.hasOwnProperty.call(integrationAccess, "enabled");
  const accessLocked = accessKnown && !boolish(integrationAccess.enabled);
  const executionLocked = accessLocked || runtimeLocked;
  const normalizedMetaFlowId = metaFlowId.trim();
  const validMetaFlowId = /^\d{6,32}$/.test(normalizedMetaFlowId);
  const syncEndpoint = readText(nativeFlows.sync_endpoint) || "/api/admin/whatsapp/flows/twilio-content/sync";
  const managementEndpoint =
    readText(flowManagement.sync_endpoint) || "/api/admin/whatsapp/flows/meta/sync";
  const flowJsonDownloadTemplate =
    readText(nativeFlows.flow_json_download_endpoint_template) ||
    "/api/admin/whatsapp/flows/{flow_id}/flow-json";
  const flowJsonDownloadEndpoint = flowJsonDownloadTemplate.replace(
    "{flow_id}",
    encodeURIComponent(selectedFlowId),
  );
  const sendEndpoint = readText(nativeFlows.send_endpoint) || "/api/admin/whatsapp/flows/send";
  const nativeFlowSecurity = asRecord(nativeFlows.security);
  const normalizedTestRecipient = testRecipient.replace(/[()\s.\-]/g, "");
  const recipientHasE164Shape = /^\+[1-9]\d{7,14}$/.test(normalizedTestRecipient);
  const hasTestRecipient = testRecipient.trim().length > 0;
  const isSurveyVoteFlow = selectedFlowId === "survey_vote";
  const normalizedSurveySlug = surveySlug.trim();
  const hasSurveySlug = normalizedSurveySlug.length > 0;
  const recipientRejected = (hasTestRecipient && !recipientHasE164Shape) || recipientValidation === "rejected";
  const recipientApproved = recipientValidation === "accepted";
  const recipientHelpId = "meta-flow-test-recipient-help";
  const recipientHelpText = !hasTestRecipient
    ? "Formato E.164, por ejemplo +5491123456789. El backend confirma si el envío puede ejecutarse."
    : !recipientHasE164Shape
      ? "Revisá la estructura E.164: signo +, código de país y número, sin 0 inicial."
      : recipientApproved
        ? "Dry-run aprobado por el backend para el destino enmascarado."
        : recipientValidation === "rejected"
          ? "El backend no autorizó el envío a este destino. Revisá el detalle operativo."
          : "Estructura lista para consultar. Todavía no fue validada por el backend.";
  const surveyHelpId = "meta-flow-test-survey-help";
  const surveyContextAuthorized = Boolean(
    isSurveyVoteFlow &&
      surveyContextValidation === "authorized" &&
      authorizedSurveyContext?.id &&
      authorizedSurveyContext.slug === normalizedSurveySlug,
  );
  const surveyContextRejected = isSurveyVoteFlow && surveyContextValidation === "rejected";
  const surveyHelpText = !hasSurveySlug
    ? "Ingresá el slug o token público de la encuesta."
    : surveyContextAuthorized && authorizedSurveyContext
      ? `Contexto listo. Encuesta autorizada: ${authorizedSurveyContext.slug} (ID ${authorizedSurveyContext.id}).`
      : surveyContextRejected
        ? "El backend no autorizo este contexto de encuesta."
        : "Contexto pendiente de autorización por el backend.";
  const currentSendFingerprint = [
    selectedFlowId,
    normalizedTestRecipient,
    sendIdempotencyKey,
    isSurveyVoteFlow ? normalizedSurveySlug : "",
  ].join("|");
  const sendDryRunApproved = Boolean(
    sendConfirmation &&
      approvedSendFingerprint === currentSendFingerprint &&
      (!isSurveyVoteFlow || surveyContextAuthorized),
  );
  const selectedFlowBlockers = asArray(selectedFlow.blockers).map(String);
  const dataExchangeBlockers = asArray(dataExchange.blockers).map(String);
  const graphBlockers = asArray(flowManagement.blockers ?? graphManagement.blockers).map(String);
  const lifecycleBlockers = Array.from(
    new Set([...selectedFlowBlockers, ...dataExchangeBlockers, ...graphBlockers]),
  );
  const artifactReady = Boolean(
    readText(selectedFlow.flow_json_sha256) &&
      readText(selectedFlow.flow_json_version) &&
      asNumber(selectedFlow.screens_count),
  );
  const metaPublished = boolish(selectedFlow.meta_flow_publication_verified);
  const dataExchangeReady = boolish(dataExchange.ready);
  const wrapperReady = Boolean(
    readText(selectedFlow.content_sid).startsWith("HX") &&
      boolish(selectedFlow.artifact_identity_verified),
  );
  const effectiveMetaPublished = metaPublished || Boolean(metaPublicationAttestation);
  const graphReady = boolish(flowManagement.ready) || boolish(graphManagement.ready);
  const selectedFlowHash = readText(selectedFlow.flow_json_sha256);
  const selectedFlowScreens = asArray(selectedFlow.screen_ids).map(String);
  const selectedFlowEndpointMode = readText(selectedFlow.endpoint_mode) || "static";
  const flowJsonVersion =
    readText(selectedFlow.flow_json_version) || readText(flowJsonProfile.version) || "-";
  const dataApiVersion =
    readText(selectedFlow.data_api_version) || readText(flowJsonProfile.data_api_version) || "-";
  const effectiveLifecycleBlockers = lifecycleBlockers.filter((blocker) => {
    if (blocker === "meta_flow_id_required" && validMetaFlowId) return false;
    if (blocker === "meta_publication_not_verified" && effectiveMetaPublished) return false;
    if (blocker === "data_exchange_not_ready" && dataExchangeReady) return false;
    if (blocker === "twilio_content_sid_required" && wrapperReady) return false;
    if (blocker === "flow_json_artifact_not_verified" && wrapperReady) return false;
    return true;
  });
  const lifecycleState = boolish(selectedFlow.active)
    ? "active"
    : wrapperReady && effectiveMetaPublished
      ? "awaiting_meta_approval"
      : wrapperReady
        ? "publication_verification_required"
        : effectiveMetaPublished && dataExchangeReady
          ? "ready_for_twilio_wrapper"
          : effectiveMetaPublished
            ? "awaiting_data_exchange"
            : artifactReady
              ? "ready_for_meta_publication"
              : readText(selectedFlow.activation_state) || "artifact_required";

  const selectFlow = (event: React.ChangeEvent<HTMLSelectElement>) => {
    requestSequence.current += 1;
    const nextId = event.target.value;
    const nextFlow = candidates.find((item) => readText(item.id) === nextId);
    setSelectedFlowId(nextId);
    setMetaFlowId(readText(nextFlow?.meta_flow_id));
    setExecuteConfirmation("");
    setRuntimeLocked(false);
    setResultMessage("");
    setMetaOperation(null);
    setMetaResultMessage("");
    setMetaExecuteConfirmation("");
    setMetaPublicationAttestation("");
    setPublishAcknowledged(false);
    setDownloadOperation(false);
    setDownloadResultMessage("");
    sendRequestSequence.current += 1;
    setTestRecipient("");
    setSendOperation(null);
    setSendResultMessage("");
    setSendConfirmation("");
    setRecipientValidation("idle");
    setSendIdempotencyKey(newFlowIdempotencyKey());
    setSurveySlug("");
    setSurveyContextValidation("idle");
    setAuthorizedSurveyContext(null);
    setApprovedSendFingerprint("");
  };

  const downloadFlowJson = async () => {
    if (!selectedFlowId) return;
    setDownloadOperation(true);
    setDownloadResultMessage("");
    try {
      const flowDocument = await apiFetch<unknown>(
        appendTenantToEndpoint(flowJsonDownloadEndpoint, tenantSlug),
        {
          tenantSlug: tenantSlug || undefined,
          headers: { Accept: "application/json" },
        },
      );
      const canonical = stableJsonStringify(flowDocument);
      const expectedSha256 = readText(selectedFlow.flow_json_sha256);
      const downloadedSha256 = await sha256Hex(canonical);
      if (
        expectedSha256 &&
        downloadedSha256 &&
        expectedSha256 !== downloadedSha256
      ) {
        throw new Error("El archivo descargado no coincide con el hash del artefacto.");
      }
      const blob = new Blob([canonical], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${selectedFlowId}.flow.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setDownloadResultMessage(
        downloadedSha256
          ? `Flow JSON descargado y verificado: ${downloadedSha256.slice(0, 12)}...`
          : "Flow JSON descargado desde el artefacto validado por el backend.",
      );
    } catch (err) {
      setDownloadResultMessage(
        getErrorMessage(err, "No se pudo descargar el Flow JSON validado."),
      );
    } finally {
      setDownloadOperation(false);
    }
  };

  const syncMetaFlow = async (mode: "dry" | "execute") => {
    if (!selectedFlowId) return;
    if (normalizedMetaFlowId && !validMetaFlowId) {
      setMetaResultMessage("El Meta Flow ID debe ser numérico o quedar vacio para crear uno nuevo.");
      return;
    }
    if (mode === "execute" && (!metaExecuteConfirmation || !publishAcknowledged)) {
      setMetaResultMessage(
        "Primero prepara la publicación y confirma que el Flow quedara inmutable.",
      );
      return;
    }

    setMetaOperation(mode);
    setMetaResultMessage("");
    const requestId = ++requestSequence.current;
    try {
      const response = await apiFetch<unknown>(
        appendTenantToEndpoint(managementEndpoint, tenantSlug),
        {
          method: "POST",
          tenantSlug: tenantSlug || undefined,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            flow_id: selectedFlowId,
            ...(normalizedMetaFlowId ? { meta_flow_id: normalizedMetaFlowId } : {}),
            dry_run: mode === "dry",
            publish: true,
            ...(mode === "execute"
              ? { execute_confirmation: metaExecuteConfirmation }
              : {}),
          }),
        },
      );
      if (requestId !== requestSequence.current) return;
      const record = asRecord(response);
      if (mode === "dry") {
        const blockers = asArray(record.blockers).map(String);
        const confirmation = boolish(record.ready_to_sync)
          ? readText(record.execute_confirmation)
          : "";
        setMetaExecuteConfirmation(confirmation);
        setMetaPublicationAttestation("");
        setPublishAcknowledged(false);
        setMetaResultMessage(
          confirmation
            ? "Contrato listo. Revisá la inmutabilidad antes de publicar o verificar en Meta."
            : blockers.length
              ? `Publicación bloqueada: ${blockers.map(formatKey).join(", ")}.`
              : "Meta no habilito la publicación.",
        );
      } else {
        const publishedMetaFlowId = readText(record.meta_flow_id);
        const attestation = readText(record.meta_publication_attestation);
        if (publishedMetaFlowId) setMetaFlowId(publishedMetaFlowId);
        setMetaPublicationAttestation(attestation);
        setMetaExecuteConfirmation("");
        setPublishAcknowledged(false);
        setExecuteConfirmation("");
        setResultMessage("");
        setMetaResultMessage(
          attestation
            ? `Meta publicó y verificó el Flow ${publishedMetaFlowId}. Ya podés crear el wrapper de Twilio.`
            : "Meta completo la operación, pero no emitió una verificación utilizable.",
        );
      }
    } catch (err) {
      if (requestId !== requestSequence.current) return;
      setMetaResultMessage(
        getErrorMessage(err, "No se pudo completar el ciclo oficial del Flow en Meta."),
      );
      if (mode === "execute") setMetaPublicationAttestation("");
    } finally {
      if (requestId === requestSequence.current) setMetaOperation(null);
    }
  };

  const syncFlow = async (mode: "dry" | "execute") => {
    if (!selectedFlowId || !validMetaFlowId) {
      setResultMessage("Ingresá el Flow ID numérico publicado por Meta antes de validar.");
      return;
    }
    if (mode === "execute" && !executeConfirmation) {
      setResultMessage("Validá el Flow primero para obtener la confirmación de ejecución.");
      return;
    }

    setOperation(mode);
    setResultMessage("");
    const requestId = ++requestSequence.current;
    try {
      const response = await apiFetch<unknown>(appendTenantToEndpoint(syncEndpoint, tenantSlug), {
        method: "POST",
        tenantSlug: tenantSlug || undefined,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flow_id: selectedFlowId,
          meta_flow_id: normalizedMetaFlowId,
          dry_run: mode === "dry",
          submit_for_approval: true,
          ...(metaPublicationAttestation
            ? { meta_publication_attestation: metaPublicationAttestation }
            : {}),
          ...(mode === "execute" ? { execute_confirmation: executeConfirmation } : {}),
        }),
      });
      if (requestId !== requestSequence.current) return;
      const record = asRecord(response);
      const frontendContract = asRecord(record.frontend_contract);
      const guardrails = asRecord(record.operator_guardrails);
      const responseLocked =
        boolish(record.blocked) ||
        boolish(frontendContract.render_locked_state) ||
        boolish(frontendContract.hide_execute_controls) ||
        boolish(guardrails.requires_full_plan);
      setRuntimeLocked(responseLocked);

      if (mode === "dry") {
        const confirmation = responseLocked ? "" : readText(record.execute_confirmation);
        setExecuteConfirmation(confirmation);
        setResultMessage(
          responseLocked
            ? readText(asRecord(record.integration_access).message) ||
                "El payload es válido, pero la ejecución requiere plan Full y sender configurado."
            : confirmation
              ? "Wrapper validado. La confirmación real ya está lista."
              : "El backend validó el wrapper, pero no habilitó su ejecución.",
        );
      } else {
        const registry = asRecord(record.registry);
        const contentSid = readText(record.content_sid) || readText(registry.content_sid);
        setExecuteConfirmation("");
        setResultMessage(
          contentSid
            ? `Wrapper registrado en Twilio: ${contentSid}`
            : readText(record.reason) === "already_registered"
              ? "El wrapper ya estaba registrado para este tenant."
              : "Wrapper enviado a Twilio para aprobación.",
        );
      }
    } catch (err) {
      if (requestId !== requestSequence.current) return;
      if (err instanceof ApiError) {
        const body = asRecord(err.body);
        const frontendContract = asRecord(body.frontend_contract);
        const guardrails = asRecord(body.operator_guardrails);
        const locked =
          boolish(body.blocked) ||
          boolish(frontendContract.render_locked_state) ||
          boolish(frontendContract.hide_execute_controls) ||
          boolish(guardrails.requires_full_plan);
        if (locked) {
          setRuntimeLocked(true);
          setExecuteConfirmation("");
        }
      }
      setResultMessage(getErrorMessage(err, "No se pudo sincronizar el wrapper de Twilio."));
    } finally {
      if (requestId === requestSequence.current) setOperation(null);
    }
  };

  const sendTestFlow = async (mode: "dry" | "execute") => {
    if (!selectedFlowId || !recipientHasE164Shape) {
      setSendResultMessage("Ingresá un destino con estructura E.164 antes de consultar al backend.");
      return;
    }
    if (isSurveyVoteFlow && !hasSurveySlug) {
      setSendConfirmation("");
      setApprovedSendFingerprint("");
      setSurveyContextValidation("rejected");
      setAuthorizedSurveyContext(null);
      setSendResultMessage("Ingresá el slug o token público de la encuesta antes de validar.");
      return;
    }
    if (mode === "execute" && !sendDryRunApproved) {
      setSendResultMessage("Validá el envío primero; la confirmación es de corta duración.");
      return;
    }

    setSendOperation(mode);
    setSendResultMessage("");
    if (mode === "dry") {
      setSendConfirmation("");
      setApprovedSendFingerprint("");
      setRecipientValidation("idle");
      setSurveyContextValidation("idle");
      setAuthorizedSurveyContext(null);
    }
    const requestId = ++sendRequestSequence.current;
    try {
      const response = await apiFetch<unknown>(appendTenantToEndpoint(sendEndpoint, tenantSlug), {
        method: "POST",
        tenantSlug: tenantSlug || undefined,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flow_id: selectedFlowId,
          recipient: normalizedTestRecipient,
          idempotency_key: sendIdempotencyKey,
          dry_run: mode === "dry",
          ...(isSurveyVoteFlow ? { survey_context: { slug: normalizedSurveySlug } } : {}),
          ...(mode === "execute" ? { execute_confirmation: sendConfirmation } : {}),
        }),
      });
      if (requestId !== sendRequestSequence.current) return;
      const record = asRecord(response);
      if (mode === "dry") {
        const blockers = asArray(record.blockers).map(String);
        const returnedSurveyContext = asRecord(record.survey_context);
        const returnedSurveyId =
          readText(returnedSurveyContext.id) ||
          (typeof returnedSurveyContext.id === "number" && Number.isFinite(returnedSurveyContext.id)
            ? String(returnedSurveyContext.id)
            : "");
        const returnedSurveySlug = readText(returnedSurveyContext.slug);
        const surveyContextCompatible = isSurveyVoteFlow
          ? boolish(returnedSurveyContext.required) &&
            boolish(returnedSurveyContext.ready) &&
            Boolean(returnedSurveyId) &&
            returnedSurveySlug === normalizedSurveySlug
          : !boolish(returnedSurveyContext.required);
        const dryRunReady =
          boolish(record.ready_to_send) &&
          !boolish(record.blocked) &&
          blockers.length === 0 &&
          surveyContextCompatible;
        const confirmation = dryRunReady ? readText(record.execute_confirmation) : "";
        const successfulDryRun = Boolean(confirmation);
        setSendConfirmation(confirmation);
        setApprovedSendFingerprint(successfulDryRun ? currentSendFingerprint : "");
        setRecipientValidation(
          successfulDryRun
            ? "accepted"
            : blockers.some((blocker) => blocker.toLowerCase().startsWith("recipient_"))
              ? "rejected"
              : "idle",
        );
        if (isSurveyVoteFlow) {
          setSurveyContextValidation(surveyContextCompatible ? "authorized" : "rejected");
          setAuthorizedSurveyContext(
            surveyContextCompatible
              ? { id: returnedSurveyId, slug: returnedSurveySlug }
              : null,
          );
        } else {
          setSurveyContextValidation("idle");
          setAuthorizedSurveyContext(null);
        }
        setSendResultMessage(
          successfulDryRun
            ? `El backend habilitó el envío para ${readText(record.recipient_hint) || "el destino indicado"}.`
            : blockers.length
              ? `Envío bloqueado: ${blockers.map(formatKey).join(", ")}.`
              : !surveyContextCompatible
                ? "Envío bloqueado: el backend devolvió un contexto de encuesta incompatible."
              : "El backend no habilitó el envío real.",
        );
      } else {
        const interaction = asRecord(record.interaction);
        const messageSid = readText(interaction.external_message_sid);
        setSendConfirmation("");
        setApprovedSendFingerprint("");
        setRecipientValidation("idle");
        setSurveyContextValidation("idle");
        setAuthorizedSurveyContext(null);
        setSendResultMessage(
          messageSid
            ? `Flow enviado y trazado: ${messageSid}.`
            : boolish(record.idempotent_replay)
              ? `Operación ya registrada con estado ${formatKey(readText(interaction.status) || "desconocido")}.`
              : "Flow enviado; el estado quedo registrado en el backend.",
        );
        setSendIdempotencyKey(newFlowIdempotencyKey());
      }
    } catch (err) {
      if (requestId !== sendRequestSequence.current) return;
      setSendConfirmation("");
      setApprovedSendFingerprint("");
      setRecipientValidation("idle");
      setSurveyContextValidation("idle");
      setAuthorizedSurveyContext(null);
      setSendResultMessage(getErrorMessage(err, "No se pudo enviar el Flow de prueba."));
    } finally {
      if (requestId === sendRequestSequence.current) setSendOperation(null);
    }
  };

  const platformState = metaCapabilityState(platform);
  const callingModes = [
    boolish(businessCalling.user_initiated_enabled) ? "Entrantes habilitadas" : "Entrantes pendientes",
    boolish(businessCalling.business_initiated_enabled) ? "Salientes habilitadas" : "Salientes pendientes",
  ];

  return (
    <Card className="border-border/60" data-testid="meta-platform-operations">
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Meta Business Platform
            </CardTitle>
            <CardDescription>Flows, llamadas, catálogo y alta de senders con estados verificables.</CardDescription>
          </div>
          <StatusPill tone={platformState.tone}>{platformState.label}</StatusPill>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="border-y border-border/60">
          <MetaCapabilityRow
            icon={Workflow}
            title="WhatsApp Flows nativos"
            capability={nativeFlows}
            detail="Formularios multistep dentro de WhatsApp con respuesta estructurada al backend."
            metrics={[
              `${formatNumber(nativeFlows.candidate_count)} candidatos`,
              `${formatNumber(nativeFlows.configured_count)} configurados`,
              `${formatNumber(nativeFlows.active_count)} activos`,
            ]}
          />
          <MetaCapabilityRow
            icon={PhoneCall}
            title="WhatsApp Business Calling"
            capability={businessCalling}
            detail="Solo se habilita con sender aprobado, consentimiento registrado y sin puente a telefonia PSTN."
            metrics={callingModes}
          />
          <MetaCapabilityRow
            icon={PackageCheck}
            title="Catálogo de productos"
            capability={catalog}
            detail="Sincronización del catálogo Chatboc con mensajes de producto de Meta."
            metrics={[
              `${formatNumber(catalog.chatboc_catalog_items)} articulos Chatboc`,
              boolish(catalog.catalog_id_present) ? "Catalog ID vinculado" : "Catalog ID pendiente",
            ]}
          />
          <MetaCapabilityRow
            icon={Link2}
            title="Embedded Signup"
            capability={embeddedSignup}
            detail="Onboarding guiado del WABA y número del tenant sin copiar credenciales manualmente."
            metrics={[
              boolish(embeddedSignup.platform_configured) ? "Plataforma configurada" : "Config Meta pendiente",
              boolish(embeddedSignup.tenant_completed) ? "Tenant vinculado" : "Tenant sin vincular",
            ]}
          />
        </div>

        {!canManageFlows ? (
          <div className="rounded-2xl border border-border/60 bg-muted/20 p-4">
            <p className="text-sm font-semibold text-foreground">Administración protegida</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Podés consultar el estado del canal. La activación y los envíos de prueba requieren una cuenta administradora del tenant.
            </p>
          </div>
        ) : candidates.length ? (
          <div className="space-y-5 border-t border-border/60 pt-5" data-testid="native-flow-lifecycle">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-foreground">Ciclo operativo del Flow</p>
                <p className="mt-1 max-w-3xl text-xs leading-5 text-muted-foreground">
                  Artefacto Chatboc, publicación oficial en Meta, Data Exchange y wrapper de Twilio se verifican por separado.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill
                  tone={
                    boolish(selectedFlow.active)
                      ? "ready"
                      : effectiveMetaPublished || wrapperReady
                        ? "warning"
                        : "neutral"
                  }
                >
                  {formatKey(lifecycleState)}
                </StatusPill>
                <a
                  className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-primary underline-offset-4 hover:underline"
                  href="https://developers.facebook.com/documentation/business-messaging/whatsapp/flows/guides/flowjson"
                  target="_blank"
                  rel="noreferrer"
                >
                  Guía oficial
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            <label className="grid grid-cols-1 max-w-xl gap-1.5 text-xs font-semibold text-foreground" htmlFor="meta-flow-candidate">
              Flow de Chatboc
              <select
                id="meta-flow-candidate"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm font-normal shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={selectedFlowId}
                onChange={selectFlow}
              >
                {candidates.map((flow) => (
                  <option key={readText(flow.id)} value={readText(flow.id)}>
                    {readText(flow.flow_name) || formatKey(readText(flow.id))}
                  </option>
                ))}
              </select>
            </label>

            <ol className="grid grid-cols-1 gap-4 border-y border-border/60 py-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Estado del ciclo del Flow">
              <FlowLifecycleStep
                index={1}
                title="Artefacto"
                detail={`Flow JSON ${flowJsonVersion} - ${formatNumber(selectedFlow.screens_count)} pantallas`}
                ready={artifactReady}
                current={!artifactReady}
              />
              <FlowLifecycleStep
                index={2}
                title="Meta"
                detail={effectiveMetaPublished ? `Publicado - ID ${normalizedMetaFlowId || "verificado"}` : "Carga, validación y publicación pendientes"}
                ready={effectiveMetaPublished}
                current={artifactReady && !effectiveMetaPublished}
              />
              <FlowLifecycleStep
                index={3}
                title="Data Exchange"
                detail={dataExchangeReady ? `API ${dataApiVersion} - cifrado listo` : `API ${dataApiVersion} - configuracion pendiente`}
                ready={dataExchangeReady}
                current={effectiveMetaPublished && !dataExchangeReady}
              />
              <FlowLifecycleStep
                index={4}
                title="Wrapper Twilio"
                detail={wrapperReady ? readText(selectedFlow.content_sid) : "Referencia y aprobación pendientes"}
                ready={wrapperReady}
                current={effectiveMetaPublished && dataExchangeReady && !wrapperReady}
              />
            </ol>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
              <div className="flex min-w-0 items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <FileJson2 className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">Artefacto validado por Chatboc</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {selectedFlowEndpointMode === "data_exchange" ? "Data Exchange" : "Estatico"} -{" "}
                    {formatBytes(selectedFlow.flow_json_byte_size)} - primera pantalla{" "}
                    {readText(selectedFlow.first_screen_id) || "-"}
                  </p>
                  <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground" title={selectedFlowHash}>
                    SHA-256 {selectedFlowHash || "pendiente"}
                  </p>
                  {selectedFlowScreens.length ? (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {selectedFlowScreens.join(" - ")}
                    </p>
                  ) : null}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!artifactReady || downloadOperation}
                onClick={downloadFlowJson}
              >
                {downloadOperation ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                Descargar Flow JSON
              </Button>
            </div>
            {downloadResultMessage ? (
              <p className="border-l-2 border-primary px-3 py-1 text-xs text-muted-foreground" role="status" aria-live="polite">
                {downloadResultMessage}
              </p>
            ) : null}

            {effectiveLifecycleBlockers.length ? (
              <div className="border-l-2 border-amber-500 bg-amber-500/5 px-3 py-2">
                <p className="text-xs font-semibold text-foreground">Pendientes operativos</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {effectiveLifecycleBlockers.map((blocker) => (
                    <span key={blocker} className="rounded-md border border-amber-500/30 px-2 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                      {formatKey(blocker)}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="space-y-3 border-t border-border/60 pt-5" data-testid="meta-flow-publication">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-foreground">Publicación oficial en Meta</p>
                  <p className="mt-1 max-w-3xl text-xs leading-5 text-muted-foreground">
                    El backend crea o reutiliza el borrador, carga este artefacto exacto, valida, publica y compara el hash remoto.
                  </p>
                </div>
                <StatusPill tone={effectiveMetaPublished ? "ready" : graphReady ? "warning" : "neutral"}>
                  {effectiveMetaPublished ? "Publicación verificada" : graphReady ? "Graph listo" : "Graph pendiente"}
                </StatusPill>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(220px,0.8fr)_minmax(0,1fr)] lg:items-end">
                <label className="grid grid-cols-1 gap-1.5 text-xs font-semibold text-foreground" htmlFor="meta-flow-id">
                  Meta Flow ID publicado o borrador existente
                  <Input
                    id="meta-flow-id"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="Vacio para crear uno nuevo"
                    value={metaFlowId}
                    onChange={(event) => {
                      requestSequence.current += 1;
                      setMetaFlowId(event.target.value.replace(/\D/g, "").slice(0, 32));
                      setExecuteConfirmation("");
                      setRuntimeLocked(false);
                      setResultMessage("");
                      setMetaExecuteConfirmation("");
                      setMetaPublicationAttestation("");
                      setPublishAcknowledged(false);
                      setMetaResultMessage("");
                    }}
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!artifactReady || !graphReady || metaOperation !== null}
                    onClick={() => syncMetaFlow("dry")}
                  >
                    {metaOperation === "dry" ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                    Preparar publicación
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!metaExecuteConfirmation || !publishAcknowledged || executionLocked || metaOperation !== null}
                    onClick={() => syncMetaFlow("execute")}
                  >
                    {metaOperation === "execute" ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <UploadCloud className="mr-2 h-4 w-4" />}
                    Publicar o verificar en Meta
                  </Button>
                </div>
              </div>

              <label className="flex max-w-2xl items-start gap-2 text-xs leading-5 text-muted-foreground">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
                  checked={publishAcknowledged}
                  disabled={!metaExecuteConfirmation || metaOperation !== null}
                  onChange={(event) => setPublishAcknowledged(event.target.checked)}
                />
                Confirmo que Meta vuelve inmutable un Flow después de publicarlo y que los cambios futuros requieren una nueva versión.
              </label>

              {metaResultMessage ? (
                <p className="border-l-2 border-primary px-3 py-1 text-xs text-muted-foreground" role="status" aria-live="polite" aria-atomic="true">
                  {metaResultMessage}
                </p>
              ) : null}
            </div>

            <div className="space-y-3 border-t border-border/60 pt-5" data-testid="twilio-flow-wrapper">
              <div>
                <p className="text-sm font-semibold text-foreground">Wrapper y aprobación de Twilio</p>
                <p className="mt-1 max-w-3xl text-xs leading-5 text-muted-foreground">
                  El wrapper referencia el Meta Flow publicado; no carga ni publica el Flow JSON en Meta.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!selectedFlowId || !validMetaFlowId || operation !== null || metaOperation !== null}
                  onClick={() => syncFlow("dry")}
                >
                  {operation === "dry" ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                  Validar wrapper
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!executeConfirmation || executionLocked || operation !== null || metaOperation !== null}
                  onClick={() => syncFlow("execute")}
                >
                  {operation === "execute" ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                  Crear wrapper en Twilio
                </Button>
              </div>
              {accessLocked ? (
                <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
                  La validacion esta disponible; la ejecucion real requiere plan {readText(integrationAccess.required_plan) || "full"}.
                </p>
              ) : null}
              {resultMessage ? (
                <p className="border-l-2 border-primary px-3 py-1 text-xs text-muted-foreground" role="status" aria-live="polite" aria-atomic="true">
                  {resultMessage}
                </p>
              ) : null}
            </div>

            <div className="border-t border-border/60 pt-5" data-testid="native-flow-test-send">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-foreground">Probar en un WhatsApp real</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    El backend genera un token de un solo uso y registra la entrega sin mostrar datos sensibles.
                  </p>
                </div>
                <StatusPill tone={boolish(nativeFlowSecurity.dedicated_token_key_ready) ? "ready" : "warning"}>
                  {boolish(nativeFlowSecurity.dedicated_token_key_ready) ? "Seguridad lista" : "Clave pendiente"}
                </StatusPill>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2">
                <div
                  className={`grid gap-3 lg:items-end ${
                    isSurveyVoteFlow
                      ? "lg:grid-cols-[minmax(220px,0.7fr)_minmax(240px,0.9fr)_auto]"
                      : "lg:grid-cols-[minmax(240px,0.8fr)_auto]"
                  }`}
                  data-testid="native-flow-test-controls"
                >
                  <label className="grid grid-cols-1 gap-1.5 text-xs font-semibold text-foreground" htmlFor="meta-flow-test-recipient">
                    Número destino
                    <Input
                      id="meta-flow-test-recipient"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      aria-describedby={recipientHelpId}
                      aria-invalid={recipientApproved ? false : recipientRejected ? true : undefined}
                      placeholder="+54 9 11 2345 6789"
                      value={testRecipient}
                      onChange={(event) => {
                        sendRequestSequence.current += 1;
                        setTestRecipient(event.target.value.slice(0, 32));
                        setSendConfirmation("");
                        setApprovedSendFingerprint("");
                        setSendResultMessage("");
                        setRecipientValidation("idle");
                        setSurveyContextValidation("idle");
                        setAuthorizedSurveyContext(null);
                      }}
                    />
                  </label>
                  {isSurveyVoteFlow ? (
                    <label className="grid grid-cols-1 gap-1.5 text-xs font-semibold text-foreground" htmlFor="meta-flow-test-survey-slug">
                      Slug o token público de encuesta
                      <Input
                        id="meta-flow-test-survey-slug"
                        type="text"
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        maxLength={160}
                        aria-describedby={surveyHelpId}
                        aria-invalid={surveyContextAuthorized ? false : surveyContextRejected ? true : undefined}
                        placeholder="presupuesto-participativo-2026"
                        value={surveySlug}
                        onChange={(event) => {
                          sendRequestSequence.current += 1;
                          setSurveySlug(event.target.value);
                          setSendConfirmation("");
                          setApprovedSendFingerprint("");
                          setSendResultMessage("");
                          setRecipientValidation("idle");
                          setSurveyContextValidation("idle");
                          setAuthorizedSurveyContext(null);
                        }}
                      />
                    </label>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={
                        !selectedFlowId ||
                        !recipientHasE164Shape ||
                        (isSurveyVoteFlow && !hasSurveySlug) ||
                        sendOperation !== null ||
                        operation !== null
                      }
                      onClick={() => sendTestFlow("dry")}
                    >
                      {sendOperation === "dry" ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
                      Validar envio
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!sendDryRunApproved || sendOperation !== null || operation !== null}
                      onClick={() => sendTestFlow("execute")}
                    >
                      {sendOperation === "execute" ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                      Enviar Flow de prueba
                    </Button>
                  </div>
                </div>
                <p
                  id={recipientHelpId}
                  className={`min-h-5 text-xs ${
                    recipientApproved ? "text-emerald-700 dark:text-emerald-300" : recipientRejected ? "text-destructive" : "text-muted-foreground"
                  }`}
                  aria-live="polite"
                  aria-atomic="true"
                >
                  {recipientHelpText}
                </p>
                {isSurveyVoteFlow ? (
                  <p
                    id={surveyHelpId}
                    className={`min-h-5 text-xs ${
                      surveyContextAuthorized
                        ? "text-emerald-700 dark:text-emerald-300"
                        : surveyContextRejected
                          ? "text-destructive"
                          : "text-muted-foreground"
                    }`}
                    aria-live="polite"
                    aria-atomic="true"
                  >
                    {surveyHelpText}
                  </p>
                ) : null}
              </div>
              {sendResultMessage ? (
                <p
                  className="mt-3 rounded-xl border border-border/60 bg-background/85 px-3 py-2 text-xs text-muted-foreground"
                  role="status"
                  aria-live="polite"
                  aria-atomic="true"
                >
                  {sendResultMessage}
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <EmptyState reason="No hay blueprints seguros disponibles para convertir en WhatsApp Flows." />
        )}
      </CardContent>
    </Card>
  );
};

const FlowRuntimePanel = ({ experience }: { experience: WhatsappExperienceV2 }) => {
  const runtime = asRecord(experience.flow_runtime);
  if (!Object.keys(runtime).length) return null;

  const summary = asRecord(runtime.summary);
  const families = asRecord(summary.families);
  const policy = asRecord(runtime.runtime_policy);
  const endpoints = asRecord(runtime.public_endpoints);
  const flows = asArray(runtime.flows).map(asRecord);
  const [flowsCortos, verFlows] = useListaCorta(flows.slice(0, 6), 2, "formularios");

  return (
    <Card className="border-border/60">
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Route className="h-4 w-4 text-primary" />
              Runtime de webviews transaccionales
            </CardTitle>
            <CardDescription>
              WhatsApp, widget y CRM comparten ejecución, callback, fallback y writeback operativo.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusPill tone={boolish(runtime.enabled) ? "ready" : "warning"}>
              {boolish(runtime.enabled) ? "Canal productivo" : "Setup pendiente"}
            </StatusPill>
            {runtime.contract_version ? <StatusPill>{String(runtime.contract_version)}</StatusPill> : null}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Metric label="Flows" value={formatNumber(summary.flows_total)} tone="ready" />
          <Metric label="Listos" value={formatNumber(summary.ready_flows)} tone="ready" />
          <Metric
            label="Adaptadores"
            value={formatNumber(summary.contract_ready_adapters)}
            tone={asNumber(summary.contract_ready_adapters) ? "warning" : "neutral"}
          />
          <Metric
            label="Pendientes"
            value={formatNumber(summary.adapter_pending)}
            tone={asNumber(summary.adapter_pending) ? "warning" : "ready"}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {Object.entries(families).map(([family, count]) => (
            <StatusPill key={family} tone={family === "claims" || family === "commerce" ? "ready" : "neutral"}>
              {formatKey(family)}: {formatNumber(count)}
            </StatusPill>
          ))}
          {boolish(policy.pause_conversation_while_webview_open) ? (
            <StatusPill tone="ready">pausa y resume chat</StatusPill>
          ) : null}
          {boolish(policy.no_sensitive_data_in_chat) ? <StatusPill tone="ready">sin datos sensibles en chat</StatusPill> : null}
        </div>

        {Object.keys(endpoints).length ? (
          <div className="grid grid-cols-1 gap-2 rounded-2xl border border-border/60 bg-muted/20 p-3 lg:grid-cols-2">
            {Object.entries(endpoints).slice(0, 6).map(([label, endpoint]) => (
              <EndpointLine key={label} label={formatKey(label)} value={String(endpoint || "")} />
            ))}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {flowsCortos.map((flow, index) => {
            const actions = asArray(flow.actions).map(asRecord);
            return (
              <div key={`${flow.id || "flow"}-${index}`} className="rounded-2xl border border-border/60 bg-background/85 p-4">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <StatusPill tone={boolish(flow.ready) ? "ready" : toneForQaStatus(flow.status)}>
                    {boolish(flow.ready) ? "ready" : formatKey(String(flow.status || "pending"))}
                  </StatusPill>
                  {flow.family ? <StatusPill>{formatKey(String(flow.family))}</StatusPill> : null}
                  {flow.surface ? <StatusPill>{formatKey(String(flow.surface))}</StatusPill> : null}
                </div>
                <p className="text-sm font-semibold text-foreground">{String(flow.label || flow.id || "Flow")}</p>
                {flow.url_template ? (
                  <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">{String(flow.url_template)}</p>
                ) : null}
                <div className="mt-3 grid grid-cols-1 gap-2">
                  {actions.slice(0, 3).map((action, actionIndex) => (
                    <div
                      key={`${action.id || "action"}-${actionIndex}`}
                      className="rounded-xl border border-border/60 bg-muted/20 px-3 py-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
                          {String(action.label || action.id || "accion")}
                        </p>
                        <StatusPill tone={String(action.implementation_status || "").includes("pending") ? "warning" : "ready"}>
                          {formatKey(String(action.implementation_status || "ready"))}
                        </StatusPill>
                      </div>
                      {action.endpoint || action.endpoint_template ? (
                        <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
                          {String(action.endpoint || action.endpoint_template)}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        {verFlows}
      </CardContent>
    </Card>
  );
};

const TemplateBlueprintPanel = ({
  experience,
  tenantSlug,
  canManageFlows,
}: {
  experience: WhatsappExperienceV2;
  tenantSlug?: string | null;
  canManageFlows: boolean;
}) => {
  const access = asRecord(experience.access);
  const accessKnown = Object.prototype.hasOwnProperty.call(access, "enabled");
  const accessEnabled = accessKnown ? boolish(access.enabled) : true;
  const templateCreationLocked = accessKnown && !accessEnabled;
  const lockedReason = readText(access.lock_reason_code) || readText(access.reason_code) || "plan_full_required";
  const lockedMessage =
    readText(access.message) ||
    "Las plantillas productivas de WhatsApp requieren plan Full y sender Meta/Twilio configurado.";
  const blueprint = experience.template_blueprint;
  const summary = asRecord(blueprint.registry_summary);
  const nextActions = asArray(blueprint.next_actions).map(asRecord);
  const groups: AnyRecord[] = Object.entries(asRecord(blueprint.operational_template_groups)).map(([id, value]) => ({
    id,
    ...asRecord(value),
  }));
  const metaStrategy = asRecord(blueprint.meta_business_strategy);
  const creationManifest = asRecord(blueprint.creation_manifest);
  const creationItems = asArray(creationManifest.items).map(asRecord);
  const creationTypes = asRecord(creationManifest.by_twilio_type);
  const creationFamilies = asRecord(creationManifest.by_content_family);
  const creationMetaSurfaces = asRecord(creationManifest.by_meta_surface);
  const metaReadiness = asRecord(creationManifest.meta_business_readiness);
  const webview = experience.webview_blueprint;
  const webviewSecurity = asRecord(webview.security);
  const webviewSummary = asRecord(webview.summary);
  const webviewFlows = asArray(webview.flows).map(asRecord);
  const qaPlaybook = experience.qa_playbook;
  const qaScenarios = asArray(qaPlaybook.scenarios).map(asRecord);
  const enPartes = useListasCortas();
  const [parte, setParte] = useState("resumen");
  const seVe = (id: string) => !enPartes || parte === id;
  const [webviewFlowsCortas, verVistas] = useListaCorta(webviewFlows.slice(0, 8), 2, "vistas");
  const [qaScenariosCortas, verPruebas] = useListaCorta(qaScenarios, 3, "pruebas");
  const [syncingTemplateId, setSyncingTemplateId] = useState<string | null>(null);
  const [syncResults, setSyncResults] = useState<Record<string, string>>({});
  const [templateConfirmations, setTemplateConfirmations] = useState<Record<string, string>>({});
  const [templateRuntimeGuards, setTemplateRuntimeGuards] = useState<Record<string, AnyRecord>>({});

  const handleTemplateSync = async (templateId: string, mode: "dry" | "execute" | "refresh") => {
    if (!templateId || !canManageFlows) return;
    if (mode === "execute" && !templateConfirmations[templateId]) {
      setSyncResults((current) => ({
        ...current,
        [templateId]: "Validá el payload primero para obtener la confirmación de ejecución.",
      }));
      return;
    }
    setSyncingTemplateId(`${templateId}:${mode}`);
    setSyncResults((current) => ({ ...current, [templateId]: "" }));
    try {
      const endpoint =
        mode === "refresh"
          ? "/api/admin/templates/twilio-content/refresh"
          : "/api/admin/templates/twilio-content/sync";
      const response = await apiFetch<unknown>(
        appendTenantToEndpoint(endpoint, tenantSlug),
        {
          method: "POST",
          tenantSlug: tenantSlug || undefined,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            template_id: templateId,
            dry_run: mode === "dry",
            submit_for_approval: true,
            ...(mode === "execute" ? { execute_confirmation: templateConfirmations[templateId] } : {}),
          }),
        },
      );
      const record = asRecord(response);
      const registry = asRecord(record.registry);
      const frontendContract = asRecord(record.frontend_contract);
      const operatorGuardrails = asRecord(record.operator_guardrails);
      const responseLocked =
        boolish(record.blocked) ||
        boolish(frontendContract.render_locked_state) ||
        boolish(frontendContract.hide_execute_controls) ||
        boolish(operatorGuardrails.requires_full_plan);
      const contentSid = readText(record.content_sid) || readText(registry.content_sid);
      const approvalStatus = readText(record.approval_status) || readText(registry.status);
      const executeConfirmation = readText(record.execute_confirmation);
      if (mode === "dry") {
        if (responseLocked) {
          setTemplateConfirmations((current) => {
            const next = { ...current };
            delete next[templateId];
            return next;
          });
          setTemplateRuntimeGuards((current) => ({
            ...current,
            [templateId]: {
              frontend_contract: frontendContract,
              operator_guardrails: operatorGuardrails,
              message: readText(asRecord(record.integration_access).message) || readText(record.message),
              locked_reason: readText(record.locked_reason) || readText(frontendContract.lock_reason_code),
            },
          }));
        } else if (executeConfirmation) {
          setTemplateConfirmations((current) => ({ ...current, [templateId]: executeConfirmation }));
          setTemplateRuntimeGuards((current) => {
            const next = { ...current };
            delete next[templateId];
            return next;
          });
        }
      }
      const message =
        mode === "dry"
          ? responseLocked
            ? `Payload visible, ejecución bloqueada: ${readText(asRecord(record.integration_access).message) || readText(record.locked_reason) || "requiere plan Full"}.`
            : "Payload validado contra el manifiesto Twilio. Confirmación lista para crear."
          : mode === "refresh"
            ? `Estado actualizado: ${approvalStatus || "sin estado"}${contentSid ? ` (${contentSid})` : ""}`
            : contentSid
              ? `ContentSid registrado: ${contentSid}`
              : "Plantilla sincronizada.";
      setSyncResults((current) => ({ ...current, [templateId]: message }));
    } catch (err) {
      if (err instanceof ApiError) {
        const body = asRecord(err.body);
        const frontendContract = asRecord(body.frontend_contract);
        const operatorGuardrails = asRecord(body.operator_guardrails);
        if (Object.keys(frontendContract).length || Object.keys(operatorGuardrails).length) {
          setTemplateConfirmations((current) => {
            const next = { ...current };
            delete next[templateId];
            return next;
          });
          setTemplateRuntimeGuards((current) => ({
            ...current,
            [templateId]: {
              frontend_contract: frontendContract,
              operator_guardrails: operatorGuardrails,
              message: readText(body.message),
              locked_reason: readText(body.locked_reason) || readText(frontendContract.lock_reason_code),
            },
          }));
        }
      }
      setSyncResults((current) => ({
        ...current,
        [templateId]: getErrorMessage(err, "No se pudo sincronizar la plantilla."),
      }));
    } finally {
      setSyncingTemplateId(null);
    }
  };

  if (!Object.keys(blueprint).length) return null;

  return (
    <Card className="border-border/60">
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-primary" />
              Plantillas, webviews y Meta
            </CardTitle>
            <CardDescription>{String(blueprint.provider || "twilio_content_api")}</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusPill tone={boolish(blueprint.enabled) ? "ready" : "warning"}>
              {boolish(blueprint.enabled) ? "Canal habilitado" : "Setup pendiente"}
            </StatusPill>
            {blueprint.channel ? <StatusPill>{String(blueprint.channel)}</StatusPill> : null}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {enPartes ? (
          <SolapasPanel nombre="Partes de crear y aprobar" variante="secundaria" panelId="plantillas-crear" activa={parte} onCambiar={setParte}
            solapas={[
              { id: "resumen", label: "Resumen" },
              ...(Object.keys(creationManifest).length ? [{ id: "crear", label: "Para crear" }] : []),
              { id: "usos", label: "Usos" },
              { id: "vistas", label: "Vistas web" },
              ...(qaScenarios.length ? [{ id: "pruebas", label: "Pruebas" }] : []),
            ]} />
        ) : null}
        <div id="plantillas-crear" role={enPartes ? "tabpanel" : undefined} aria-label={enPartes ? "Crear y aprobar" : undefined} className="space-y-4">
        <div hidden={!seVe("resumen")} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-6">
          <Metric label="Registradas" value={formatNumber(summary.total_registered)} tone="ready" />
          <Metric label="Aprobadas" value={formatNumber(summary.operational_approved)} tone="ready" />
          <Metric label="Pendientes" value={formatNumber(summary.operational_pending)} tone={asNumber(summary.operational_pending) ? "warning" : "neutral"} />
          <Metric label="Bloqueantes" value={formatNumber(summary.operational_blocking)} tone={asNumber(summary.operational_blocking) ? "danger" : "ready"} />
          <Metric label="Webviews" value={formatNumber(summary.operational_webviews)} />
          <Metric label="Flows" value={formatNumber(summary.operational_whatsapp_flow_candidates)} />
        </div>

        {nextActions.length ? (
          <div className="rounded-2xl border border-border/60 bg-muted/20 p-4">
            <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-foreground">Próximas acciones</p>
                <p className="text-xs text-muted-foreground">Ordenadas por severidad del contrato operativo.</p>
              </div>
              <StatusPill>{nextActions.length}</StatusPill>
            </div>
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
              {nextActions.slice(0, 6).map((action, index) => (
                <div key={`${action.id || "template"}-${index}`} className="rounded-2xl border border-border/60 bg-background/85 p-3">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <StatusPill tone={toneForSeverity(action.severity)}>{String(action.severity || "action")}</StatusPill>
                    {action.twilio_type ? <StatusPill>{String(action.twilio_type)}</StatusPill> : null}
                  </div>
                  <p className="text-sm font-semibold text-foreground">{String(action.friendly_name || action.id || "template")}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatKey(String(action.next_action || action.state || "review"))}</p>
                  {action.content_sid ? <p className="mt-2 break-all font-mono text-[11px] text-muted-foreground">{String(action.content_sid)}</p> : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}
        </div>

        <div hidden={!seVe("crear")} className="space-y-4">
        {Object.keys(creationManifest).length ? (
          <div className="rounded-2xl border border-border/60 bg-background/85 p-4">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-foreground">Manifiesto Twilio Content API</p>
                <p className="text-xs text-muted-foreground">
                  Payloads listos para crear, aprobar y registrar ContentSid sin depender de copiar textos a mano.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusPill>{formatNumber(creationManifest.templates_total)} templates</StatusPill>
                <StatusPill tone={asNumber(creationManifest.actionable_total) ? "warning" : "ready"}>
                  {formatNumber(creationManifest.actionable_total)} accionables
                </StatusPill>
              </div>
            </div>
            {Object.keys(creationTypes).length ? (
              <div className="mb-3 flex flex-wrap gap-2">
                {Object.entries(creationTypes).map(([type, count]) => (
                  <StatusPill key={type}>
                    {type}: {formatNumber(count)}
                  </StatusPill>
                ))}
                {Object.entries(creationFamilies).map(([family, count]) => (
                  <StatusPill key={family} tone={family === "cta_webview" ? "ready" : "neutral"}>
                    {formatKey(family)}: {formatNumber(count)}
                  </StatusPill>
                ))}
                {creationManifest.webview_ready_total !== undefined ? (
                  <StatusPill tone={asNumber(creationManifest.webview_ready_total) ? "ready" : "warning"}>
                    Webview ready: {formatNumber(creationManifest.webview_ready_total)}
                  </StatusPill>
                ) : null}
                {Object.entries(creationMetaSurfaces).map(([surface, count]) => (
                  <StatusPill key={surface} tone={surface === "whatsapp_flow" || surface === "commerce_catalog" ? "ready" : "neutral"}>
                    Meta {formatKey(surface)}: {formatNumber(count)}
                  </StatusPill>
                ))}
              </div>
            ) : null}
            {Object.keys(metaReadiness).length ? (
              <div className="mb-3 rounded-2xl border border-border/60 bg-muted/20 p-3">
                <div className="mb-2 flex flex-wrap gap-2">
                  <StatusPill tone="ready">Flows: {formatNumber(metaReadiness.whatsapp_flows_candidates)}</StatusPill>
                  <StatusPill>Catalogos: {formatNumber(metaReadiness.commerce_catalog_candidates)}</StatusPill>
                  <StatusPill>Pagos: {formatNumber(metaReadiness.payments_native_candidates)}</StatusPill>
                  <StatusPill tone="ready">CTA webview: {formatNumber(metaReadiness.cta_webview_candidates)}</StatusPill>
                </div>
                {metaReadiness.recommendation ? (
                  <p className="text-xs leading-5 text-muted-foreground">{String(metaReadiness.recommendation)}</p>
                ) : null}
              </div>
            ) : null}
            {templateCreationLocked ? (
              <div className="mb-3 rounded-2xl border border-amber-300/70 bg-amber-50 p-3 text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-50">
                <p className="text-sm font-semibold">Creación real bloqueada</p>
                <p className="mt-1 text-xs leading-5">{lockedMessage}</p>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold uppercase tracking-normal">
                  <StatusPill tone="warning">Plan {readText(access.required_plan) || "full"}</StatusPill>
                  <StatusPill>{formatKey(lockedReason)}</StatusPill>
                </div>
              </div>
            ) : null}
            {!canManageFlows ? (
              <div className="mb-3 rounded-lg border border-border/60 bg-muted/20 p-3">
                <p className="text-sm font-semibold text-foreground">Administración protegida</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Podés revisar el manifiesto y los estados. Validar, crear o refrescar plantillas requiere una cuenta administradora del tenant.
                </p>
              </div>
            ) : null}
            {creationItems.length ? (
              <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                {creationItems.slice(0, 4).map((item, index) => {
                  const createRequest = asRecord(item.create_request);
                  const createTypes = asRecord(createRequest.types);
                  const textType = asRecord(createTypes["twilio/text"]);
                  const approvalRequest = asRecord(item.approval_request);
                  const readiness = asRecord(item.readiness);
                  const capabilities = asRecord(item.action_capabilities);
                  const metaBusiness = asRecord(item.meta_business);
                  const templateId = String(item.id || "");
                  const dryKey = `${templateId}:dry`;
                  const executeKey = `${templateId}:execute`;
                  const runtimeGuard = asRecord(templateRuntimeGuards[templateId]);
                  const runtimeContract = asRecord(runtimeGuard.frontend_contract);
                  const runtimeOperatorGuardrails = asRecord(runtimeGuard.operator_guardrails);
                  const runtimeLocked =
                    boolish(runtimeContract.render_locked_state) ||
                    boolish(runtimeContract.hide_execute_controls) ||
                    boolish(runtimeOperatorGuardrails.requires_full_plan);
                  const effectiveTemplateLocked = templateCreationLocked || runtimeLocked;
                  const hasConfirmation = Boolean(templateConfirmations[templateId]);
                  const canExecuteTemplate = Boolean(templateId && hasConfirmation && !effectiveTemplateLocked && !syncingTemplateId);
                  const canRefreshTemplate = Boolean(templateId && !effectiveTemplateLocked && !syncingTemplateId);
                  return (
                    <div key={`${item.id || "manifest"}-${index}`} className="rounded-2xl border border-border/60 bg-muted/20 p-3">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <StatusPill tone={toneForSeverity(readiness.severity)}>{formatKey(String(readiness.state || "draft"))}</StatusPill>
                        <StatusPill>{String(item.twilio_type || "twilio/text")}</StatusPill>
                        {item.content_family ? <StatusPill>{formatKey(String(item.content_family))}</StatusPill> : null}
                        {approvalRequest.category ? <StatusPill>{String(approvalRequest.category)}</StatusPill> : null}
                        {boolish(capabilities.webview_ready) ? <StatusPill tone="ready">webview</StatusPill> : null}
                        {boolish(capabilities.requires_signed_url) ? <StatusPill tone="warning">URL firmada</StatusPill> : null}
                        {metaBusiness.recommended_surface ? <StatusPill tone="ready">Meta {formatKey(String(metaBusiness.recommended_surface))}</StatusPill> : null}
                      </div>
                      <p className="text-sm font-semibold text-foreground">
                        {String(item.friendly_name || createRequest.friendly_name || item.id || "template")}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {String(item.id || "template")} · {formatKey(String(readiness.next_action || "create_template"))}
                      </p>
                      <p className="mt-2 line-clamp-2 font-mono text-[11px] text-muted-foreground">
                        {String(textType.body || "body pendiente")}
                      </p>
                      {metaBusiness.recommended_surface ? (
                        <p className="mt-2 text-xs leading-5 text-muted-foreground">
                          Superficie sugerida: {formatKey(String(metaBusiness.recommended_surface))}
                          {boolish(metaBusiness.outside_24h_requires_approval) ? ". Requiere aprobación para recontacto fuera de 24h." : "."}
                        </p>
                      ) : null}
                      {canManageFlows ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="rounded-xl"
                            disabled={!templateId || Boolean(syncingTemplateId)}
                            onClick={() => handleTemplateSync(templateId, "dry")}
                          >
                            {syncingTemplateId === dryKey ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                            Validar payload
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            className="rounded-xl"
                            disabled={!canExecuteTemplate}
                            onClick={() => handleTemplateSync(templateId, "execute")}
                          >
                            {syncingTemplateId === executeKey ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                            Crear en Twilio
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="rounded-xl"
                            disabled={!canRefreshTemplate}
                            onClick={() => handleTemplateSync(templateId, "refresh")}
                          >
                            {syncingTemplateId === `${templateId}:refresh` ? (
                              <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                            ) : (
                              <RefreshCw className="mr-2 h-4 w-4" />
                            )}
                            Refrescar estado
                          </Button>
                        </div>
                      ) : null}
                      {runtimeLocked ? (
                        <p className="mt-2 rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-50">
                          {readText(runtimeGuard.message) ||
                            readText(asRecord(runtimeContract.copy).description) ||
                            "La ejecución real está bloqueada hasta habilitar el plan/canal productivo."}
                        </p>
                      ) : null}
                      {syncResults[templateId] ? (
                        <p className="mt-2 rounded-xl border border-border/60 bg-background/80 px-3 py-2 text-xs text-muted-foreground">
                          {syncResults[templateId]}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
        </div>

        <div hidden={!seVe("usos")} className="space-y-4">
        {groups.length ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {groups.slice(0, 6).map((group) => {
              const groupSummary = asRecord(group.summary);
              const blocking = asNumber(groupSummary.blocking) || 0;
              const pending = asNumber(groupSummary.pending) || 0;
              return (
                <div key={group.id} className="rounded-2xl border border-border/60 bg-background/80 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">{String(group.label || formatKey(group.id))}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{String(group.purpose || "templates")}</p>
                    </div>
                    <StatusPill tone={blocking ? "danger" : pending ? "warning" : "ready"}>
                      {blocking ? "Bloqueos" : pending ? "Pendiente" : "Listo"}
                    </StatusPill>
                  </div>
                  <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(5.75rem,1fr))] gap-2">
                    <Metric label="Total" value={formatNumber(groupSummary.total)} />
                    <Metric label="OK" value={formatNumber(groupSummary.approved)} tone="ready" />
                    <Metric label="Web" value={formatNumber(groupSummary.webviews)} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {Object.entries(metaStrategy).map(([key, value]) => {
            const strategy = asRecord(value);
            return (
              <div key={key} className="rounded-2xl border border-border/60 bg-muted/20 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{formatKey(key)}</p>
                <p className="mt-2 text-sm font-semibold text-foreground">{String(strategy.use_when || strategy.backend_contract || "Disponible")}</p>
                {Array.isArray(strategy.recommended_for) ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {strategy.recommended_for.slice(0, 4).map((item: unknown) => (
                      <StatusPill key={String(item)}>{formatKey(String(item))}</StatusPill>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        </div>

        <div hidden={!seVe("vistas")} className="space-y-4">
        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-foreground">Webviews seguros</p>
              <p className="mt-1 text-xs text-muted-foreground">{String(first(webview, ["entrypoints", "mode"]) || "whatsapp, widget, web")}</p>
            </div>
            <StatusPill tone={boolish(webview.enabled) ? "ready" : "warning"}>{boolish(webview.enabled) ? "Activo" : "Bloqueado"}</StatusPill>
          </div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
            <Metric label="Sesión firmada" value={boolish(webviewSecurity.signed_session_required) ? "Si" : "No"} tone={boolish(webviewSecurity.signed_session_required) ? "ready" : "warning"} />
            <Metric label="Webhook server" value={boolish(webviewSecurity.server_to_server_confirmation) ? "Si" : "No"} tone={boolish(webviewSecurity.server_to_server_confirmation) ? "ready" : "warning"} />
            <Metric label="Tarjeta en chat" value={boolish(webviewSecurity.card_data_in_chat_allowed) ? "Permitido" : "No"} tone={boolish(webviewSecurity.card_data_in_chat_allowed) ? "danger" : "ready"} />
            <Metric label="Plan full" value={boolish(webviewSecurity.requires_full_plan) ? "Requerido" : "No"} />
          </div>
          {webviewFlows.length ? (
            <div className="mt-4 rounded-2xl border border-border/60 bg-background/80 p-3">
              <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-foreground">Flujos transaccionales desde WhatsApp</p>
                  <p className="text-xs text-muted-foreground">
                    {formatNumber(webviewSummary.ready_flows)} de {formatNumber(webviewSummary.flows_total)} listos con sesión firmada.
                  </p>
                </div>
                <StatusPill>{formatNumber(webviewSummary.flows_total)} flows</StatusPill>
              </div>
              <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                {webviewFlowsCortas.map((flow) => {
                  const status = String(flow.status || "review");
                  const templateIds = asArray(flow.template_ids).map(String);
                  const confirmations = asArray(flow.server_confirmation).map(String);
                  const availability = asRecord(flow.availability);
                  const signedParams = asArray(flow.signed_params).map(String);
                  const executableContract = asRecord(flow.executable_contract);
                  const backendActions = asArray(executableContract.backend_actions).map(String);
                  const crmWritebacks = asArray(executableContract.crm_writebacks).map(String);
                  const qaAssertions = asArray(executableContract.qa_assertions).map(String);
                  const metaFlow = asRecord(flow.meta_flow_blueprint);
                  const metaScreens = asArray(metaFlow.screens).map(asRecord);
                  const dataContract = asArray(metaFlow.data_contract).map(String);
                  return (
                    <div key={String(flow.id)} className="rounded-2xl border border-border/60 bg-muted/20 p-3">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <StatusPill tone={status === "ready" ? "ready" : status.includes("blocked") ? "danger" : "warning"}>
                          {formatKey(status)}
                        </StatusPill>
                        <StatusPill>{String(flow.surface || "webview")}</StatusPill>
                        {availability.outside_hours_mode ? (
                          <StatusPill tone="ready">{formatKey(String(availability.outside_hours_mode))}</StatusPill>
                        ) : null}
                      </div>
                      <p className="text-sm font-semibold text-foreground">{String(flow.label || flow.id)}</p>
                      <p className="mt-1 break-all text-xs text-muted-foreground">{String(flow.url_template || "-")}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {templateIds.slice(0, 3).map((item) => (
                          <StatusPill key={item}>{formatKey(item)}</StatusPill>
                        ))}
                      </div>
                      {signedParams.length ? (
                        <p className="mt-3 text-[11px] text-muted-foreground">
                          Firma: {signedParams.slice(0, 3).map(formatKey).join(" + ")}
                        </p>
                      ) : null}
                      {backendActions.length || crmWritebacks.length || qaAssertions.length ? (
                        <div className="mt-3 rounded-xl border border-primary/15 bg-primary/5 p-2">
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <StatusPill tone="ready">Contrato ejecutable</StatusPill>
                            {executableContract.contract_version ? (
                              <StatusPill>{formatKey(String(executableContract.contract_version))}</StatusPill>
                            ) : null}
                          </div>
                          {backendActions.length ? (
                            <p className="text-[11px] text-muted-foreground">
                              Backend: {backendActions.slice(0, 3).map(formatKey).join(" + ")}
                            </p>
                          ) : null}
                          {crmWritebacks.length ? (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              CRM: {crmWritebacks.slice(0, 3).map(formatKey).join(" + ")}
                            </p>
                          ) : null}
                          {qaAssertions.length ? (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              QA: {qaAssertions.slice(0, 2).map(formatKey).join(" + ")}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                      {metaScreens.length ? (
                        <div className="mt-3 rounded-xl border border-border/60 bg-background/80 p-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusPill tone="ready">Meta Flow</StatusPill>
                            {metaFlow.category ? <StatusPill>{formatKey(String(metaFlow.category))}</StatusPill> : null}
                            {metaFlow.endpoint_mode ? <StatusPill>{formatKey(String(metaFlow.endpoint_mode))}</StatusPill> : null}
                          </div>
                          <div className="mt-2 grid grid-cols-1 gap-1">
                            {metaScreens.slice(0, 3).map((screen) => (
                              <div key={String(screen.id)} className="flex items-center justify-between gap-2 rounded-lg bg-muted/30 px-2 py-1 text-[11px]">
                                <span className="font-semibold text-foreground">{String(screen.title || screen.id)}</span>
                                <span className="text-muted-foreground">{formatKey(String(screen.id || ""))}</span>
                              </div>
                            ))}
                          </div>
                          {dataContract.length ? (
                            <p className="mt-2 text-[11px] text-muted-foreground">
                              Datos: {dataContract.slice(0, 4).map(formatKey).join(" + ")}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                      {confirmations.length ? (
                        <p className="mt-3 text-[11px] text-muted-foreground">
                          Confirma: {confirmations.slice(0, 2).map(formatKey).join(" + ")}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              {verVistas}
            </div>
          ) : null}
        </div>
        </div>

        <div hidden={!seVe("pruebas")} className="space-y-4">
        {qaScenarios.length ? (
          <div className="rounded-2xl border border-border/60 bg-background/85 p-4">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-foreground">Matriz QA de WhatsApp</p>
                <p className="text-xs text-muted-foreground">
                  Reclamos, pedidos, colegios, encuestas y webviews conectados a pruebas reproducibles.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusPill tone={asNumber(qaPlaybook.ready_count) ? "ready" : "warning"}>
                  {formatNumber(qaPlaybook.ready_count)} listos
                </StatusPill>
                <StatusPill tone={asNumber(qaPlaybook.meta_flow_ready_count) ? "ready" : "warning"}>
                  {formatNumber(qaPlaybook.meta_flow_ready_count)} Meta Flow
                </StatusPill>
                <StatusPill>{formatNumber(qaPlaybook.scenario_count)} escenarios</StatusPill>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
              {qaScenariosCortas.map((scenario) => {
                const templateState = asRecord(scenario.template_state);
                const webviewState = asRecord(scenario.webview_state);
                const metaCoverage = asRecord(scenario.meta_flow_coverage);
                const scriptCases = asArray(scenario.script_cases).map(String);
                const metaScreens = asArray(metaCoverage.screens).map(String);
                const metaData = asArray(metaCoverage.data_contract).map(String);
                return (
                  <div key={String(scenario.id)} className="rounded-2xl border border-border/60 bg-muted/20 p-3">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <StatusPill tone={toneForQaStatus(scenario.status)}>{formatKey(String(scenario.status || "review"))}</StatusPill>
                      <StatusPill>{formatKey(String(scenario.entrypoint || "whatsapp"))}</StatusPill>
                      {webviewState.status ? <StatusPill>{formatKey(String(webviewState.status))}</StatusPill> : null}
                      {boolish(metaCoverage.ready) ? <StatusPill tone="ready">Meta Flow</StatusPill> : null}
                    </div>
                    <p className="text-sm font-semibold text-foreground">{String(scenario.label || scenario.id)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {asArray(scenario.covers).slice(0, 5).map(String).map(formatKey).join(" / ")}
                    </p>
                    <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(5.75rem,1fr))] gap-2">
                      <Metric label="Templates OK" value={formatNumber(templateState.approved)} tone={asNumber(templateState.blocking) ? "danger" : "ready"} />
                      <Metric label="Bloqueos" value={formatNumber(templateState.blocking)} tone={asNumber(templateState.blocking) ? "danger" : "ready"} />
                      <Metric label="Casos QA" value={formatNumber(scriptCases.length)} />
                    </div>
                    {scriptCases.length ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {scriptCases.slice(0, 4).map((item) => (
                          <StatusPill key={item}>{formatKey(item)}</StatusPill>
                        ))}
                      </div>
                    ) : null}
                    {metaScreens.length ? (
                      <div className="mt-3 rounded-xl border border-border/60 bg-background/80 p-2 text-[11px]">
                        <div className="flex flex-wrap gap-2">
                          {metaCoverage.flow_name ? <StatusPill tone="ready">{String(metaCoverage.flow_name)}</StatusPill> : null}
                          {metaCoverage.endpoint_mode ? <StatusPill>{formatKey(String(metaCoverage.endpoint_mode))}</StatusPill> : null}
                        </div>
                        <p className="mt-2 text-muted-foreground">Pantallas: {metaScreens.slice(0, 4).map(formatKey).join(" + ")}</p>
                        {metaData.length ? (
                          <p className="mt-1 text-muted-foreground">Datos: {metaData.slice(0, 4).map(formatKey).join(" + ")}</p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
            {verPruebas}
            {qaPlaybook.local_command ? (
              <p className="mt-3 rounded-xl border border-border/60 bg-muted/30 px-3 py-2 font-mono text-[11px] text-muted-foreground">
                {String(qaPlaybook.local_command)}
              </p>
            ) : null}
          </div>
        ) : null}
        </div>
        </div>
      </CardContent>
    </Card>
  );
};

const TrackingExperienceResult = ({ result }: { result: AnyRecord }) => {
  const source = asRecord(first(result, ["data", "experience", "tracking"]) || result);
  const current = asRecord(first(source, ["current_status", "current", "status_detail"]));
  const timelineSource = first(source, ["timeline", "events", "milestones", "items"]);
  const timeline = asArray(timelineSource);
  const renderContract = asRecord(
    first(source, ["render_contract", "map_contract", "tracking_contract"]),
  );
  const map = asRecord(first(source, ["map", "tracking_map", "geo", "location"]));
  const coordinates = readLatLng(
    first(map, ["current_status", "current", "point", "location"]),
    map,
    first(source, ["location", "current_location", "destination_or_claim_location"]),
    current,
  );
  const timelineLabels = timeline.map((item, index) => {
    const event = typeof item === "string" ? { label: item } : asRecord(item);
    return String(first(event, ["label", "title", "status", "event_name", "name"]) || `Evento ${index + 1}`);
  });
  const progressPercent = timeline.length
    ? Math.min(100, Math.max(12, Math.round(((timeline.length - 1) / Math.max(timeline.length, 1)) * 100)))
    : 0;
  const title =
    readText(first(source, ["title", "label", "headline", "message_body"])) ||
    readText(first(current, ["label", "status", "title"])) ||
    "Tracking experience";

  return (
    <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {String(first(source, ["contract_version", "kind", "type"]) || "api.public.tracking.experience")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {source.request_id ? <StatusPill>{String(source.request_id)}</StatusPill> : null}
          {first(source, ["status", "state"]) ? (
            <StatusPill tone="ready">{String(first(source, ["status", "state"]))}</StatusPill>
          ) : null}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <Metric label="Actual" value={String(first(current, ["label", "status", "title"]) || first(source, ["current_status", "status"]) || "-")} tone="ready" />
        <Metric label="Mapa" value={String(first(renderContract, ["fallback_when_no_coordinates"]) || first(map, ["state", "status"]) || "timeline_only")} />
        <Metric label="Eventos" value={formatNumber(timeline.length)} />
      </div>

      {timelineLabels.length > 1 ? (
        <div className="mt-4 rounded-2xl border border-border/60 bg-background/80 p-3">
          <div className="mb-2 flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className="font-semibold uppercase tracking-[0.14em]">Progreso</span>
            <span>{progressPercent}%</span>
          </div>
          <Progress aria-label="Progreso" value={progressPercent} className="h-2" />
          <div className="mt-3 flex flex-wrap gap-2">
            {timelineLabels.slice(0, 6).map((label, index) => (
              <span key={`${label}-${index}`} className="rounded-full border border-border/60 bg-muted/30 px-2.5 py-1 text-[11px] font-semibold">
                {label}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {coordinates ? (
        <div className="mt-4 overflow-hidden rounded-2xl border border-border/60 bg-background">
          <div className="relative h-40 bg-[linear-gradient(90deg,hsl(var(--muted))_1px,transparent_1px),linear-gradient(0deg,hsl(var(--muted))_1px,transparent_1px)] bg-[size:28px_28px]">
            <div className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow-[0_0_0_10px_hsl(var(--primary)/0.16)]" />
            <div className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full border border-primary/30" />
            <div className="absolute bottom-3 left-3 rounded-xl border bg-background/90 px-3 py-2 text-xs font-semibold shadow-sm">
              {coordinates.lat.toFixed(5)}, {coordinates.lng.toFixed(5)}
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-dashed border-border/70 bg-background/70 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <MapPinned className="h-4 w-4 text-primary" />
            {String(first(renderContract, ["fallback_when_no_coordinates"]) || "timeline_only")}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            No hay coordenadas renderizables; se mantiene el seguimiento por timeline.
          </p>
        </div>
      )}

      {timeline.length > 0 ? (
        <div className="mt-4 rounded-2xl border border-border/60 bg-background/80 p-3">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Timeline</p>
          <div className="space-y-2">
            {timeline.slice(0, 8).map((item, index) => {
              const event = typeof item === "string" ? { label: item } : asRecord(item);
              const label = String(first(event, ["label", "title", "status", "event_name", "name"]) || `Evento ${index + 1}`);
              const detail = first(event, ["description", "detail", "message", "timestamp", "created_at", "at"]);
              return (
                <div key={`${label}-${index}`} className="flex gap-3 rounded-xl border border-border/50 bg-muted/20 px-3 py-2">
                  <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${index === 0 ? "animate-pulse bg-primary" : "bg-muted-foreground/40"}`} />
                  <div>
                    <p className="text-sm font-medium text-foreground">{label}</p>
                    {detail ? <p className="mt-0.5 text-xs text-muted-foreground">{String(detail)}</p> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
};

const TrackingExperienceLookup = ({
  claims,
  orders,
  tenantSlug,
}: {
  claims: AnyRecord;
  orders: AnyRecord;
  tenantSlug?: string | null;
}) => {
  const [kind, setKind] = useState<"claim" | "order">("claim");
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnyRecord | null>(null);

  const endpoint = useMemo(
    () =>
      buildTrackingExperienceEndpoint({
        template: kind === "claim" ? claims.experience_endpoint : orders.experience_endpoint,
        kind,
        code: code.trim() || "{code}",
        pin: pin.trim() || "{pin}",
        tenantSlug,
      }),
    [claims.experience_endpoint, code, kind, orders.experience_endpoint, pin, tenantSlug],
  );

  const canSubmit = code.trim().length > 0 && !loading;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const path = buildTrackingExperienceEndpoint({
        template: kind === "claim" ? claims.experience_endpoint : orders.experience_endpoint,
        kind,
        code: code.trim(),
        pin: pin.trim(),
        tenantSlug,
      });
      const response = await apiFetch<unknown>(path, {
        method: "GET",
        skipAuth: true,
        omitCredentials: true,
        tenantSlug: tenantSlug || undefined,
        sendAnonId: true,
      });
      setResult(asRecord(response));
    } catch (err) {
      setError(getErrorMessage(err, "No se pudo cargar el tracking público."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-border/60 bg-muted/20 p-4">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-foreground">Tracking experience</p>
          <p className="mt-1 text-xs text-muted-foreground">Usa la experiencia pública principal para reclamos y pedidos.</p>
        </div>
        <StatusPill>{kind}</StatusPill>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 items-end gap-2 md:grid-cols-[160px_1fr_140px_auto]">
        <Campo etiqueta="Qué seguir"><select
          value={kind}
          onChange={(event) => setKind(event.target.value === "order" ? "order" : "claim")}
          className="h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground"
        >
          <option value="claim">Reclamo</option>
          <option value="order">Pedido</option>
        </select></Campo>
        <Campo etiqueta="Código"><input
          value={code}
          onChange={(event) => setCode(event.target.value)}
          className="h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground"
        /></Campo>
        <Campo etiqueta="PIN (solo reclamos)"><input
          value={pin}
          onChange={(event) => setPin(event.target.value)}
          disabled={kind === "order"}
          className="h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground disabled:opacity-50"
        /></Campo>
        <Button type="submit" disabled={!canSubmit} className="rounded-xl">
          {loading ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
          Probar
        </Button>
      </form>

      <EndpointLine label="Endpoint efectivo" value={endpoint} />

      {error ? (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:border-red-400/30 dark:text-red-200">
          {error}
        </div>
      ) : null}
      {result ? (
        <div className="mt-3">
          <TrackingExperienceResult result={result} />
        </div>
      ) : null}
    </div>
  );
};

const TrackingContract = ({
  experience,
  tenantSlug,
}: {
  experience: WhatsappExperienceV2;
  tenantSlug?: string | null;
}) => {
  const tracking = experience.tracking;
  const claims = asRecord(tracking.claims);
  const orders = asRecord(tracking.orders);
  const courierMap = asRecord(tracking.courier_style_map);
  const renderContract = asRecord(courierMap.render_contract);
  const milestones = asRecord(tracking.milestones);
  const claimMilestones = asArray(milestones.claim).map(String);
  const orderMilestones = asArray(milestones.order).map(String);
  const layers = asArray(renderContract.layers).map(String);
  const animations = asArray(renderContract.animations).map(String);

  return (
    <Card className="border-border/60">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Route className="h-4 w-4 text-primary" />
          Tracking tipo courier
        </CardTitle>
        <CardDescription>{String(renderContract.type || "tracking_map_timeline")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <EndpointLine label="Experience reclamo" value={claims.experience_endpoint} />
          <EndpointLine label="Experience pedido" value={orders.experience_endpoint} />
          <EndpointLine label="Estado reclamo legacy" value={claims.public_status_alias || claims.public_status_endpoint} />
          <EndpointLine label="Estado pago/pedido" value={orders.payment_status_endpoint} />
          <EndpointLine label="Tracking reclamo" value={claims.tracking_page_template} />
          <EndpointLine label="Tracking pedido" value={orders.tracking_page_template} />
        </div>

        <div className="rounded-2xl border border-border/60 p-4">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <StatusPill tone={boolish(courierMap.enabled) ? "ready" : "neutral"}>
              {boolish(courierMap.enabled) ? "Mapa listo" : "Timeline only"}
            </StatusPill>
            <StatusPill>{String(renderContract.fallback_when_no_coordinates || "timeline_only")}</StatusPill>
          </div>
          <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-2xl border border-border/60 bg-muted/20 p-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Layers</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(layers.length ? layers : ["timeline_events"]).map((layer) => (
                  <StatusPill key={layer}>{formatKey(layer)}</StatusPill>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-border/60 bg-muted/20 p-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Animaciones</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(animations.length ? animations : ["status_transition"]).map((animation) => (
                  <StatusPill key={animation}>{formatKey(animation)}</StatusPill>
                ))}
              </div>
            </div>
          </div>
          <MilestoneRail label="Claim" items={claimMilestones} />
          <MilestoneRail label="Order" items={orderMilestones} />
        </div>

        <TrackingExperienceLookup claims={claims} orders={orders} tenantSlug={tenantSlug || readText(experience.tenant.slug)} />
      </CardContent>
    </Card>
  );
};

const MilestoneRail = ({ label, items }: { label: string; items: string[] }) => {
  if (!items.length) return null;
  return (
    <div className="mb-4 last:mb-0">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((item, index) => (
          <div key={`${label}-${item}`} className="flex items-center gap-2 rounded-full border border-border/60 bg-background px-3 py-1.5 text-xs">
            <span className={`h-2.5 w-2.5 rounded-full ${index === 0 ? "animate-pulse bg-primary" : "bg-muted-foreground/40"}`} />
            {formatKey(item)}
          </div>
        ))}
      </div>
    </div>
  );
};

export type WhatsappHubVista = "mapa" | "conexion" | "salud" | "limites" | "crear" | "estudio" | "meta" | "ejecucion" | "conversacion" | "contenidos" | "seguimiento";

export default function WhatsappOperationsHub({
  tenantSlug,
  initialExperience,
  canManageFlows = false,
  vista,
  onIr,
}: {
  tenantSlug?: string | null;
  initialExperience?: WhatsappExperienceV2 | AnyRecord | null;
  canManageFlows?: boolean;
  /** One part at a time, for the screen with tabs. Without it, everything is drawn one below the other. */
  vista?: WhatsappHubVista | null;
  /** Opens another part, from the channel map. */
  onIr?: (vista: string) => void;
}) {
  const visitadas = useRef(new Set<WhatsappHubVista>());
  const initial = useMemo(
    () => (initialExperience ? normalizeWhatsappExperienceV2(initialExperience) : null),
    [initialExperience],
  );
  const [experience, setExperience] = useState<WhatsappExperienceV2 | null>(initial);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);

  const loadExperience = async () => {
    if (!tenantSlug && initial) return;
    setLoading(!experience);
    setError(null);
    try {
      const response = await getWhatsappExperienceV2(tenantSlug);
      setExperience(response);
    } catch (err) {
      setError(getErrorMessage(err, "No se pudo cargar WhatsApp Operations."));
      if (!initial) setExperience(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initial) {
      setExperience(initial);
      setLoading(false);
    }
    loadExperience();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSlug, initialExperience]);

  if (loading) {
    return (
      <div className="rounded-3xl border border-border/60 bg-background/80 p-6 text-sm text-muted-foreground">
        Cargando WhatsApp Operations...
      </div>
    );
  }

  if (!experience) {
    return (
      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageCircle className="h-4 w-4 text-primary" />
            WhatsApp Operations
          </CardTitle>
          <CardDescription>{error || "Sin experiencia de WhatsApp disponible."}</CardDescription>
        </CardHeader>
        <CardContent>
          <EmptyState reason={error} />
          <Button type="button" variant="outline" size="sm" className="mt-4" onClick={loadExperience}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Reintentar
          </Button>
        </CardContent>
      </Card>
    );
  }

  const channelEnabled = boolish(experience.channel.enabled);
  const refreshSeconds = first(experience.frontend_contract, ["primary_refresh_seconds"]);

  const studio = (
    <>
      <WorkflowStudioReadinessCard contract={experience.workflow_studio} />
      {canManageFlows ? (
        <WorkflowStudioControlPlanePanel
          contract={experience.workflow_studio}
          expectedTenantSlug={tenantSlug || readText(experience.tenant.slug)}
        />
      ) : null}
    </>
  );

  if (vista) {
    const { catalog, surveys_votings: surveys } = experience.content_modules;
    const claims = asRecord(experience.tracking.claims);
    const orders = asRecord(experience.tracking.orders);
    const partes: Record<WhatsappHubVista, () => React.ReactNode> = {
      mapa: () => (
        <>
          <MapaDelCanal
            canalActivo={channelEnabled}
            canalDetalle={channelEnabled ? "El número está conectado y recibe mensajes." : "El número todavía no está conectado."}
            entradasActivas={Object.values(asRecord(experience.conversation_intelligence.inputs)).some((value) => boolish(asRecord(value).enabled))}
            ramas={[
              { id: "reclamos", label: "Reclamos", activo: Boolean(claims.experience_endpoint) },
              { id: "pedidos", label: "Pedidos", activo: Boolean(orders.experience_endpoint) },
              ...(catalog ? [{ id: "catalogo" as const, label: "Catálogo", activo: boolish(asRecord(catalog).enabled) }] : []),
              ...(surveys ? [{ id: "encuestas" as const, label: "Encuestas", activo: boolish(asRecord(surveys).enabled) }] : []),
            ]}
            onIr={(destino) => onIr?.(destino)}
          />
          {!channelEnabled ? <SetupChecklist experience={experience} /> : null}
        </>
      ),
      conexion: () => <ChannelConfigurationPanel experience={experience} />,
      salud: () => <ChannelHealth experience={experience} tenantSlug={tenantSlug} canManageFlows={canManageFlows} />,
      limites: () => <EnterpriseRules experience={experience} />,
      crear: () => <TemplateBlueprintPanel experience={experience} tenantSlug={tenantSlug} canManageFlows={canManageFlows} />,
      estudio: () => studio,
      meta: () => <MetaPlatformPanel experience={experience} tenantSlug={tenantSlug} canManageFlows={canManageFlows} />,
      ejecucion: () => <FlowRuntimePanel experience={experience} />,
      conversacion: () => <ConversationCapabilities experience={experience} />,
      contenidos: () => <ContentModules experience={experience} />,
      seguimiento: () => <TrackingContract experience={experience} tenantSlug={tenantSlug} />,
    };
    // A part already opened stays mounted, hidden: what was typed there is still there on the way back.
    visitadas.current.add(vista);
    return (
      <ListasCortas value>
        {[...visitadas.current].map((id) => (
          <div key={id} hidden={id !== vista} className="space-y-4">{partes[id]()}</div>
        ))}
      </ListasCortas>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-[28px] border border-border/60 bg-background/90 p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.2em] text-primary">Operación de WhatsApp</p>
          <h2 className="mt-1 text-2xl font-black tracking-tight">Hub operativo del canal</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {String(experience.frontend_contract.render_as || experience.contract_version || "whatsapp.experience.v1")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusPill tone={channelEnabled ? "ready" : "warning"}>{channelEnabled ? "Activo" : "En configuración"}</StatusPill>
          {refreshSeconds ? <StatusPill>Se actualiza cada {String(refreshSeconds)} s</StatusPill> : null}
          {experience.request_id ? <StatusPill>{experience.request_id}</StatusPill> : null}
        </div>
      </div>

      <ChannelConfigurationPanel experience={experience} />
      {!channelEnabled ? <SetupChecklist experience={experience} /> : null}
      <ChannelHealth experience={experience} tenantSlug={tenantSlug} canManageFlows={canManageFlows} />
      <EnterpriseRules experience={experience} />
      {studio}
      <ConversationCapabilities experience={experience} />
      <ContentModules experience={experience} />
      <MetaPlatformPanel experience={experience} tenantSlug={tenantSlug} canManageFlows={canManageFlows} />
      <TemplateBlueprintPanel experience={experience} tenantSlug={tenantSlug} canManageFlows={canManageFlows} />
      <FlowRuntimePanel experience={experience} />
      <TrackingContract experience={experience} tenantSlug={tenantSlug} />
    </section>
  );
}
