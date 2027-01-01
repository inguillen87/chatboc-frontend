import React from 'react';
import {
  AlertTriangle,
  Bot,
  BrainCircuit,
  CheckCircle2,
  Copy,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tags,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { enterpriseService, type TicketAiEnrichmentResponse } from '@/services/enterpriseService';
import {
  getTenantTicketAiEnrichment,
  isTicketAiEnrichmentUnavailable,
  isTenantTicketV2,
  summarizeTicketFetchError,
} from '@/services/ticketService';
import type { Ticket } from '@/types/tickets';
import { cn } from '@/lib/utils';
import { dispatchTicketAiDraft } from './aiDraftEvents';
import { formatTicketDisplayLabel, replaceTicketVocabulary } from '@/utils/ticketStatus';

type RecordLike = Record<string, unknown>;

interface AiAssistPanelProps {
  ticket: Ticket;
  autoRefreshDelayMs?: number;
}

const AI_ASSIST_AUTO_REFRESH_DELAY_MS = 2400;

const asRecord = (value: unknown): RecordLike => (
  value && typeof value === 'object' && !Array.isArray(value) ? (value as RecordLike) : {}
);

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const asString = (value: unknown): string => {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string') return value.trim();
  return '';
};

const asBoolean = (value: unknown): boolean => value === true || value === 'true' || value === 1 || value === '1';

const asScore = (value: unknown): number | null => {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.min(1, parsed));
};

const humanizeToken = (value: unknown): string => {
  const normalized = asString(value)
    .replace(/^(signal|sentiment|intent):/i, '')
    .trim();
  return formatTicketDisplayLabel(normalized, 'Dato disponible');
};

const formatPercent = (score: number | null): string | null => (
  score === null ? null : `${Math.round(score * 100)}%`
);

const providerLabel = (provider: unknown): string => {
  const normalized = asString(provider).toLowerCase();
  if (normalized === 'deterministic_local_fallback') return 'IA local deterministica';
  if (normalized === 'huggingface_zero_shot') return 'Hugging Face zero-shot';
  if (normalized === 'huggingface') return 'Hugging Face';
  return normalized ? 'Asistencia automática' : '';
};

const providerModeFromPayload = (provider: RecordLike): { label: string; fallbackReason?: string } => {
  const nestedProviders = ['category', 'priority', 'operational_signals', 'sentiment', 'intent']
    .map((key) => asRecord(provider[key]))
    .filter((record) => Object.keys(record).length > 0);
  const providerValues = nestedProviders.map((record) => asString(record.provider)).filter(Boolean);
  const fallbackReason = nestedProviders.map((record) => asString(record.fallback_reason)).find(Boolean);

  if (providerValues.includes('deterministic_local_fallback')) {
    return { label: 'IA local deterministica', fallbackReason };
  }
  if (providerValues.includes('huggingface_zero_shot')) {
    return { label: 'Hugging Face zero-shot', fallbackReason };
  }
  return { label: providerLabel(provider.provider_family) || 'IA operativa', fallbackReason };
};

const AI_ENRICHMENT_UNAVAILABLE_COPY =
  'La asistencia automática no está disponible por el momento. El caso y la conversación siguen funcionando.';

const normalizeRisk = (risk: string): string => {
  const normalized = risk.toLowerCase().trim();
  if (['critico', 'critical', 'urgente'].includes(normalized)) return 'critico';
  if (['alto', 'alta', 'high'].includes(normalized)) return 'alto';
  if (['medio', 'media', 'medium'].includes(normalized)) return 'medio';
  if (['bajo', 'baja', 'low'].includes(normalized)) return 'bajo';
  return normalized || 'sin_senal';
};

const riskStyles: Record<string, { label: string; className: string; iconClassName: string; progress: number }> = {
  critico: {
    label: 'Riesgo critico',
    className: 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-200',
    iconClassName: 'text-red-500',
    progress: 94,
  },
  alto: {
    label: 'Riesgo alto',
    className: 'border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-200',
    iconClassName: 'text-orange-500',
    progress: 78,
  },
  medio: {
    label: 'Riesgo medio',
    className: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-200',
    iconClassName: 'text-amber-500',
    progress: 56,
  },
  bajo: {
    label: 'Riesgo bajo',
    className: 'border-primary/25 bg-primary/5 text-foreground',
    iconClassName: 'text-primary',
    progress: 28,
  },
  sin_senal: {
    label: 'Sin señal critica',
    className: 'border-slate-500/20 bg-slate-500/10 text-slate-700 dark:text-slate-200',
    iconClassName: 'text-slate-500',
    progress: 12,
  },
};

