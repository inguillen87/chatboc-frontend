import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, BarChart3, ChevronDown, Download, FileText, Gauge, Radio, SlidersHorizontal, Sparkles, Users, X } from 'lucide-react';

import { ViewState } from '@/components/app-shell/ViewState';
import EnterpriseAIPanel from '@/components/analytics/EnterpriseAIPanel';
import RealtimeHubDashboard from '@/components/analytics/RealtimeHubDashboard';
import SectionErrorBoundary from '@/components/errors/SectionErrorBoundary';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { SolapasPanel, idSolapa, type Solapa } from '@/components/ui/solapas-panel';
import { BASE_API_URL } from '@/config';
import { OperationsDashboardPanel } from '@/features/analytics/OperationsDashboardPanel';
import { TableroDelPeriodo } from '@/features/analytics/TableroDelPeriodo';
import { usePrivateAnalyticsScope } from '@/features/analytics/usePrivateAnalyticsScope';
import { analyticsService, type AnalyticsContext, type AnalyticsSummary, type RealtimeHubResponse } from '@/services/analyticsService';
import { enterpriseService, type LeadInteractionItem, type LeadInteractionsResponse } from '@/services/enterpriseService';
import { ApiError } from '@/utils/api';
import { withAsyncTimeout } from '@/utils/asyncTimeout';
import { withBackendReadTimeout } from '@/utils/backendReadTimeout';
import { STARTUP_CONTINUITY_BUDGET_MS } from '@/utils/backendRequestContinuity';
import { captureChatbocSessionRevision, isChatbocSessionRevisionCurrent } from '@/utils/chatbocSessionRevision';
import { getEnterpriseErrorMessage } from '@/utils/enterpriseErrors';
import { openExportAndTrack } from '@/utils/enterpriseExperience';

type AnalyticsTab = 'overview' | 'operations' | 'realtime' | 'ai' | 'leads';

// Older addresses had other names for the same places; they all keep working.
const NOMBRES: Record<Exclude<AnalyticsTab, 'leads'>, string[]> = {
  operations: ['operations', 'operaciones', 'heatmap', 'heatmaps', 'mapas', 'maps', 'territorio', 'territory', 'geocoding', 'geocodificacion', 'surveys', 'encuestas', 'votaciones', 'geo', 'geografia', 'geografia_operativa'],
  realtime: ['realtime', 'tiempo_real', 'live', 'hub'],
  ai: ['ai', 'ia', 'ayuda'],
  overview: ['overview', 'general', 'estado', 'municipio', 'municipal', 'gobierno', 'pyme', 'ventas', 'sales', 'empresa'],
};
const resolveRequestedAnalyticsTab = (searchParams: URLSearchParams): AnalyticsTab | null => {
  const pedidos = ['focus', 'section', 'view'].map((clave) => (searchParams.get(clave) ?? '').trim().toLowerCase()).filter(Boolean);
  return (Object.keys(NOMBRES) as Array<keyof typeof NOMBRES>).find((tab) => pedidos.some((valor) => NOMBRES[tab].includes(valor))) ?? null;
};

export const ANALYTICS_RESPONSE_TIMEOUT_MS = 15_000;
// Preserve readiness/recovery budgets, with a deliberate ceiling for the complete attempt.
export const ANALYTICS_TOTAL_TIMEOUT_MS = 2 * STARTUP_CONTINUITY_BUDGET_MS + 2 * ANALYTICS_RESPONSE_TIMEOUT_MS;

const PERIODOS: Record<string, { nombre: string; horas: number }> = {
  '24h': { nombre: 'Últimas 24 horas', horas: 24 },
  '7d': { nombre: 'Últimos 7 días', horas: 7 * 24 },
  '30d': { nombre: 'Últimos 30 días', horas: 30 * 24 },
  '90d': { nombre: 'Últimos 90 días', horas: 90 * 24 },
};
/** «Now» is the last hour, whatever the period of the summary is. */
const LIVE_WINDOW_MINUTES = 60;
const PRIORIDADES: Record<string, string> = { high: 'Alta', medium: 'Media', low: 'Baja' };