const normalizeActions = (...sources: unknown[]): Array<{ id: string; label: string; priority?: string }> => {
  const seen = new Set<string>();
  const actions: Array<{ id: string; label: string; priority?: string }> = [];

  sources.forEach((source) => {
    asArray(source).forEach((item, index) => {
      const record = asRecord(item);
      const label = typeof item === 'string'
        ? item.trim()
        : asString(record.label || record.title || record.name || record.id);
      if (!label) return;
      const id = asString(record.id || record.action_id || record.key) || label || `action-${index}`;
      const dedupeKey = id.toLowerCase();
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      actions.push({
        id,
        label: formatTicketDisplayLabel(label, 'Acción sugerida'),
        priority: asString(record.priority || record.severity) || undefined,
      });
    });
  });

  return actions;
};

const extractHints = (payload: TicketAiEnrichmentResponse | null) => {
  const provider = asRecord(payload?.huggingface);
  const providerHints = asRecord(provider.crm_hints);
  return {
    ...providerHints,
    ...asRecord(payload?.crm_hints),
  };
};

const buildSignalRows = (payload: TicketAiEnrichmentResponse | null) => {
  const provider = asRecord(payload?.huggingface);
  const category = asRecord(provider.category);
  const priority = asRecord(provider.priority);
  const sentiment = asRecord(provider.sentiment);
  const intent = asRecord(provider.intent);

  const rows = [
    {
      label: 'Categoría sugerida',
      value: asString(category.categoria || category.label),
      score: asScore(category.score),
      provider: asString(category.provider),
    },
    {
      label: 'Prioridad IA',
      value: asString(priority.prioridad || priority.label),
      score: asScore(priority.score),
      provider: asString(priority.provider),
    },
    {
      label: 'Sentimiento',
      value: asString(sentiment.label || sentiment.sentiment),
      score: asScore(sentiment.score),
      provider: asString(sentiment.provider),
    },
    {
      label: 'Intención pyme',
      value: asString(intent.label || intent.intent),
      score: asScore(intent.score),
      provider: asString(intent.provider),
    },
  ];

  return rows.filter((row) => row.value);
};

const extractOperatorBrief = (payload: TicketAiEnrichmentResponse | null): RecordLike => {
  const provider = asRecord(payload?.huggingface);
  const hints = extractHints(payload);
  const candidates = [
    asRecord(payload?.operator_brief),
    asRecord(provider.operator_brief),
    asRecord(hints.operator_brief),
  ];

  return candidates.find((record) => (
    asString(record.summary) ||
    asString(record.recommended_first_reply) ||
    asString(record.routing_hint) ||
    asArray(record.checklist).length > 0
  )) || {};
};

const extractPersistedTicketEnrichment = (ticketRecord: RecordLike): TicketAiEnrichmentResponse | null => {
  const extra = asRecord(ticketRecord.datos_extra);
  const directPayload = asRecord(ticketRecord.ai_enrichment);
  const nestedPayload = asRecord(extra.ai_enrichment);
  const payload = Object.keys(directPayload).length ? directPayload : nestedPayload;

  if (!Object.keys(payload).length) return null;

  const ticketHints = {
    ...asRecord(ticketRecord.ai_hints),
    ...asRecord(extra.ai_hints),
    ...asRecord(payload.crm_hints),
  };
  const ticketOperatorBrief = {
    ...asRecord(ticketRecord.ai_operator_brief),
    ...asRecord(extra.ai_operator_brief),
    ...asRecord(payload.operator_brief),
  };

  return {
    ...payload,
    crm_hints: Object.keys(ticketHints).length ? ticketHints : payload.crm_hints,
    operator_brief: Object.keys(ticketOperatorBrief).length ? ticketOperatorBrief : payload.operator_brief,
  } as TicketAiEnrichmentResponse;
};