const AnalyticsPage = () => {
  const { scope, pending, key } = usePrivateAnalyticsScope();
  if (pending) return <ViewState status="loading" title="Validando acceso" />;
  if (!scope || !scope.kind) return <ViewState status="empty" title="Seleccioná una organización" description="Las estadísticas son de una organización por vez." />;
  return <ScopedAnalyticsPage key={`${key}:${scope.kind}`} currentSlug={scope.tenantSlug} tenantId={scope.tenantId ?? 0} panelUserScope={scope.kind} platformAdmin={scope.platformAdmin} />;
};

const ScopedAnalyticsPage = ({ currentSlug, tenantId, panelUserScope: scope, platformAdmin }: { currentSlug: string; tenantId: number; panelUserScope: 'municipio' | 'pyme'; platformAdmin: boolean }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isEmbeddedInProfile = useLocation().pathname === '/perfil';

  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const summaryRequest = useRef(0);
  const summaryAbort = useRef<AbortController | null>(null);
  const realtimeRequest = useRef(0);

  const [timeRange, setTimeRange] = useState(() => { const pedido = searchParams.get('range') ?? ''; return pedido in PERIODOS ? pedido : '7d'; });
  const [channelFilter, setChannelFilter] = useState(searchParams.get('canal') || '');
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get('categoria') || '');
  const [zoneFilter, setZoneFilter] = useState(searchParams.get('distrito') || '');
  const [genderFilter, setGenderFilter] = useState(searchParams.get('genero') || searchParams.get('sexo') || '');
  const [ageRangeFilter, setAgeRangeFilter] = useState(searchParams.get('rango_edad') || '');
  const [sourceFilter, setSourceFilter] = useState(searchParams.get('source') || searchParams.get('fuente') || '');
  const [executiveSummary, setExecutiveSummary] = useState<string>('');
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [leadInteractions, setLeadInteractions] = useState<LeadInteractionItem[]>([]);
  const [loadingLeadInteractions, setLoadingLeadInteractions] = useState(false);
  const [loadingMoreLeadInteractions, setLoadingMoreLeadInteractions] = useState(false);
  const [leadCursor, setLeadCursor] = useState<string | null>(null);
  const [leadPriorityFilter, setLeadPriorityFilter] = useState<string>('all');
  const [realtimeHub, setRealtimeHub] = useState<RealtimeHubResponse | null>(null);
  const [loadingRealtimeHub, setLoadingRealtimeHub] = useState(false);
  const [autoRefreshRealtimeHub, setAutoRefreshRealtimeHub] = useState(true);

  const solapas: Solapa[] = [
    { id: 'overview', label: 'Resumen', icon: Gauge },
    { id: 'operations', label: 'Operaciones', icon: BarChart3 },
    { id: 'realtime', label: 'En vivo', icon: Radio },
    ...(scope === 'pyme' ? [{ id: 'ai', label: 'Ayuda con IA', icon: Sparkles }] : []),
    ...(leadInteractions.length ? [{ id: 'leads', label: 'Interesados', icon: Users, aviso: String(leadInteractions.length) }] : []),
  ];
  const panelDeFiltros = useRef<HTMLDetailsElement>(null);
  useEffect(() => { // a click anywhere else puts the filters away
    const afuera = (event: PointerEvent) => { const panel = panelDeFiltros.current; if (panel?.open && event.target instanceof Node && !panel.contains(event.target)) panel.open = false; };
    document.addEventListener('pointerdown', afuera);
    return () => document.removeEventListener('pointerdown', afuera);
  }, []);
  const requestedAnalyticsTab = resolveRequestedAnalyticsTab(searchParams);
  const [chosenTab, setActiveTab] = useState<AnalyticsTab>(() => requestedAnalyticsTab ?? (isEmbeddedInProfile ? 'operations' : 'overview'));
  const activeTab: AnalyticsTab = solapas.some((solapa) => solapa.id === chosenTab) ? chosenTab : 'overview';

  const selectAnalyticsTab = (tab: AnalyticsTab) => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    // One canonical focus keeps a deliberate tab change consistent with deep links.
    next.set('focus', tab);
    next.delete('section');
    next.delete('view');
    navigate({ search: `?${next.toString()}` }, { replace: true });
    if (tenantId) fireAndForgetTrackEvent({ tenant_profile_id: tenantId, event_name: 'tab_click', payload: { tab }, channel: 'web_widget', session_id: `sess_${Date.now()}` });
  };

  useEffect(() => {
    if (requestedAnalyticsTab) setActiveTab(requestedAnalyticsTab);
  }, [requestedAnalyticsTab]);

  const fireAndForgetTrackEvent = (payload: { tenant_profile_id: number; event_name: string; payload?: Record<string, unknown>; channel?: string; session_id?: string }) => {
    enterpriseService
      .trackEvent(payload, currentSlug || undefined)
      .catch((trackError) => console.warn('[AnalyticsPage] tracking failed', trackError));
  };

  useEffect(() => {
    const next = new URLSearchParams(searchParams.toString());
    next.set('range', timeRange);
    if (channelFilter.trim()) next.set('canal', channelFilter.trim()); else next.delete('canal');
    if (categoryFilter.trim()) next.set('categoria', categoryFilter.trim()); else next.delete('categoria');
    if (zoneFilter.trim()) next.set('distrito', zoneFilter.trim()); else next.delete('distrito');
    if (genderFilter.trim()) next.set('genero', genderFilter.trim()); else next.delete('genero');
    if (ageRangeFilter.trim()) next.set('rango_edad', ageRangeFilter.trim()); else next.delete('rango_edad');
    if (sourceFilter.trim()) next.set('source', sourceFilter.trim()); else next.delete('source');
    next.set('scope', scope);
    const serializedCurrent = searchParams.toString();
    const serializedNext = next.toString();
    if (serializedCurrent !== serializedNext) {
      navigate({ search: `?${serializedNext}` }, { replace: true });
    }
  }, [timeRange, channelFilter, categoryFilter, zoneFilter, genderFilter, ageRangeFilter, sourceFilter, scope, searchParams, navigate]);


  const dateRange = useMemo(() => {
    const to = new Date();
    return { from: new Date(to.getTime() - PERIODOS[timeRange].horas * 3_600_000).toISOString(), to: to.toISOString() };
  }, [timeRange]);

  const fetchData = async () => {
    summaryAbort.current?.abort();
    const controller = new AbortController();
    summaryAbort.current = controller;
    const request = ++summaryRequest.current;
    const sessionRevision = captureChatbocSessionRevision();
    const ownsRequest = () => summaryRequest.current === request && isChatbocSessionRevisionCurrent(sessionRevision);
    const isCurrent = () => ownsRequest() && !controller.signal.aborted;
    setLoading(true);
    try {
      const requestPayload = {
        tenant_profile_id: tenantId,
        tenantSlug: currentSlug || undefined,
        from: dateRange.from,
        to: dateRange.to,
        context: 'overview' as AnalyticsContext,
        scope,
        canal: channelFilter || undefined,
        categoria: categoryFilter || undefined,
        distrito: zoneFilter || undefined,
        genero: genderFilter || undefined,
        rango_edad: ageRangeFilter || undefined,
        source: sourceFilter || undefined,
      };
      const read = async () => {
        const hub = await withBackendReadTimeout(
          () => analyticsService.getHub(requestPayload, { strictAccess: true, signal: controller.signal, isCurrent }),
          ANALYTICS_RESPONSE_TIMEOUT_MS,
          'Analytics hub',
          BASE_API_URL,
          isCurrent,
        );
        if (!isCurrent()) throw new DOMException('Analytics read retired', 'AbortError');
        return withBackendReadTimeout(
          () => analyticsService.getSummary(requestPayload, hub),
          ANALYTICS_RESPONSE_TIMEOUT_MS,
          'Analytics summary',
          BASE_API_URL,
          isCurrent,
        );
      };
      const result = await withAsyncTimeout(read(), ANALYTICS_TOTAL_TIMEOUT_MS, 'Analytics dashboard');

      if (!isCurrent()) return;
      setData(result);
      setError(null);
      if (tenantId) {
        fireAndForgetTrackEvent({
          tenant_profile_id: tenantId,
          event_name: 'dashboard_view',
          payload: { path: '/panel/analytics', source: 'web' },
          channel: 'web_widget',
          session_id: `sess_${Date.now()}`
        });
      }
    } catch (err: any) {
      if (!isCurrent()) return;
      controller.abort();
      console.error(err);
      setData(null);
      const friendlyMessage = err instanceof ApiError ? getEnterpriseErrorMessage(err.status, 'load_analytics') : 'No se pudieron traer las estadísticas.';
      setError(friendlyMessage || 'No se pudieron traer las estadísticas.');
    } finally {
      if (ownsRequest()) setLoading(false);
    }
  };

  useEffect(() => {
    if (tenantId || currentSlug) void fetchData();
    return () => { summaryRequest.current += 1; summaryAbort.current?.abort(); };
  }, [tenantId, currentSlug, dateRange, scope, channelFilter, categoryFilter, zoneFilter, genderFilter, ageRangeFilter, sourceFilter]);

  const normalizeLeadInteractions = (response: LeadInteractionsResponse | null | undefined) => {
    if (!response) return [] as LeadInteractionItem[];
    if (Array.isArray(response.items)) return response.items;
    if (Array.isArray(response.interactions)) return response.interactions;
    return [] as LeadInteractionItem[];
  };

  const fetchLeadInteractions = async (options?: { cursor?: string; append?: boolean }) => {
    if (!platformAdmin || !currentSlug) return;
    const isAppend = Boolean(options?.append);
    if (isAppend) {
      setLoadingMoreLeadInteractions(true);
    } else {
      setLoadingLeadInteractions(true);
    }

    try {
      const response = await enterpriseService.getLeadInteractions(
        {
          limit: 20,
          cursor: options?.cursor,
          from: dateRange.from,
          to: dateRange.to,
          scope,
        },
        currentSlug || undefined,
      );
      const items = normalizeLeadInteractions(response);
      setLeadInteractions((prev) => (isAppend ? [...prev, ...items] : items));
      setLeadCursor(response?.next_cursor || response?.cursor || null);
    } catch (leadError) {
      console.warn('[AnalyticsPage] lead interactions unavailable', leadError);
      if (!isAppend) {
        setLeadInteractions([]);
        setLeadCursor(null);
      }
    } finally {
      if (isAppend) {
        setLoadingMoreLeadInteractions(false);
      } else {
        setLoadingLeadInteractions(false);
      }
    }
  };

  useEffect(() => {
    fetchLeadInteractions();
  }, [platformAdmin, currentSlug, dateRange.from, dateRange.to, scope]);

  const fetchRealtimeHub = useMemo(
    () => async () => {
      if (!tenantId) return;

      const request = ++realtimeRequest.current;
      const sessionRevision = captureChatbocSessionRevision();
      const isCurrent = () => realtimeRequest.current === request && isChatbocSessionRevisionCurrent(sessionRevision);
      setLoadingRealtimeHub(true); // what was read stays in view until the new reading arrives
      analyticsService
        .getRealtimeHub({
          tenant_profile_id: tenantId,
          scope,
          window_minutes: LIVE_WINDOW_MINUTES,
          tenantSlug: currentSlug || undefined,
        })
        .then((response) => { if (isCurrent()) setRealtimeHub(response || null); })
        .catch((error) => {
          if (!isCurrent()) return;
          console.warn('[AnalyticsPage] realtime hub unavailable', error);
          setRealtimeHub(null);
        })
        .finally(() => { if (isCurrent()) setLoadingRealtimeHub(false); });
    },
    [tenantId, scope, currentSlug],
  );

  useEffect(() => {
    fetchRealtimeHub();
    return () => { realtimeRequest.current += 1; };
  }, [fetchRealtimeHub]);

  useEffect(() => {
    if (!autoRefreshRealtimeHub || !tenantId) return;
    const timer = window.setInterval(() => {
      fetchRealtimeHub();
    }, 45000);
    return () => window.clearInterval(timer);
  }, [autoRefreshRealtimeHub, fetchRealtimeHub, tenantId]);

  useEffect(() => {
    if (!tenantId) return;
    setAutoRefreshRealtimeHub(true);
  }, [tenantId]);



  const handleExport = async (format: 'csv' | 'pdf') => {
    if (!tenantId) return;
    const filters = {
      tenant_profile_id: tenantId,
      tenantSlug: currentSlug || undefined,
      scope,
      from: dateRange.from,
      to: dateRange.to,
      canal: channelFilter || undefined,
      categoria: categoryFilter || undefined,
      distrito: zoneFilter || undefined,
      genero: genderFilter || undefined,
      rango_edad: ageRangeFilter || undefined,
      source: sourceFilter || undefined,
    };
    const url = format === 'csv' ? analyticsService.exportCsvUrl(filters) : analyticsService.exportPdfUrl(filters);
    openExportAndTrack(url, async () => {
      fireAndForgetTrackEvent({
        tenant_profile_id: tenantId,
        event_name: 'export_click',
        payload: { format, scope },
        channel: 'web_widget',
        session_id: `sess_${Date.now()}`
      });
    });
  };


  const handleGenerateExecutiveSummary = async () => {
    if (!tenantId) return;
    setLoadingSummary(true);
    setSummaryError(null);
    try {
      const response = await enterpriseService.getExecutiveSummary(
        {
          scope,
          from: dateRange.from,
          to: dateRange.to,
          strict_no_data_message: true,
          canal: channelFilter || undefined,
          categoria: categoryFilter || undefined,
          distrito: zoneFilter || undefined,
          genero: genderFilter || undefined,
          rango_edad: ageRangeFilter || undefined,
          source: sourceFilter || undefined,
        },
        currentSlug || undefined,
      );
      const summaryText = response?.summary || response?.text || '';
      setExecutiveSummary(summaryText);
      if (response?.reason_code === 'no_operational_data_in_period') {
        setSummaryError('No hubo movimiento en este período: no hay nada para resumir.');
      } else if (!summaryText) {
        setSummaryError('Todavía no hay datos suficientes para resumir este período.');
      }
    } catch (err) {
      console.error(err);
      setExecutiveSummary('');
      const status = err instanceof ApiError ? err.status : undefined;
      setSummaryError(getEnterpriseErrorMessage(status, 'executive_summary'));
    } finally {
      setLoadingSummary(false);
    }
  };

  const filtros = [
    { label: 'Canal', value: channelFilter, setValue: setChannelFilter },
    { label: 'Categoría', value: categoryFilter, setValue: setCategoryFilter },
    { label: 'Zona', value: zoneFilter, setValue: setZoneFilter },
    { label: 'Género', value: genderFilter, setValue: setGenderFilter },
    { label: 'Rango de edad', value: ageRangeFilter, setValue: setAgeRangeFilter },
    { label: 'Fuente', value: sourceFilter, setValue: setSourceFilter },
  ];
  const puestos = filtros.filter(({ value }) => value.trim());
  const Titulo = isEmbeddedInProfile ? 'h2' : 'h1';
  const consejos = Array.isArray(realtimeHub?.recommendations) ? realtimeHub.recommendations.filter((texto): texto is string => typeof texto === 'string' && Boolean(texto.trim())) : [];
  const interesados = leadInteractions.filter((item) => leadPriorityFilter === 'all' || (item.priority || '').toLowerCase() === leadPriorityFilter);

  return (
    <div className={isEmbeddedInProfile ? 'space-y-3' : 'mx-auto w-full max-w-7xl space-y-3 py-3'}>
      <section aria-label="Filtros del resumen" className="flex flex-wrap items-center gap-2">
        <Titulo className="mr-auto text-2xl font-semibold tracking-tight text-foreground">Estadísticas</Titulo>
        <Select value={timeRange} onValueChange={setTimeRange}>
          <SelectTrigger aria-label="Período del resumen" className="h-11 w-[11.5rem] sm:h-10"><SelectValue placeholder="Período" /></SelectTrigger>
          <SelectContent>{Object.entries(PERIODOS).map(([id, { nombre }]) => <SelectItem key={id} value={id}>{nombre}</SelectItem>)}</SelectContent>
        </Select>
        <details ref={panelDeFiltros} className="group relative max-sm:flex-auto" onKeyDown={(event) => { if (event.key === 'Escape' && panelDeFiltros.current?.open) { panelDeFiltros.current.open = false; panelDeFiltros.current.querySelector('summary')?.focus(); } }}>
          <summary className="inline-flex min-h-11 w-full cursor-pointer justify-center list-none items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:border-primary/50 sm:min-h-10 [&::-webkit-details-marker]:hidden">
            <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />Filtrar y descargar<ChevronDown aria-hidden="true" className="hidden h-4 w-4 transition-transform group-open:rotate-180 sm:block" />
          </summary>
          <div className="absolute right-0 z-30 mt-2 w-96 max-sm:fixed max-sm:inset-x-4 max-sm:w-auto rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-[var(--sombra-flotante)]">
            <div className="grid grid-cols-2 gap-3">
              {filtros.map(({ label, value, setValue }) => (
                <label key={label} className="grid gap-1 text-xs font-medium text-muted-foreground">{label}<Input value={value} onChange={(event) => setValue(event.target.value)} placeholder="Todos" className="h-10" /></label>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-3">
              <Button variant="outline" className="min-h-11 gap-2 sm:min-h-10" disabled={Boolean(error)} onClick={() => handleExport('csv')}><Download aria-hidden="true" className="h-4 w-4" />Descargar planilla</Button>
              <Button variant="outline" className="min-h-11 gap-2 sm:min-h-10" disabled={Boolean(error)} onClick={() => handleExport('pdf')}><FileText aria-hidden="true" className="h-4 w-4" />Descargar PDF</Button>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Valen para el resumen y las descargas. «Operaciones» tiene sus propios filtros.</p>
          </div>
        </details>
        <Button className="min-h-11 gap-2 max-sm:px-3 sm:min-h-10" onClick={handleGenerateExecutiveSummary} disabled={loadingSummary || Boolean(error)}><Sparkles aria-hidden="true" className="h-4 w-4" />{loadingSummary ? 'Escribiendo…' : 'Resumir con IA'}</Button>
      </section>

      {puestos.length ? (
        <ul aria-label="Filtros puestos" className="flex flex-wrap gap-1.5">
          {puestos.map(({ label, value, setValue }) => <li key={label}><button type="button" onClick={() => setValue('')} aria-label={`Quitar ${label}: ${value}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/5 px-3 text-xs font-medium text-foreground transition-colors hover:bg-primary/10 sm:min-h-9">{label}: {value}<X aria-hidden="true" className="h-3.5 w-3.5" /></button></li>)}
        </ul>
      ) : null}

      {error ? (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-8 text-center text-foreground">
          <AlertCircle aria-hidden="true" className="h-8 w-8 text-destructive" />
          <p>{error}</p>
          <Button onClick={() => void fetchData()} variant="outline">Reintentar</Button>
        </div>
      ) : <>
        <SolapasPanel nombre="Secciones de las estadísticas" panelId="estadisticas-panel" solapas={solapas} activa={activeTab} onCambiar={(id) => selectAnalyticsTab(id as AnalyticsTab)} />

        {summaryError ? <p role="status" className="text-sm text-muted-foreground">{summaryError}</p> : null}
        {executiveSummary ? (
          <section aria-label="Resumen escrito con IA" className="rounded-2xl border border-primary/30 bg-primary/5 p-4">
            <div className="flex items-start justify-between gap-3"><h2 className="flex items-center gap-2 text-sm font-semibold text-foreground"><Sparkles aria-hidden="true" className="h-4 w-4 text-primary" />Resumen del período</h2>
              <Button type="button" variant="ghost" size="icon" className="h-9 w-9" aria-label="Cerrar el resumen" onClick={() => setExecutiveSummary('')}><X aria-hidden="true" className="h-4 w-4" /></Button></div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{executiveSummary}</p>
            <p className="mt-2 text-xs text-muted-foreground">Lo escribió la IA con los datos de este período. Revisalo antes de compartirlo.</p>
          </section>
        ) : null}

        <div id="estadisticas-panel" role="tabpanel" aria-labelledby={idSolapa('estadisticas-panel', activeTab)}>
          {/* Nothing else is read until the first answer confirms the organization. */}
          {!data ? <div role="status" aria-label="Cargando las estadísticas" className="grid gap-3"><div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[5.25rem] rounded-2xl" />)}</div><div className="grid gap-3 lg:grid-cols-[minmax(0,1.9fr)_minmax(17rem,1fr)]"><Skeleton className="h-[21rem] rounded-2xl" /><Skeleton className="h-[21rem] rounded-2xl" /></div></div> : null}

          {data && activeTab === 'overview' ? (
            data.board ? <SectionErrorBoundary title="No pudimos mostrar el resumen" resetKeys={[currentSlug, tenantId, timeRange]}>
              <TableroDelPeriodo tablero={data.board} consejos={consejos} actualizando={loading}
                onFiltrar={(filtro, valor) => (filtro === 'canal' ? setChannelFilter : setCategoryFilter)(valor)} />
            </SectionErrorBoundary>
              : <ViewState status="error" title="No pudimos calcular el resumen" description="Las demás secciones siguen funcionando." action={<Button variant="outline" onClick={() => void fetchData()}>Reintentar</Button>} />
          ) : null}

          {data && activeTab === 'operations' ? <SectionErrorBoundary title="No pudimos cargar operaciones" resetKeys={[currentSlug, tenantId]}><OperationsDashboardPanel /></SectionErrorBoundary> : null}

          {data && activeTab === 'realtime' ? (
            <RealtimeHubDashboard data={realtimeHub} loading={loadingRealtimeHub} onRefresh={() => void fetchRealtimeHub()} autoRefresh={autoRefreshRealtimeHub} onAutoRefresh={setAutoRefreshRealtimeHub} />
          ) : null}

          {data && activeTab === 'ai' ? <SectionErrorBoundary title="No pudimos cargar la ayuda con IA" resetKeys={[currentSlug, tenantId, scope]}><EnterpriseAIPanel tenantId={tenantId} tenantSlug={currentSlug || undefined} scope={scope} /></SectionErrorBoundary> : null}

          {data && activeTab === 'leads' ? (
            <section aria-label="Interesados" className="rounded-2xl border border-border/70 bg-card p-4 shadow-[var(--sombra-plana)]">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <h2 className="mr-auto text-base font-semibold">Interesados que escribieron</h2>
                <Select value={leadPriorityFilter} onValueChange={setLeadPriorityFilter}>
                  <SelectTrigger aria-label="Filtrar por prioridad" className="w-44"><SelectValue placeholder="Prioridad" /></SelectTrigger>
                  <SelectContent><SelectItem value="all">Todas las prioridades</SelectItem>{Object.entries(PRIORIDADES).map(([id, nombre]) => <SelectItem key={id} value={id}>{nombre}</SelectItem>)}</SelectContent>
                </Select>
                <Button variant="outline" onClick={() => void fetchLeadInteractions()} disabled={loadingLeadInteractions}>{loadingLeadInteractions ? 'Actualizando…' : 'Actualizar'}</Button>
              </div>
              <ul className="grid gap-2 md:grid-cols-2">
                {interesados.map((item, index) => (
                  <li key={String(item.id || `${item.lead_email || item.lead_phone || index}`)} className="rounded-xl border border-border/60 px-3 py-2 text-sm">
                    <p className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-medium">{item.lead_name || item.lead_email || item.lead_phone || 'Sin nombre'}</span>{item.priority ? <span className="text-xs text-muted-foreground">Prioridad {(PRIORIDADES[item.priority.toLowerCase()] ?? item.priority).toLowerCase()}</span> : null}</p>
                    {item.last_message ? <p className="mt-1 text-muted-foreground">{item.last_message}</p> : null}
                  </li>
                ))}
              </ul>
              {leadCursor ? <Button variant="outline" className="mt-3" onClick={() => void fetchLeadInteractions({ cursor: leadCursor, append: true })} disabled={loadingMoreLeadInteractions}>{loadingMoreLeadInteractions ? 'Cargando…' : 'Ver más'}</Button> : null}
            </section>
          ) : null}
        </div>
      </>}
    </div>
  );
};

export default AnalyticsPage;