type OperatorChecklistItem = { id: string; label: string; priority: string; done: boolean };
type TicketAiRequestContext = {
  ticketId: string;
  tenantSlug: string | undefined;
  scope: string;
  requestTicketType: string;
};
type OperatorReplyContext = TicketAiRequestContext & { reply: string };
type ScopedEnrichment = {
  context: TicketAiRequestContext;
  persistedSource: TicketAiEnrichmentResponse | null;
  payload: TicketAiEnrichmentResponse | null;
};

const normalizeChecklist = (source: unknown): OperatorChecklistItem[] => (
  asArray(source)
    .map((item, index) => {
      const record = asRecord(item);
      const label = typeof item === 'string'
        ? item.trim()
        : asString(record.label || record.title || record.name || record.id);
      if (!label) return null;
      return {
        id: asString(record.id || record.key) || `operator-check-${index}`,
        label: formatTicketDisplayLabel(label, 'Paso sugerido'),
        priority: asString(record.priority || record.severity),
        done: asBoolean(record.done || record.completed),
      };
    })
    .filter((item): item is OperatorChecklistItem => Boolean(item))
);

export default function AiAssistPanel({
  ticket,
  autoRefreshDelayMs = AI_ASSIST_AUTO_REFRESH_DELAY_MS,
}: AiAssistPanelProps) {
  const ticketRecord = React.useMemo(() => asRecord(ticket), [ticket]);
  const persistedEnrichment = React.useMemo(
    () => extractPersistedTicketEnrichment(ticketRecord),
    [ticketRecord],
  );
  const ticketId = asString(ticketRecord.id || ticketRecord.ticket_id);
  const ticketType = asString(ticketRecord.ticket_type || ticketRecord.tipo || ticketRecord.tenant_type).toLowerCase();
  const isTenantTicket = isTenantTicketV2(ticketRecord as Partial<Ticket> & Record<string, unknown>);
  const scope = isTenantTicket ? 'tenant' : ticketType.includes('pym') ? 'pyme' : 'municipio';
  const requestTicketType = isTenantTicket ? 'tenant_ticket' : scope;
  const ticketNumber = asString(
    ticketRecord.nro_ticket ||
    ticketRecord.ticket_number ||
    ticketRecord.ticketNumber ||
    ticketRecord.numero_ticket,
  );
  const tenantSlug = asString(ticketRecord.tenant_slug) || undefined;
  const requestContext = React.useMemo<TicketAiRequestContext>(
    () => ({ ticketId, tenantSlug, scope, requestTicketType }),
    [ticketId, tenantSlug, scope, requestTicketType],
  );
  const [loadedEnrichment, setLoadedEnrichment] = React.useState<ScopedEnrichment>(() => ({
    context: requestContext,
    persistedSource: persistedEnrichment,
    payload: persistedEnrichment,
  }));
  const enrichment = loadedEnrichment.context === requestContext && loadedEnrichment.persistedSource === persistedEnrichment
    ? loadedEnrichment.payload
    : persistedEnrichment;
  const [loadingContext, setLoadingContext] = React.useState<TicketAiRequestContext | null>(null);
  const [scopedError, setScopedError] = React.useState<{ context: TicketAiRequestContext; message: string } | null>(null);
  const loading = loadingContext === requestContext;
  const error = scopedError?.context === requestContext ? scopedError.message : null;
  const [copiedReplyContext, setCopiedReplyContext] = React.useState<OperatorReplyContext | null>(null);
  const [loadedReplyContext, setLoadedReplyContext] = React.useState<OperatorReplyContext | null>(null);
  const requestSeq = React.useRef(0);
  const activeRequestContext = React.useRef<TicketAiRequestContext | null>(null);

  React.useLayoutEffect(() => {
    activeRequestContext.current = requestContext;
    return () => {
      if (activeRequestContext.current === requestContext) activeRequestContext.current = null;
      requestSeq.current += 1;
    };
  }, [requestContext]);

  const loadEnrichment = React.useCallback(async () => {
    if (activeRequestContext.current !== requestContext) return;
    if (!ticketId) {
      setScopedError({ context: requestContext, message: 'No se pudo identificar el caso para generar la sugerencia.' });
      setLoadedEnrichment({ context: requestContext, persistedSource: persistedEnrichment, payload: null });
      return;
    }
    const currentRequest = requestSeq.current + 1;
    requestSeq.current = currentRequest;
    const isCurrentRequest = () => requestSeq.current === currentRequest && activeRequestContext.current === requestContext;
    setLoadingContext(requestContext);
    setScopedError(null);

    try {
      const payload = {
        scope,
        comments_limit: 40,
        nro_ticket: ticketNumber || undefined,
        ticket_number: ticketNumber || undefined,
        ticket_type: requestTicketType,
      };
      const response = isTenantTicket
        ? await getTenantTicketAiEnrichment<TicketAiEnrichmentResponse>(
            ticketId,
            payload,
            tenantSlug,
            ticketRecord as Partial<Ticket> & Record<string, unknown>,
          )
        : await enterpriseService.getTicketAiEnrichment(
            ticketId,
            payload,
            tenantSlug,
          );
      if (!isCurrentRequest()) return;
      setLoadedEnrichment({ context: requestContext, persistedSource: persistedEnrichment, payload: response });
    } catch (err) {
      if (!isCurrentRequest()) return;
      const isAiUnavailable = isTicketAiEnrichmentUnavailable(err);
      if (!isAiUnavailable) {
        console.warn('Unable to load ticket AI enrichment', summarizeTicketFetchError(err));
      }
      setScopedError({
        context: requestContext,
        message: isAiUnavailable
          ? AI_ENRICHMENT_UNAVAILABLE_COPY
          : 'No se pudo generar la sugerencia para este caso. La gestión sigue disponible.',
      });
      if (!persistedEnrichment) {
        setLoadedEnrichment({ context: requestContext, persistedSource: persistedEnrichment, payload: null });
      }
    } finally {
      if (isCurrentRequest()) {
        setLoadingContext(null);
      }
    }
  }, [isTenantTicket, persistedEnrichment, requestContext, requestTicketType, scope, tenantSlug, ticketId, ticketNumber, ticketRecord]);

  React.useEffect(() => {
    if (autoRefreshDelayMs < 0) return;
    const refreshTimer = window.setTimeout(() => {
      void loadEnrichment();
    }, Math.max(0, autoRefreshDelayMs));

    return () => window.clearTimeout(refreshTimer);
  }, [autoRefreshDelayMs, loadEnrichment]);

  const hints = React.useMemo(() => extractHints(enrichment), [enrichment]);
  const riskKey = normalizeRisk(asString(hints.risk_level));
  const risk = riskStyles[riskKey] || riskStyles.sin_senal;
  const actions = React.useMemo(
    () => normalizeActions(hints.recommended_actions, asRecord(enrichment?.huggingface).recommended_actions),
    [enrichment, hints.recommended_actions],
  );
  const signalRows = React.useMemo(() => buildSignalRows(enrichment), [enrichment]);
  const operatorBrief = React.useMemo(() => extractOperatorBrief(enrichment), [enrichment]);
  const operatorChecklist = React.useMemo(() => normalizeChecklist(operatorBrief.checklist), [operatorBrief]);
  const operatorSummary = asString(operatorBrief.summary);
  const operatorReply = asString(operatorBrief.recommended_first_reply);
  const operatorRouting = asString(operatorBrief.routing_hint);
  const operatorTone = asString(operatorBrief.response_tone);
  const operatorNotes = React.useMemo(
    () => asArray(operatorBrief.confidence_notes).map(asString).filter(Boolean).slice(0, 2),
    [operatorBrief],
  );
  const tags = React.useMemo(
    () => asArray(hints.tags).map(humanizeToken).filter(Boolean).slice(0, 8),
    [hints.tags],
  );
  const source = asRecord(enrichment?.source);
  const provider = asRecord(enrichment?.huggingface);
  const advisoryOnly = asBoolean(enrichment?.advisory_policy?.advisory_only) || asBoolean(hints.advisory_only);
  const mutatesState = asBoolean(enrichment?.advisory_policy?.mutates_operational_state) || asBoolean(hints.mutates_operational_state);
  const engine = providerModeFromPayload(provider);
  const hasEnrichment = Boolean(enrichment);
  const engineBadgeLabel = hasEnrichment
    ? 'Sugerencia disponible'
    : loading
      ? 'Analizando IA'
      : 'Sugerencia no disponible';
  const safetyBadgeLabel = hasEnrichment
    ? (advisoryOnly && !mutatesState ? 'No modifica el caso' : 'Requiere revisión')
    : 'Gestión disponible';

  const replyContext = React.useMemo<OperatorReplyContext>(
    () => ({ ...requestContext, reply: operatorReply }),
    [requestContext, operatorReply],
  );
  const activeReplyContext = React.useRef<OperatorReplyContext | null>(null);
  const copyAttemptSeq = React.useRef(0);
  const replyCopied = copiedReplyContext === replyContext;
  const replyLoaded = loadedReplyContext === replyContext;

  React.useLayoutEffect(() => {
    activeReplyContext.current = replyContext;
    return () => {
      if (activeReplyContext.current === replyContext) activeReplyContext.current = null;
      copyAttemptSeq.current += 1;
    };
  }, [replyContext]);

  const useOperatorReply = React.useCallback(() => {
    if (!replyContext.reply || !replyContext.ticketId || activeReplyContext.current !== replyContext) return;
    dispatchTicketAiDraft({
      ticketId: replyContext.ticketId,
      draft: replyContext.reply,
      source: 'operator_brief',
    });
    if (activeReplyContext.current === replyContext) setLoadedReplyContext(replyContext);
  }, [replyContext]);

  const copyOperatorReply = React.useCallback(async () => {
    if (!replyContext.reply || activeReplyContext.current !== replyContext) return;
    const clipboard = navigator.clipboard;
    if (typeof clipboard?.writeText !== 'function') return;
    const currentCopyAttempt = copyAttemptSeq.current + 1;
    copyAttemptSeq.current = currentCopyAttempt;
    const isCurrentCopy = () => activeReplyContext.current === replyContext && copyAttemptSeq.current === currentCopyAttempt;
    try {
      await clipboard.writeText(replyContext.reply);
      if (isCurrentCopy()) setCopiedReplyContext(replyContext);
    } catch {
      if (isCurrentCopy()) setCopiedReplyContext(null);
    }
  }, [replyContext]);

  return (
    <Card className="overflow-hidden border-primary/20 bg-background/95 shadow-sm">
      <CardHeader className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <BrainCircuit className="h-4 w-4 text-primary" />
              Asistencia IA del caso
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Una ayuda para priorizar, responder y derivar sin modificar el caso.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => void loadEnrichment()}
            disabled={loading}
            aria-label="Actualizar asistencia IA"
            className="h-11 w-11"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1 bg-background/80">
            <Sparkles className="h-3 w-3" />
            {engineBadgeLabel}
          </Badge>
          {hasEnrichment && engine.fallbackReason ? (
            <Badge variant="outline" className="bg-background/80">
              Modo alternativo seguro
            </Badge>
          ) : null}
          <Badge variant="outline" className="gap-1 bg-background/80">
            <ShieldCheck className="h-3 w-3" />
            {safetyBadgeLabel}
          </Badge>
          {asBoolean(enrichment?.persisted) ? (
            <Badge variant="outline" className="bg-background/80">
              Guardado en el caso
            </Badge>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-4 p-4 pt-0">
        {error ? (
          <div className="rounded-lg border border-dashed border-border/70 p-3 text-sm text-muted-foreground">
            {error}
          </div>
        ) : null}

        {loading && !enrichment ? (
          <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 p-3 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            Analizando contexto del reclamo...
          </div>
        ) : null}

        {enrichment ? (
          <>
            <div className={cn('rounded-lg border p-3', risk.className)}>
              <div className="flex items-start gap-3">
                <AlertTriangle className={cn('mt-0.5 h-4 w-4 shrink-0', risk.iconClassName)} />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{risk.label}</p>
                    {asBoolean(hints.requires_human_attention) ? (
                      <Badge variant="outline" className="bg-background/70">
                        revisar humano
                      </Badge>
                    ) : null}
                  </div>
                  <Progress aria-label={risk.label} value={risk.progress} className="h-1.5 bg-background/60" />
                  <div className="flex flex-wrap gap-2 text-xs">
                    {asBoolean(hints.requires_exact_location) ? <Badge variant="secondary">validar ubicación</Badge> : null}
                    {asBoolean(hints.requires_photo) ? <Badge variant="secondary">revisar evidencia</Badge> : null}
                    {!asBoolean(hints.requires_exact_location) && !asBoolean(hints.requires_photo) ? (
                      <span className="text-muted-foreground">Sin requisitos adicionales detectados.</span>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>

            {operatorSummary || operatorReply || operatorRouting || operatorChecklist.length ? (
              <div className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Guía para responder
                </div>
                {operatorSummary ? (
                  <p className="text-sm font-medium leading-snug text-foreground">{replaceTicketVocabulary(operatorSummary)}</p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {operatorRouting ? (
                    <Badge variant="outline" className="bg-background/80">
                      Ruta: {humanizeToken(operatorRouting)}
                    </Badge>
                  ) : null}
                  {operatorTone ? (
                    <Badge variant="outline" className="bg-background/80">
                      Tono: {humanizeToken(operatorTone)}
                    </Badge>
                  ) : null}
                </div>
                {operatorReply ? (
                  <div className="rounded-lg border border-border/60 bg-background/85 p-3">
                    <p className="text-[11px] font-semibold text-muted-foreground">Respuesta sugerida</p>
                    <p className="mt-1 text-sm leading-relaxed text-foreground">{replaceTicketVocabulary(operatorReply)}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        className="min-h-11 rounded-[8px] px-3 text-xs font-semibold"
                        onClick={useOperatorReply}
                        disabled={!ticketId}
                      >
                        <MessageSquarePlus className="mr-1.5 h-3.5 w-3.5" />
                        {replyLoaded ? 'Respuesta cargada' : 'Usar respuesta'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11 rounded-[8px] px-3 text-xs font-semibold"
                        onClick={copyOperatorReply}
                      >
                        <Copy className="mr-1.5 h-3.5 w-3.5" />
                        {replyCopied ? 'Copiado' : 'Copiar'}
                      </Button>
                    </div>
                  </div>
                ) : null}
                {operatorChecklist.length ? (
                  <div className="space-y-2">
                    {operatorChecklist.slice(0, 5).map((item) => (
                      <div key={item.id} className="flex items-start gap-2 text-sm">
                        <CheckCircle2
                          className={cn(
                            'mt-0.5 h-4 w-4 shrink-0',
                            'text-primary',
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="leading-snug">{replaceTicketVocabulary(item.label)}</p>
                          {item.priority ? (
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              Prioridad {humanizeToken(item.priority)}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
                {operatorNotes.length ? (
                  <div className="space-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                    {operatorNotes.map((note) => (
                      <p key={note}>{replaceTicketVocabulary(note)}</p>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {signalRows.length ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {signalRows.map((row) => (
                  <div key={`${row.label}-${row.value}`} className="rounded-lg border border-border/60 bg-muted/20 p-3">
                    <p className="text-[11px] text-muted-foreground">{row.label}</p>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold">{humanizeToken(row.value)}</p>
                      {formatPercent(row.score) ? (
                        <Badge variant="outline">{formatPercent(row.score)}</Badge>
                      ) : null}
                    </div>
                    {row.provider ? (
                      <p className="mt-1 truncate text-[11px] text-muted-foreground">
                        {providerLabel(row.provider)}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            {actions.length ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Próximas acciones sugeridas
                </div>
                <div className="space-y-2">
                  {actions.slice(0, 4).map((action) => (
                    <div key={action.id} className="rounded-lg border border-border/60 bg-background/80 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium leading-snug">{action.label}</p>
                        {action.priority ? <Badge variant="secondary">{humanizeToken(action.priority)}</Badge> : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {tags.length ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                  <Tags className="h-3.5 w-3.5" />
                  Señales detectadas
                </div>
                <div className="flex flex-wrap gap-2">
                  {tags.map((tag) => (
                    <Badge key={tag} variant="outline" className="bg-background/80 capitalize">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
              <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
                <div className="mb-1 flex items-center gap-2 font-medium text-foreground">
                  <Bot className="h-3.5 w-3.5 text-primary" />
                  Fuente analizada
                </div>
                <p>{asString(source.text_chars) || '0'} caracteres</p>
                <p>{asString(source.comments_count) || '0'} comentarios incluidos</p>
              </div>
              <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
                <div className="mb-1 flex items-center gap-2 font-medium text-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  Seguridad operativa
                </div>
                <p>Estado sin cambios: {mutatesState ? 'revisar contrato' : 'confirmado'}</p>
                <p>Secretos expuestos: {enrichment.secret_values_exposed ? 'si' : 'no'}</p>
              </div>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
