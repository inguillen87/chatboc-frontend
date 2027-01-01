import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  OperationsBucketItem,
  OperationsAIOpsQueueV1,
  OperationsAIProviderStatusV1,
  OperationsOpenAISuiteReadiness,
  OperationsActionCenterV1,
  OperationsDashboardV1,
  OperationsFreshnessV1,
  OperationsHeatmapV1,
  PublicMapConfigV1,
} from './analyticsTypes';
import { OperationsDashboardPanel } from './OperationsDashboardPanel';
import { advanceChatbocSessionRevision } from '@/utils/chatbocSessionRevision';
import { MemoryRouter, useLocation } from 'react-router-dom';

// Exercise actual internal navigation rather than the global test Link stub.
vi.mock('react-router-dom', () => vi.importActual('react-router-dom'));

const mocks = vi.hoisted(() => ({
  ensureReady: vi.fn(),
  getOperationsDashboardV2: vi.fn(),
  getOperationsHeatmapV2: vi.fn(),
  getOperationsActionCenterV2: vi.fn(),
  getOperationsAIBriefV2: vi.fn(),
  getOperationsAIOpsQueueV2: vi.fn(),
  getOperationsAIProviderStatusV2: vi.fn(),
  getOperationsFreshnessV2: vi.fn(),
  getPublicMapConfigV1: vi.fn(),
}));
vi.mock('@/utils/backendBootstrapGate', () => ({ ensureBackendRuntimeReady: mocks.ensureReady }));

const socketMocks = vi.hoisted(() => {
  const handlers = new Map<string, Set<(payload?: unknown) => void>>();
  return {
    handlers,
    socket: {
      on: vi.fn((eventName: string, handler: (payload?: unknown) => void) => {
        const current = handlers.get(eventName) ?? new Set<(payload?: unknown) => void>();
        current.add(handler);
        handlers.set(eventName, current);
      }),
      off: vi.fn((eventName: string, handler: (payload?: unknown) => void) => {
        const current = handlers.get(eventName);
        current?.delete(handler);
      }),
    },
    emit: (eventName: string, payload?: unknown) => {
      handlers.get(eventName)?.forEach((handler) => handler(payload));
    },
    reset: () => {
      handlers.clear();
    },
  };
});

const tenantContext = vi.hoisted(() => ({ slug: 'junin' as string | null }));
const panelAuthority = vi.hoisted(() => ({ verified: true, ordersRead: true, privateSlug: 'junin' as string | null, session: true, role: 'admin_municipio', kind: 'municipio' as string | null }));
vi.mock('@/hooks/useUser', () => ({
  useUser: () => ({ user: panelAuthority.privateSlug ? { id: 4, rol: panelAuthority.role, tenant_slug: panelAuthority.privateSlug, tipo_chat: panelAuthority.kind } : null, hasVerifiedSession: panelAuthority.session, loading: false, organizationProfileVerified: panelAuthority.verified }),
}));
vi.mock('@/context/CapabilitiesContext', () => ({
  useCapabilities: () => ({ hasCapability: (capability: string) => capability === 'market.orders.read' && panelAuthority.ordersRead }),
}));
vi.mock('@/context/TenantContext', () => ({
  useTenant: () => ({ currentSlug: tenantContext.slug, tenant: { id: 22, slug: tenantContext.slug, tipo: 'municipio' }, isLoadingTenant: false, tenantError: null }),
}));

vi.mock('@/context/SocketContext', () => ({
  useSocket: () => ({ socket: socketMocks.socket, isConnected: true }),
}));

vi.mock('@/utils/safeLocalStorage', () => ({
  safeLocalStorage: {
    getItem: vi.fn(() => null),
  },
}));

vi.mock('./PremiumTerritoryMap', () => ({
  PremiumTerritoryHeatmap: ({
    points,
    activeFilters,
    heatmap,
    labels,
  }: {
    points: unknown[];
    activeFilters?: Array<{ label: string; value: string }>;
    heatmap?: { contract_version?: string };
    labels?: Record<string, string>;
  }) => (
    <div data-testid="premium-territory-heatmap" data-contract={heatmap?.contract_version ?? ''}>
      premium map {points.length} puntos
      <span>{labels?.premium_heatmap_title ?? ''}</span>
      <span>
        {activeFilters?.length
          ? `filters: ${activeFilters.map((filter) => `${filter.label}=${filter.value}`).join(', ')}`
          : 'sin filtros'}
      </span>
    </div>
  ),
}));

vi.mock('./analyticsApi', () => ({
  getOperationsDashboardV2: mocks.getOperationsDashboardV2,
  getOperationsHeatmapV2: mocks.getOperationsHeatmapV2,
  getOperationsActionCenterV2: mocks.getOperationsActionCenterV2,
  getOperationsAIBriefV2: mocks.getOperationsAIBriefV2,
  getOperationsAIOpsQueueV2: mocks.getOperationsAIOpsQueueV2,
  getOperationsAIProviderStatusV2: mocks.getOperationsAIProviderStatusV2,
  getOperationsFreshnessV2: mocks.getOperationsFreshnessV2,
  getPublicMapConfigV1: mocks.getPublicMapConfigV1,
}));

const dashboardFixture = (): OperationsDashboardV1 => ({
  contract_version: 'operations.dashboard.v1',
  tenant: { slug: 'junin', id: 22 },
  summary: {
    open_tickets: 12,
    survey_responses: 44,
    whatsapp_messages: 90,
    assisted_orders: 2,
    orders_needing_review: 1,
    unmatched_order_items: 3,
    employees: 6,
    map_points: 2,
  },
  alerts: [],
  next_best_actions: [],
  tickets: {
    summary: { open_tickets: 12 },
    by_status: [{ key: 'nuevo', label: 'Nuevo', count: 8 }],
  },
  surveys: {
    summary: { responses: 44 },
  },
  chats: {
    summary: { whatsapp_messages: 90 },
  },
  commerce: {
    contract_version: 'operations.commerce.v1',
    summary: {
      orders: 4,
      source_records: 5,
      deduplicated_mirrors: 1,
      assisted_orders: 2,
      orders_needing_review: 1,
      unmatched_items: 3,
      total_monetary: 52500,
      currency: 'ARS',
      currencies: 1,
    },
    by_origin: [{ key: 'marketplace_upload', label: 'marketplace_upload', count: 2 }],
    by_source_model: [
      { key: 'Order', label: 'Order', count: 2 },
      { key: 'PedidoConversacional', label: 'PedidoConversacional', count: 2 },
    ],
    by_request_kind: [{ key: 'order_note', label: 'order_note', count: 2 }],
    totals_by_currency: [{ key: 'ARS', label: 'ARS', currency: 'ARS', amount: 52500, count: 4 }],
    review_items: [
      {
        id: 'assisted_order:2',
        title: 'Pedido asistido requiere revision',
        priority: 'high',
        origin: 'marketplace_upload',
        detected: 5,
        matched: 2,
        unmatched: 3,
        frontend_path: '/perfil?tab=pedidos&order_id=conversational%3A2&focus=assisted_order_queue',
      },
    ],
  },
  employees: {
    summary: { employees: 6 },
  },
  frontend_contract: {
    primary_refresh_seconds: 60,
  },
});

const heatmapFixture = (overrides: Partial<OperationsHeatmapV1> = {}): OperationsHeatmapV1 => ({
  contract_version: 'operations.heatmap.v1',
  render_contract: {
    state: 'ready',
    layers: ['tickets', 'ai_risk'],
  },
  summary: {
    points: 2,
  },
  quality: {
    state: 'ready',
    label: 'Mapa operativo confiable',
    coverage_percent: 75,
    visible_points: 2,
    total_ticket_records: 8,
    ticket_records_with_coordinates: 6,
    ticket_records_without_coordinates: 2,
    pending_geocode: 1,
  },
  realtime: {
    poll_seconds: 20,
    latest_event_at: '2026-06-27T10:00:00Z',
    socket_events: ['ticket.updated'],
    sources: ['tickets', 'whatsapp'],
  },
  map_experience: {
    preferred_visualization: 'interactive_globe_heatmap',
    map_engines: ['maplibre', 'deckgl'],
    layer_groups: ['base_heatmap', 'ai_risk_layers', 'whatsapp_activity'],
    supports_reduced_motion: true,
  },
  ai_status: {
    contract_version: 'operations.heatmap_ai_status.v1',
    provider_family: 'huggingface',
    mode: 'municipal_risk_detection',
    status: 'local_fallback',
    configured: true,
    zero_shot_enabled: true,
    used_hf: false,
    safe_to_render_without_hf_token: true,
    ai_layers_ready: true,
    map_layer_hints: ['ai_risk_pulses', 'whatsapp_activity', 'survey_participation'],
  },
  ai_layers: {
    contract_version: 'huggingface.map_ai_layers.v1',
    provider_family: 'huggingface',
    status: 'ready',
    mode: 'map_ai_layers',
    layers: [
      { key: 'risk_pulses', label: 'Pulsos de riesgo IA', count: 1 },
      { key: 'whatsapp_activity', label: 'Actividad WhatsApp', count: 2 },
    ],
    recommendations: [{ id: 'open_ai_summary', label: 'Mantener monitoreo IA', priority: 'low' }],
    frontend_contract: {
      advisory_only: true,
      map_engines: ['maplibre', 'deckgl'],
      layer_groups: ['ai_risk_layers', 'whatsapp_activity'],
    },
  },
  ai_insights: {
    contract_version: 'huggingface.ai_insights.v1',
    provider_family: 'huggingface',
    mode: 'deterministic_local_fallback',
    domain: 'operations',
    hf_status: {
      configured: true,
      zero_shot_enabled: true,
      used: false,
      fallback_reason: 'zero_shot_disabled_or_unavailable',
    },
    advisory_policy: {
      mutates_operational_state: false,
    },
    summary: {
      dominant_intent: 'public_service_claim',
      dominant_intent_label: 'reclamo de servicio publico',
      risk_level: 'high',
      risk_signal: 'high_priority',
      sentiment: 'neutral',
      requires_human_attention: true,
    },
    collection: {
      items_analyzed: 8,
      text_items_analyzed: 7,
    },
    recommended_actions: [
      { id: 'open_human_review_queue', label: 'Revisar conversaciones con riesgo', priority: 'high' },
      { id: 'request_or_validate_location', label: 'Validar ubicaciones exactas', priority: 'medium' },
    ],
    frontend_contract: {
      advisory_only: true,
      safe_to_render_without_hf_token: true,
    },
  },
  geocoding: {
    status: 'pending',
    candidate_count: 1,
    candidates: [
      {
        record_id: 42,
        address: 'Av. San Martin 123, Junin',
        category: 'limpieza',
        source: 'ticket',
        reason_code: 'address_without_coordinates',
      },
    ],
    recommended_action: {
      title: 'Geocodificar direcciones pendientes',
      method: 'PATCH',
      endpoint: '/api/tickets/{record_id}/ubicacion',
    },
    guidance: {
      recommended_actions: [{
        id: 'open_geocoding_queue', label: 'Revisar cola', enabled: true,
        tenant_slug: 'junin', action_type: 'open_queue', writes_enabled: false,
        ui_hint: 'open_geocoding_queue',
        href: '/perfil?tab=tickets&tenant_slug=junin&focus=open_geocoding_queue',
      }],
    },
  },
  ui: { labels: {
    geocoding_queue: 'Cola de geocodificación',
    pending_geocode: 'Ubicaciones pendientes de revisión',
    geocoding_queue_description: 'Revisá las direcciones antes de completar o confirmar su ubicación. Abrir la cola no cambia los casos.',
    geocoding_queue_empty: 'No hay direcciones pendientes para los filtros actuales.',
    geocoding_technical_details: 'Detalles de la actualización de ubicación',
    reason_address_without_coordinates: 'Dirección sin coordenadas guardadas.',
    reason_addresses_need_geocoding: 'Hay direcciones que requieren revisión y coordenadas.',
    realtime: 'Actualización por consulta', realtime_polling_status: 'Consulta periódica',
    realtime_poll_description: 'Consulta cada 20 segundos mientras esta vista está activa. No indica una conexión en vivo.',
  } },
  facets: [
    {
      key: 'categoria',
      field: 'categoria',
      query_param: 'categoria',
      label: 'Categoria',
      items: [{ key: 'alumbrado', label: 'Alumbrado', count: 2 }],
    },
    {
      key: 'canal',
      field: 'canal',
      query_param: 'canal',
      label: 'Canal',
      items: [{ key: 'whatsapp', label: 'WhatsApp', count: 2 }],
    },
  ],
  category_layers: [{ key: 'alumbrado', label: 'Alumbrado', count: 2 }],
  demographics: {
    source: 'real_metadata_only',
    gender: [{ key: 'femenino', label: 'Femenino', count: 1 }],
    age_ranges: [{ key: '35-44', label: '35-44', count: 2 }],
    known_gender_points: 1,
    unknown_gender_points: 1,
    known_age_points: 2,
    unknown_age_points: 0,
  },
  cells: [],
  hotspots: [],
  points: [
    {
      id: 1,
      lat: -34.58,
      lng: -60.94,
      weight: 2,
      layer: 'tickets',
      source: 'tickets',
      categoria: 'alumbrado',
      canal: 'whatsapp',
      genero: 'femenino',
      rango_edad: '35-44',
      barrio: 'Centro',
      estado: 'nuevo',
    },
    {
      id: 2,
      lat: -34.59,
      lng: -60.95,
      weight: 1,
      layer: 'ai_risk',
      source: 'ai_risk',
      categoria: 'alumbrado',
      canal: 'whatsapp',
      estado: 'en_proceso',
    },
  ],
  ...overrides,
});

const freshnessFixture = (): OperationsFreshnessV1 => ({
  status: 'fresh',
  summary: {
    fresh_sources: 4,
    stale_sources: 0,
    empty_sources: 0,
    can_render_dashboard: true,
    can_render_heatmap: true,
  },
  sources: [],
});

const actionCenterFixture = (): OperationsActionCenterV1 => ({
  items: [],
  alerts: [],
});

const aiOpsQueueFixture = (): OperationsAIOpsQueueV1 => ({
  contract_version: 'operations.ai_ops_queue.v1',
  enabled: true,
  agent_display_name: 'Valeria IA-Analytics',
  summary: {
    total: 3,
    high: 1,
    medium: 1,
    low: 1,
    advisory_only: true,
  },
  advisory_policy: {
    advisory_only: true,
    mutates_operational_state: false,
  },
  items: [
    {
      id: 'ticket:tenant_ticket:1',
      source: 'ticket',
      title: 'Reclamo requiere revision humana',
      priority: 'high',
      reason_codes: ['sla_overdue', 'citizen_or_customer_channel'],
      recommended_action: {
        label: 'Abrir caso',
        method: 'GET',
        endpoint: '/api/v2/tickets/1',
        href: '/t/junin/tickets?ticket_id=1&source=tenant_ticket',
      },
      signals: { category: 'alumbrado', channel: 'whatsapp' },
      pii: { redacted: true },
    },
    {
      id: 'order:pedido_conversacional:2',
      source: 'order',
      title: 'Pedido asistido requiere revision',
      priority: 'medium',
      reason_codes: ['unmatched_items'],
      recommended_action: {
        label: 'Revisar pedido',
        method: 'GET',
        endpoint: '/api/admin/tenants/junin/orders/2',
        href: '/t/junin/pedidos/2',
      },
      signals: { unmatched: 2, detected: 5 },
      pii: { redacted: true },
    },
    {
      id: 'survey:enc_encuesta:3',
      source: 'survey',
      title: 'Encuesta o votacion en monitoreo',
      priority: 'low',
      reason_codes: ['survey_live_monitoring'],
      recommended_action: {
        label: 'Ver analítica',
        method: 'GET',
        endpoint: '/api/v2/public/surveys/demo/live-results',
        href: '/admin/encuestas/3/analytics',
      },
      signals: { responses: 10 },
      pii: { redacted: true },
    },
  ],
});

const aiProviderStatusFixture = (): OperationsAIProviderStatusV1 => ({
  contract_version: 'ai.provider_status_public.v1',
  generated_at: '2026-06-27T12:00:00Z',
  secret_values_exposed: false,
  llm_provider_order: ['gemini', 'openai', 'huggingface'],
  readiness: {
    selected_chat_provider: 'gemini',
    chat_runtime_configured: true,
    chat_ready: false,
    specialized_ai_runtime_configured: true,
    specialized_ai_ready: false,
    status: 'warning',
    warnings: ['huggingface_quota_or_payment_required', 'chat_capability_live_verification_missing'],
  },
  providers: {
    gemini: {
      provider: 'gemini',
      configured: true,
      runtime_configured: true,
      provider_order_enabled: true,
      chat_model: 'gemini-2.5-flash',
    },
    openai: {
      provider: 'openai',
      configured: true,
      runtime_configured: true,
      key_configured: true,
      chat_default: true,
      runtime_status: 'configured_unverified',
      credential_status: 'present_unverified',
      live_verified: false,
      live_verified_at: null,
    },
    huggingface: {
      provider: 'huggingface',
      configured: true,
      enabled: true,
      runtime_configured: true,
      runtime_status: 'degraded',
      quota_depleted: true,
      fallback_behavior: 'deterministic_local_fallback',
      last_failure: {
        reason_code: 'huggingface_quota_or_payment_required',
        task: 'zero_shot',
        error_type: 'RuntimeError',
      },
    },
  },
  openai_suite: {
    contract_version: 'openai.suite_readiness.v1',
    status: 'unverified',
    key_configured: true,
    runtime_configured: true,
    provider_verification: {
      status: 'present_unverified',
      live_verified: false,
      live_verified_at: null,
      scope: 'provider_connectivity_only',
    },
    capability_evidence_available: false,
    capabilities: {
      chat_responses: {
        key: 'chat_responses',
        status: 'unverified',
        runtime_configured: true,
        provider_live_verified: false,
        live_verified: false,
        live_verified_at: null,
        reason_codes: ['capability_live_verification_missing'],
        configuration_env: ['OPENAI_API_KEY', 'LLM_PROVIDER_ORDER', 'OPENAI_CHAT_MODEL_DEFAULT'],
      },
      vision: {
        key: 'vision',
        status: 'unverified',
        runtime_configured: true,
        provider_live_verified: false,
        live_verified: false,
        live_verified_at: null,
        reason_codes: ['capability_live_verification_missing'],
        configuration_env: ['OPENAI_API_KEY', 'OPENAI_VISION_MODEL'],
      },
      stt: {
        key: 'stt',
        status: 'unverified',
        runtime_configured: true,
        provider_live_verified: false,
        live_verified: false,
        live_verified_at: null,
        reason_codes: ['capability_live_verification_missing'],
        configuration_env: ['OPENAI_API_KEY', 'OPENAI_STT_MODEL'],
      },
      tts: {
        key: 'tts',
        status: 'unverified',
        runtime_configured: true,
        provider_live_verified: false,
        live_verified: false,
        live_verified_at: null,
        reason_codes: ['capability_live_verification_missing'],
        configuration_env: ['OPENAI_API_KEY', 'OPENAI_TTS_MODEL'],
      },
      realtime_voice: {
        key: 'realtime_voice',
        status: 'blocked',
        runtime_configured: false,
        provider_live_verified: false,
        live_verified: false,
        live_verified_at: null,
        reason_codes: ['twilio_request_auth_missing', 'voice_stream_replay_store_missing'],
        configuration_env: [
          'OPENAI_API_KEY',
          'OPENAI_REALTIME_SPEECH_MODEL',
          'TWILIO_AUTH_TOKEN',
          'VOICE_STREAM_SIGNING_SECRET',
          'SOCKETIO_MESSAGE_QUEUE_URL',
        ],
      },
    },
    docling: {
      provider: 'docling',
      enabled: true,
      installed: true,
      runtime_configured: true,
    },
    reason_codes: ['provider_live_verification_missing', 'capability_runtime_configuration_incomplete'],
  },
  model_policy: {
    task_type: 'analytics',
    primary_provider: 'gemini',
    selected_provider: 'fallback',
  },
  frontend_contract: {
    render_as: 'operations_ai_provider_status',
    advisory_only: true,
    access_tenant_scoped: true,
    configuration_scope: 'platform_runtime',
  },
});

const mapConfigFixture = (): PublicMapConfigV1 => ({
  provider: 'maplibre',
  available_providers: ['maplibre'],
});

const LocationObserver = () => {
  const location = useLocation();
  return <output data-testid="navigation-location">{location.pathname}{location.search}</output>;
};

const abrirParte = (name: string | RegExp) => fireEvent.click(screen.getByRole('tab', { name }));
/** Opens the board on its map, as a link to #operations-heatmap does. */
const renderMapa = (...args: Parameters<typeof renderPanel>) => {
  window.history.replaceState(null, '', '#operations-heatmap');
  return renderPanel(...args);
};
/** The same board as whoever runs the platform sees it: with the providers and the server's settings. */
const renderComoPlataforma = () => {
  panelAuthority.role = 'superadmin';
  panelAuthority.privateSlug = 'actor-home';
  return renderPanel(false, '/perfil?tenant_slug=junin');
};
const renderPanel = (observeLocation = false, initialEntry = '/') => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
    },
  });

  return render(
    <MemoryRouter initialEntries={[initialEntry]}><QueryClientProvider client={queryClient}>
      <OperationsDashboardPanel />
      {observeLocation ? <LocationObserver /> : null}
    </QueryClientProvider></MemoryRouter>,
  );
};

const receivingMonitorFixture = (overrides: Record<string, unknown> = {}): OperationsBucketItem => ({
  id: '634', title: 'Votación verificada', slug: 'votacion-verificada', status: 'publicada',
  phase: 'live_voting', state: 'live_collecting', published: true,
  accepts_responses: true, can_share: true, show_live_results: true,
  public_access: { contract_version: 'surveys.public_access.v1', allowed: true },
  public_url: '/e/votacion-verificada',
  live_results_endpoint: '/api/v2/public/surveys/votacion-verificada/live-results',
  admin_url: '/admin/encuestas/634/analytics?focus=live', responses: 1,
  ...overrides,
});

const surveyRoomFixture = (monitors: OperationsBucketItem[], summary: Record<string, unknown> = {}): OperationsDashboardV1 => ({
  ...dashboardFixture(),
  surveys: {
    summary: { responses: 1, accepting_responses: 0 },
    live_control_room: {
      enabled: true, state: 'live',
      summary: { live_surveys: 3, responses: 1, ...summary },
      monitors,
      actions: [
        { id: 'open_surveys_admin', label: 'Abrir encuestas' },
        { id: 'suggest_whatsapp', label: 'Invitar por WhatsApp', template_id: 'survey_invite' },
        { id: 'public_qr', label: 'Compartir QR', endpoint: '/api/v2/public/surveys/votacion-verificada/qr' },
      ],
    },
  },
});

// Synthetic contract fixture: categories remain measurable without GPS points.
const zeroGpsCategoryFixture = (): OperationsHeatmapV1 => heatmapFixture({
  tenant: { slug: 'junin', id: 22 }, points: [], facets: [], segments: {}, category_layers: [],
  summary: { points: 0 }, render_contract: { state: 'empty', layers: ['tickets'] },
  quality: { state: 'empty', visible_points: 0, total_ticket_records: 56, coverage_percent: 0, pending_geocode: 56 },
  privacy: { mode: 'privileged_exact' },
  territorial_facets: {
    contract_version: 'operations.heatmap.territorial_facets.v1',
    categories: [
      ['luminarias', 'Luminarias', 35], ['arbol', 'Árbol / Poda', 9], ['limpieza', 'Limpieza', 4],
      ['agua', 'Agua', 3], ['bache', 'Bache', 2], ['transito', 'Tránsito', 2], ['otros', 'Otros', 1],
    ].map(([key, label, count]) => ({
      key: String(key), label: String(label), count: Number(count), mapped_count: 0,
      pending_geocode_count: Number(count), outside_jurisdiction_count: 0,
      category_provenance: {
        contract_version: 'operations.category_provenance.v1',
        methods: [{ key: 'identity', count: Number(count) }], fuzzy_matching: false, writes_performed: false,
      },
    })),
  },
});

describe('OperationsDashboardPanel territory UX', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', window.location.pathname);
    vi.clearAllMocks();
    socketMocks.reset();
    tenantContext.slug = 'junin';
    panelAuthority.verified = true;
    panelAuthority.privateSlug = 'junin';
    panelAuthority.session = true;
    panelAuthority.ordersRead = true;
    panelAuthority.role = 'admin_municipio';
    panelAuthority.kind = 'municipio';
    mocks.ensureReady.mockResolvedValue(undefined);
    mocks.getOperationsDashboardV2.mockResolvedValue(dashboardFixture());
    mocks.getOperationsHeatmapV2.mockResolvedValue(heatmapFixture());
    mocks.getOperationsActionCenterV2.mockResolvedValue(actionCenterFixture());
    mocks.getOperationsAIBriefV2.mockResolvedValue(null);
    mocks.getOperationsAIOpsQueueV2.mockResolvedValue(aiOpsQueueFixture());
    mocks.getOperationsAIProviderStatusV2.mockResolvedValue(aiProviderStatusFixture());
    mocks.getOperationsFreshnessV2.mockResolvedValue(freshnessFixture());
    mocks.getPublicMapConfigV1.mockResolvedValue(mapConfigFixture());
  });

  it('compares published claim counts and reveals remaining groups with the keyboard', async () => {
    const user = userEvent.setup();
    const data = dashboardFixture();
    const longLabel = 'Mantenimiento de espacios públicos y accesos peatonales';
    mocks.getOperationsDashboardV2.mockResolvedValue({
      ...data,
      tickets: {
        ...data.tickets,
        by_category: [
          { key: 'first', label: longLabel, count: 1200 },
          { key: 'half', label: 'Alumbrado', count: 600 },
          { key: 'zero', label: 'Arbolado', count: 0 },
          { key: 'missing', label: 'Limpieza' },
          ...Array.from({ length: 5 }, (_, i) => ({ key: `group-${i}`, label: `Grupo ${i + 1}`, count: 10 })),
        ],
      },
    });

    renderPanel();
    await user.click(await screen.findByRole('tab', { name: 'Reclamos' }));
    const chart = within(await screen.findByRole('region', { name: 'Reclamos por categoría' }));
    const [first, half, zero, missing] = chart.getAllByRole('listitem');
    expect(within(first).getByText(longLabel)).toBeVisible();
    expect(within(first).getByText('1.200')).toBeVisible();
    expect(half.querySelector('[aria-hidden="true"] > div')).toHaveStyle({ width: '50%' });
    expect(within(zero).getByText('0')).toBeVisible();
    expect(within(missing).getByText('Sin dato')).toBeVisible();
    expect(missing.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(chart.queryByText('Grupo 5')).toBeNull();

    const disclosure = chart.getByRole('button', { name: /Mostrar 1 más/ });
    disclosure.focus();
    await user.keyboard('{Enter}');
    expect(disclosure).toHaveAttribute('aria-expanded', 'true');
    expect(disclosure).toHaveFocus();
    expect(chart.getByText('Grupo 5')).toBeVisible();
    expect(half.querySelector('[aria-hidden="true"] > div')).toHaveStyle({ width: '50%' });
    await user.keyboard(' ');
    expect(disclosure).toHaveAttribute('aria-expanded', 'false');
    expect(chart.queryByText('Grupo 5')).toBeNull();
  });

  it('separates configured voting from reception and preserves private historical analytics for blocked surveys', async () => {
    mocks.getOperationsDashboardV2.mockResolvedValue(surveyRoomFixture([
      receivingMonitorFixture({ id: '631', title: 'Votación cerrada', status: 'cerrada', phase: 'closed', accepts_responses: false, can_share: false, public_access: { contract_version: 'surveys.public_access.v1', allowed: false }, admin_url: '/admin/encuestas/631/analytics?focus=live' }),
      receivingMonitorFixture({ id: '632', title: 'Votación borrador', status: 'borrador', phase: 'draft', accepts_responses: false, can_share: false, public_access: { contract_version: 'surveys.public_access.v1', allowed: false }, admin_url: '/admin/encuestas/632/analytics?focus=live' }),
      receivingMonitorFixture({ accepts_responses: false, can_share: false, public_access: { contract_version: 'surveys.public_access.v1', allowed: false, reason_code: 'survey_tenant_jurisdiction_unverified' } }),
    ], { accepting_responses: 0, configured_monitors: 3 }));
    renderPanel();
    const room = await screen.findByTestId('operations-survey-control-room');
    expect(within(room).getByText('Habilitadas para participar').parentElement).toHaveTextContent('0');
    expect(within(room).getByText('Votaciones configuradas').parentElement).toHaveTextContent('3');
    expect(room).toHaveTextContent('Participación finalizada');
    expect(room).toHaveTextContent('Borrador');
    expect(room).toHaveTextContent('Participación pendiente de habilitación');
    expect(room).not.toHaveTextContent('recolectando');
    expect(within(room).queryByRole('link', { name: /Abrir pública|Resultados API/ })).toBeNull();
    expect(room).not.toHaveTextContent('Invitar por WhatsApp');
    expect(room).not.toHaveTextContent('Compartir QR');
    abrirParte('Encuestas y canales');
    expect(within(room).getAllByRole('link', { name: 'Analítica' }).map(link => link.getAttribute('href'))).toEqual([
      '/admin/encuestas/631/analytics?focus=live&tenant=junin',
      '/admin/encuestas/632/analytics?focus=live&tenant=junin',
      '/admin/encuestas/634/analytics?focus=live&tenant=junin',
    ]);
    abrirParte('Resumen');
    expect(screen.getByRole('link', { name: /Ver encuestas/i })).toHaveAttribute('href', '/admin/encuestas?tenant=junin');
  });

  it.each([
    { name: 'legacy metadata absent', fields: { accepts_responses: undefined, can_share: undefined, public_access: undefined, phase: undefined } },
    { name: 'public access veto', fields: { public_access: { contract_version: 'surveys.public_access.v1', allowed: false } } },
    { name: 'sharing veto', fields: { can_share: false } },
    { name: 'reception veto', fields: { accepts_responses: false } },
    { name: 'closed status with contradictory flags', fields: { status: 'cerrada' } },
    { name: 'draft phase with contradictory flags', fields: { phase: 'draft' } },
    { name: 'string booleans', fields: { accepts_responses: 'true', can_share: 'true' } },
  ])('fails closed for $name despite legacy live state and public URLs', async ({ fields }) => {
    mocks.getOperationsDashboardV2.mockResolvedValue(surveyRoomFixture([receivingMonitorFixture(fields)]));
    renderPanel();
    const room = await screen.findByTestId('operations-survey-control-room');
    expect(within(room).queryByRole('link', { name: /Abrir pública|Resultados API/ })).toBeNull();
    expect(within(room).getByText('Habilitadas para participar').parentElement).toHaveTextContent('No informadas');
    expect(room).not.toHaveTextContent('recolectando');
    expect(room).not.toHaveTextContent('Invitar por WhatsApp');
  });

  it('shows public reception only with authoritative permission and keeps hidden live results closed', async () => {
    mocks.getOperationsDashboardV2.mockResolvedValue(surveyRoomFixture([
      receivingMonitorFixture(),
      receivingMonitorFixture({ id: '635', title: 'Encuesta sin resultados públicos', phase: 'collecting', show_live_results: false, public_url: '/e/otra', admin_url: '/admin/encuestas/635/analytics' }),
    ], { accepting_responses: 2, configured_monitors: 2 }));
    renderPanel();
    const room = await screen.findByTestId('operations-survey-control-room');
    abrirParte('Encuestas y canales');
    expect(within(room).getAllByRole('link', { name: 'Abrir pública' })).toHaveLength(2);
    expect(within(room).getAllByRole('link', { name: 'Resultados API' })).toHaveLength(1);
    expect(room).toHaveTextContent('Recibiendo votos');
    expect(room).toHaveTextContent('Recibiendo respuestas');
  });

  it('rejects private analytics links carrying a different tenant or survey identity', async () => {
    mocks.getOperationsDashboardV2.mockResolvedValue(surveyRoomFixture([
      receivingMonitorFixture({ admin_url: '/admin/encuestas/634/analytics?tenant=otro-tenant' }),
      receivingMonitorFixture({ id: '635', admin_url: '/admin/encuestas/634/analytics' }),
    ], { accepting_responses: 2, configured_monitors: 2 }));
    renderPanel();
    const room = await screen.findByTestId('operations-survey-control-room');
    expect(within(room).queryByRole('link', { name: 'Analítica' })).toBeNull();
  });

  it('offers all seven trusted categories without GPS and sends the exact canonical key to the backend', async () => {
    const fixture = zeroGpsCategoryFixture();
    mocks.getOperationsHeatmapV2.mockResolvedValue(fixture);
    renderMapa();
    const category = await screen.findByLabelText('Categoría');
    expect(within(category).getAllByRole('option')).toHaveLength(8);
    expect(within(category).getByRole('option', { name: 'Árbol / Poda (9)' })).toHaveAttribute('value', 'arbol');
    expect(screen.queryByTestId('premium-territory-heatmap')).toBeNull();
    expect(screen.getByText('Todavía no hay casos con ubicación en este período')).toBeInTheDocument();
    expect(screen.queryByText(/Los filtros aparecen cuando/)).toBeNull();
    expect(screen.queryByLabelText('Barrio')).toBeNull();
    fireEvent.change(category, { target: { value: 'luminarias' } });
    await waitFor(() => expect(mocks.getOperationsHeatmapV2).toHaveBeenLastCalledWith(expect.objectContaining({ tenantSlug: 'junin', categoria: 'luminarias' })));
    expect(fixture.territorial_facets?.categories?.[0].category_provenance).toEqual({
      contract_version: 'operations.category_provenance.v1', methods: [{ key: 'identity', count: 35 }], fuzzy_matching: false, writes_performed: false,
    });
    expect(screen.queryByTestId('premium-territory-heatmap')).toBeNull();
    expect(screen.getByText('Todavía no hay casos con ubicación en este período')).toBeInTheDocument();
  });

  it.each(['wrong contract', 'wrong facet tenant', 'privacy suppressed'])('does not promote territorial category metadata with %s', async (reason) => {
    const fixture = zeroGpsCategoryFixture();
    if (reason === 'wrong contract') fixture.territorial_facets!.contract_version = 'operations.heatmap.territorial_facets.untrusted';
    if (reason === 'wrong facet tenant') fixture.territorial_facets!.tenant_slug = 'otro-tenant';
    if (reason === 'privacy suppressed') fixture.privacy!.suppressed = { categories: true };
    mocks.getOperationsHeatmapV2.mockResolvedValue(fixture);
    renderMapa();
    await screen.findByText('Mapa de casos');
    expect(screen.queryByLabelText('Categoría')).toBeNull();
    expect(screen.queryByTestId('premium-territory-heatmap')).toBeNull();
    expect(screen.getByText('Todavía no hay casos con ubicación en este período')).toBeInTheDocument();
  });

  it('waits through ten seconds of startup before dispatching and accepting the eight private reads', async () => {
    vi.useFakeTimers();
    try {
      let finishStartup!: () => void;
      const startup = new Promise<void>(resolve => { finishStartup = resolve; });
      mocks.ensureReady.mockReturnValue(startup);
      renderMapa();
      await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
      expect(mocks.getOperationsDashboardV2).not.toHaveBeenCalled();
      expect(mocks.getOperationsHeatmapV2).not.toHaveBeenCalled();
      expect(screen.queryByText('operations_heatmap_timeout')).not.toBeInTheDocument();
      await act(async () => { finishStartup(); await vi.advanceTimersByTimeAsync(10); });
      expect(mocks.getOperationsDashboardV2).toHaveBeenCalledOnce();
      expect(mocks.getOperationsHeatmapV2).toHaveBeenCalledOnce();
      expect(mocks.getOperationsActionCenterV2).toHaveBeenCalledOnce();
      expect(mocks.getOperationsAIBriefV2).toHaveBeenCalledOnce();
      expect(mocks.getOperationsAIOpsQueueV2).toHaveBeenCalledOnce();
      expect(mocks.getOperationsAIProviderStatusV2).toHaveBeenCalledOnce();
      expect(mocks.getOperationsFreshnessV2).toHaveBeenCalledOnce();
      expect(mocks.getPublicMapConfigV1).toHaveBeenCalledOnce();
      expect(screen.getByTestId('premium-territory-heatmap')).toHaveTextContent('premium map 2 puntos');
    } finally { vi.useRealTimers(); }
  });

  it('does not dispatch pending private reads after the dashboard unmounts during startup', async () => {
    let finishStartup!: () => void;
    mocks.ensureReady.mockReturnValue(new Promise<void>(resolve => { finishStartup = resolve; }));
    const view = renderPanel();
    view.unmount();
    await act(async () => { finishStartup(); });
    expect(mocks.getOperationsDashboardV2).not.toHaveBeenCalled();
    expect(mocks.getOperationsHeatmapV2).not.toHaveBeenCalled();
    expect(mocks.getOperationsActionCenterV2).not.toHaveBeenCalled();
  });

  it('does not dispatch pending private reads after the authentication generation changes', async () => {
    let finishStartup!: () => void;
    mocks.ensureReady.mockReturnValue(new Promise<void>(resolve => { finishStartup = resolve; }));
    renderPanel();
    advanceChatbocSessionRevision();
    await act(async () => { finishStartup(); });
    expect(mocks.getOperationsDashboardV2).not.toHaveBeenCalled();
    expect(mocks.getOperationsHeatmapV2).not.toHaveBeenCalled();
    expect(mocks.getPublicMapConfigV1).not.toHaveBeenCalled();
  });

  it('opens the authorized location queue with current category and zone without refetching', async () => {
    const fixture = heatmapFixture();
    fixture.facets?.push({ key: 'zona', query_param: 'zona', label: 'Zona', items: [{ key: 'Centro', label: 'Centro', count: 1 }] });
    mocks.getOperationsHeatmapV2.mockResolvedValue(fixture);
    renderMapa(true);
    await screen.findByTestId('operations-heatmap');
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'alumbrado' } });
    fireEvent.change(await screen.findByLabelText('Zona declarada'), { target: { value: 'Centro' } });
    await waitFor(() => expect(mocks.getOperationsHeatmapV2).toHaveBeenLastCalledWith(expect.objectContaining({ categoria: 'alumbrado', barrio: 'Centro' })));
    const link = await screen.findByRole('link', { name: 'Revisar cola' });
    const destination = '/perfil?tab=tickets&tenant_slug=junin&focus=open_geocoding_queue&categoria=alumbrado&zona=Centro';
    expect(link).toHaveAttribute('href', destination);
    const reads = mocks.getOperationsHeatmapV2.mock.calls.length;
    fireEvent.click(link);
    expect(screen.getByTestId('navigation-location')).toHaveTextContent(destination);
    expect(mocks.getOperationsHeatmapV2).toHaveBeenCalledTimes(reads);
    fireEvent.click(screen.getByText('Calidad del mapa y lectura del territorio'));
    expect(screen.getByText('Actualización por consulta')).toBeVisible();
    expect(screen.getByText('Consulta periódica')).toBeVisible();
    expect(screen.queryByText(/^activo$/i)).not.toBeInTheDocument();
    // The address of the service is for whoever runs the platform, not for the team that answers the cases.
    expect(screen.queryByText('Detalles de la actualización de ubicación')).toBeNull();
  });

  it('keeps the technical detail of the location update for the platform, folded', async () => {
    window.history.replaceState(null, '', '#operations-heatmap');
    renderComoPlataforma();
    const details = (await screen.findByText('Detalles de la actualización de ubicación')).closest('details');
    expect(details).not.toHaveAttribute('open');
    expect(details).toHaveTextContent('/api/tickets/{record_id}/ubicacion');
  });

  it('says why the map is off when the cases do have a place', async () => {
    mocks.getOperationsHeatmapV2.mockResolvedValue(heatmapFixture({
      points: [], render_contract: { state: 'empty', layers: [], can_render_heatmap: false },
      jurisdiction: { map_eligibility_state: 'blocked', unverified_coordinate_records: 42 } as OperationsHeatmapV1['jurisdiction'],
    }));
    renderMapa();
    expect(await screen.findByText('El mapa todavía no está habilitado')).toBeVisible();
    expect(screen.getByText(/Hay 42 casos con ubicación\. Para mostrarlos falta cargar el límite oficial/)).toBeVisible();
    expect(screen.queryByText('Todavía no hay casos con ubicación en este período')).toBeNull();
  });

  it('preserves the verified SuperAdmin selection when opening the executive claim queue', async () => {
    panelAuthority.role = 'superadmin';
    panelAuthority.privateSlug = 'actor-home';
    const fixture = dashboardFixture();
    fixture.queue_truth = { queue_snapshot: { links: { open: '/perfil?tab=tickets&focus=open_queue' } } };
    mocks.getOperationsDashboardV2.mockResolvedValue(fixture);
    renderPanel(true, '/perfil?tenant_slug=junin');
    const link = await screen.findByRole('link', { name: /Abrir bandeja de reclamos/ });
    const destination = '/perfil?tab=tickets&focus=open_queue&tenant_slug=junin';
    expect(link).toHaveAttribute('href', destination);
    const reads = mocks.getOperationsDashboardV2.mock.calls.length;
    fireEvent.click(link);
    expect(screen.getByTestId('navigation-location')).toHaveTextContent(destination);
    expect(mocks.getOperationsDashboardV2).toHaveBeenCalledTimes(reads);
    expect(mocks.getOperationsDashboardV2.mock.calls.every(([options]) => options.tenantSlug === 'junin')).toBe(true);
  });

  it.each([
    'https://foreign.invalid/perfil?tab=tickets', '//foreign.invalid/perfil?tab=tickets',
    '/perfil?tab=tickets&tenant_slug=foreign-org', '/perfil?tab=tickets&tenant=foreign-org',
    '/perfil?tab=tickets&tenantSlug=foreign-org', '/perfil?tab=tickets&tenant_id=99',
    '/perfil?tab=tickets&tenant_slug=junin&tenant_slug=foreign-org',
    '/perfil?tab=tickets&tenant_slug=junin&tenant_slug=junin',
    '/perfil?tab=tickets&tab=chat', '/perfil?tab=tickets&focus=other_queue',
    '/perfil?tab=tickets#foreign', '/perfil?tab=tickets\\foreign', '/otra?tab=tickets', '',
  ])('does not substitute a fallback for an invalid supplied executive queue link %j', async (href) => {
    const fixture = dashboardFixture();
    fixture.queue_truth = { queue_snapshot: { links: { open: href } } };
    mocks.getOperationsDashboardV2.mockResolvedValue(fixture);
    renderPanel();
    await screen.findByTestId('operations-command-cockpit');
    expect(screen.queryByRole('link', { name: /Abrir bandeja de reclamos/ })).not.toBeInTheDocument();
  });

  it('keeps the executive queue unavailable without a confirmed response origin', async () => {
    const fixture = dashboardFixture();
    delete fixture.tenant;
    mocks.getOperationsDashboardV2.mockResolvedValue(fixture);
    renderPanel();
    await screen.findByTestId('operations-command-cockpit');
    expect(screen.queryByRole('link', { name: /Abrir bandeja de reclamos/ })).not.toBeInTheDocument();
  });

  it('associates the backend period label with the selector and preserves category filters when changing it', async () => {
    const fixture = heatmapFixture();
    fixture.ui = { labels: { period_filter: 'Período de consulta' } };
    mocks.getOperationsHeatmapV2.mockResolvedValue(fixture);
    renderMapa();
    const selector = await screen.findByRole('combobox', { name: 'Período de consulta' });
    expect(screen.getByLabelText('Período de consulta')).toBe(selector);
    expect(selector).toHaveAttribute('id');
    expect(screen.getByText('Período de consulta').closest('label')).toHaveAttribute('for', selector.id);
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'alumbrado' } });
    await waitFor(() => expect(mocks.getOperationsHeatmapV2).toHaveBeenLastCalledWith(expect.objectContaining({ categoria: 'alumbrado' })));
    fireEvent.change(selector, { target: { value: '7' } });
    await waitFor(() => expect(mocks.getOperationsHeatmapV2).toHaveBeenLastCalledWith(expect.objectContaining({ tenantSlug: 'junin', categoria: 'alumbrado', days: '7' })));
  });

  it.each([
    { enabled: false }, { enabled: 'true' }, { writes_enabled: true }, { action_type: 'api' },
    { tenant_slug: 'tierra-del-fuego' },
    { tenantSlug: 'tierra-del-fuego' },
    { href: 'https://foreign.invalid/perfil?tab=tickets&tenant_slug=junin&focus=open_geocoding_queue' },
    { href: '//foreign.invalid/perfil?tab=tickets&tenant_slug=junin&focus=open_geocoding_queue' },
    { href: '/perfil?tab=tickets&tenant_slug=tierra-del-fuego&focus=open_geocoding_queue' },
    { href: '/perfil?tab=tickets&tenant_slug=junin&focus=open_geocoding_queue&tenant=tierra-del-fuego' },
    { href: '/perfil?tab=tickets&tenant_slug=junin&focus=open_geocoding_queue&tenant_id=46' },
    { href: '/perfil?tab=tickets&tenant_slug=junin&tenant_slug=tierra-del-fuego&focus=open_geocoding_queue' },
    { href: '/perfil?tab=tickets&tenant_slug=junin&focus=open_geocoding_queue#foreign' },
    { href: '/perfil?tab=tickets&tenant_slug=junin&focus=open_geocoding_queue\\foreign' },
  ])('does not offer queue navigation for an unauthorized or conflicting action %j', async (override) => {
    const fixture = heatmapFixture();
    Object.assign(fixture.geocoding!.guidance!.recommended_actions![0], override);
    mocks.getOperationsHeatmapV2.mockResolvedValue(fixture);
    renderMapa();
    await screen.findByTestId('operations-heatmap');
    expect(screen.queryByRole('link', { name: 'Revisar cola' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Revisar cola' })).not.toBeInTheDocument();
  });

  it.each(['municipio', 'pyme'] as const)('prioritizes the verified %s contract and keeps commerce available without changing read scope', async (kind) => {
    panelAuthority.kind = kind;
    const fixture = dashboardFixture();
    fixture.frontend_contract!.labels = { commerce_secondary_title: 'Actividad publicada adicional', commerce: 'Pedidos publicados', assisted_orders: 'Solicitudes asistidas' };
    mocks.getOperationsDashboardV2.mockResolvedValue(fixture);
    renderPanel();
    const metrics = await screen.findByTestId('operations-cockpit-metrics');
    const commerce = screen.getByTestId('operations-commerce');
    expect(metrics).toBeVisible();
    abrirParte('Mapa de calor');
    expect(screen.getByTestId('operations-heatmap')).toBeVisible();
    abrirParte(/^Acciones/);
    expect(screen.getByTestId('operations-ai-queue')).toBeVisible();
    expect(document.getElementById('operations-actions')).toBeVisible();
    if (kind === 'municipio') abrirParte('Resumen');
    if (kind === 'municipio') {
      expect(metrics).not.toHaveTextContent('Solicitudes asistidas');
      expect(commerce).not.toBeVisible();
      expect(commerce.closest('details')).not.toHaveAttribute('open');
      fireEvent.click(screen.getByText('Actividad publicada adicional'));
      expect(commerce).toBeVisible();
    } else {
      expect(metrics).toHaveTextContent('Solicitudes asistidas');
      expect(commerce).toBeVisible();
      expect(commerce.closest('details')).toBeNull();
      expect(screen.queryByText('Actividad publicada adicional')).not.toBeInTheDocument();
    }
    expect(commerce).toHaveTextContent('Pedidos publicados');
    abrirParte('Resumen');
    expect(screen.getByRole('link', { name: /Abrir pedidos asistidos/ })).toHaveAttribute('href', '/pedidos?focus=assisted&tenant_slug=junin');
    for (const [name, read] of Object.entries(mocks)) {
      if (name === 'ensureReady') continue;
      expect(read).toHaveBeenCalledOnce();
      expect(read.mock.calls[0][0]).toMatchObject({ tenantSlug: 'junin' });
      expect(read.mock.calls[0][0]).not.toHaveProperty('organizationKind');
      expect(read.mock.calls[0][0]).not.toHaveProperty('kind');
    }
  });

  it('does not advertise commerce in a municipal workspace without published activity', async () => {
    const fixture = dashboardFixture();
    fixture.summary = { ...fixture.summary, assisted_orders: 0, orders_needing_review: 0, unmatched_order_items: 0 };
    fixture.commerce = {
      summary: { orders: 0, source_records: 0, assisted_orders: 0, orders_needing_review: 0, unmatched_items: 0, total_monetary: 0, currencies: 1 },
      review_items: [], by_origin: [{ key: 'widget', count: 0 }], by_source_model: [], by_request_kind: [],
      totals_by_currency: [{ key: 'ARS', count: 0, amount: 0 }],
    };
    mocks.getOperationsDashboardV2.mockResolvedValue(fixture);
    renderPanel();
    const metrics = await screen.findByTestId('operations-cockpit-metrics');
    expect(metrics).not.toHaveTextContent('Pedidos');
    expect(screen.queryByTestId('operations-commerce')).not.toBeInTheDocument();
    expect(screen.queryByText('Actividad adicional')).not.toBeInTheDocument();
  });

  it('reveals secondary anchors without dispatching new reads and retains provider recovery', async () => {
    const fixture = dashboardFixture();
    fixture.employees = { summary: { coverage_rate: 80 }, items: [{ label: 'Equipo publicado', count: 6 }] };
    fixture.trends = { items: [{ label: 'Tendencia publicada', current: 12, previous: 10 }] };
    fixture.chats = { by_channel: [{ label: 'Canal publicado', count: 9 }] };
    mocks.getOperationsDashboardV2.mockResolvedValue(fixture);
    mocks.getOperationsAIProviderStatusV2.mockRejectedValueOnce(new Error('operations_ai_provider_status_timeout')).mockResolvedValue(aiProviderStatusFixture());
    renderPanel();
    const provider = await screen.findByTestId('operations-ai-provider-status');
    expect(provider).not.toBeVisible();
    expect(screen.getByText('Equipo publicado')).not.toBeVisible();
    expect(screen.getByText('Tendencia publicada')).not.toBeVisible();
    expect(screen.getByText('Canal publicado')).not.toBeVisible();
    const reads = Object.entries(mocks).filter(([name]) => name !== 'ensureReady').map(([name, read]) => [name, read.mock.calls.length] as const);
    abrirParte('Equipo');
    expect(screen.getByText('Equipo publicado')).toBeVisible();
    abrirParte('Encuestas y canales');
    // With nothing else in that part, the detail is already open.
    expect(screen.getByText('Canal publicado')).toBeVisible();
    expect(screen.getByText('Equipo publicado')).not.toBeVisible();
    abrirParte('Integraciones IA');
    expect(provider).toBeVisible();
    expect(provider).toHaveTextContent('No pudimos consultar el estado de la inteligencia artificial');
    for (const [name, calls] of reads) expect(mocks[name as keyof typeof mocks]).toHaveBeenCalledTimes(calls);
    fireEvent.click(within(provider).getByRole('button', { name: 'Actualizar integraciones IA' }));
    await waitFor(() => expect(provider).toHaveTextContent('Responder mensajes'));
    expect(mocks.getOperationsAIProviderStatusV2).toHaveBeenCalledTimes(2);
    abrirParte('Resumen');
    fireEvent.click(screen.getByRole('link', { name: /Revisar cola IA/i }));
    expect(screen.getByTestId('operations-ai-queue')).toBeVisible();
    expect(provider).not.toBeVisible();
    // The link also changes the address, a moment later: wait for it so it does not land on the next test.
    await waitFor(() => expect(window.location.hash).toBe('#operations-ai-queue'));
  });

  it('restores a direct secondary anchor once and respects a later manual collapse', async () => {
    const originalUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    window.history.replaceState(null, '', '#operations-ai-provider-status');
    try {
      renderPanel();
      const provider = await screen.findByTestId('operations-ai-provider-status');
      await waitFor(() => expect(screen.getByTestId('operations-ai-provider-status')).toBeVisible());
      abrirParte('Resumen');
      expect(provider).not.toBeVisible();
      fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
      await waitFor(() => expect(mocks.getOperationsDashboardV2).toHaveBeenCalledTimes(2));
      expect(provider).not.toBeVisible();
    } finally {
      window.history.replaceState(null, '', originalUrl);
    }
  });

  it('surfaces territorial quality, layers, filters and geocoding queue around the premium map', async () => {
    renderPanel();

    expect(await screen.findByTestId('operations-command-cockpit')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Abrir bandeja de reclamos/i }).getAttribute('href')).toBe('/perfil?tab=tickets&tenant_slug=junin');
    fireEvent.click(screen.getByText('Actividad adicional'));
    expect(screen.getByRole('link', { name: /Abrir pedidos asistidos/i }).getAttribute('href')).toBe('/pedidos?focus=assisted&tenant_slug=junin');
    abrirParte('Resumen');
    expect(screen.getByRole('link', { name: /Ver mapa de calor/i }).getAttribute('href')).toBe('#operations-heatmap');
    expect(screen.getByRole('link', { name: /Revisar cola IA/i }).getAttribute('href')).toBe('#operations-ai-queue');
    expect(screen.getByRole('link', { name: /Ver encuestas/i }).getAttribute('href')).toBe('/admin/encuestas?tenant=junin');
    fireEvent.click(screen.getByRole('link', { name: /Ver mapa de calor/i }));
    expect(screen.getByTestId('operations-heatmap')).toBeVisible();
    expect(screen.getByTestId('operations-ai-queue')).toBeTruthy();
    const commercePanel = screen.getByTestId('operations-commerce');
    expect(commercePanel).toHaveTextContent('Pedidos y ventas');
    expect(commercePanel).toHaveTextContent('1 a revisar');
    expect(commercePanel).toHaveTextContent('1 espejo unificado');
    expect(commercePanel).toHaveTextContent('52.500');
    expect(commercePanel).toHaveTextContent('Pedidos asistidos 2');
    expect(commercePanel).toHaveTextContent('Pedido asistido requiere revision');
    expect(commercePanel).toHaveTextContent('5 detectados');
    expect(commercePanel).toHaveTextContent('3 sin resolver');
    expect(commercePanel.querySelector('a')?.getAttribute('href')).toBe(
      '/perfil?tab=pedidos&order_id=conversational%3A2&focus=assisted_order_queue',
    );
    expect(await screen.findByText('Mapa de casos')).toBeTruthy();
    const decisionBrief = screen.getByTestId('territorial-decision-brief');
    expect(decisionBrief).toHaveTextContent('Mesa territorial inteligente');
    expect(decisionBrief).toHaveTextContent('Donde actuar, por que y con que prioridad');
    expect(decisionBrief).toHaveTextContent('Prioridad territorial');
    expect(decisionBrief).toHaveTextContent('Lectura IA');
    expect(decisionBrief).toHaveTextContent('Que hacer ahora');
    expect(decisionBrief).toHaveTextContent('Alumbrado');
    expect(decisionBrief).toHaveTextContent('High');
    expect(decisionBrief).toHaveTextContent('Revisar conversaciones con riesgo');
    const aiCockpit = screen.getByTestId('territorial-ai-cockpit');
    expect(aiCockpit).toBeTruthy();
    expect(aiCockpit.textContent).toContain('IA territorial');
    expect(aiCockpit.textContent).toContain('fallback local');
    expect(aiCockpit.textContent).toContain('Huggingface');
    expect(aiCockpit.textContent).toContain('Reclamo de servicio publico');
    expect(aiCockpit.textContent).toContain('High');
    expect(aiCockpit.textContent).toContain('8');
    expect(aiCockpit.textContent).toContain('Revisar conversaciones con riesgo');
    expect(aiCockpit.textContent).toContain('Validar ubicaciones exactas');
    expect(aiCockpit.textContent).toContain('Pulsos de riesgo IA');
    expect(screen.getByText('Mapa operativo confiable')).toBeTruthy();
    expect(screen.getAllByText('75%').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Cola de geocodificación')).toBeTruthy();
    expect(screen.getByText('1 pendiente')).toBeTruthy();
    expect(screen.getByText('Av. San Martin 123, Junin')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Tickets reclamos y casos/i }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /Ai risk riesgo y prioridad IA/i }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('premium-territory-heatmap').textContent).toContain('premium map 2 puntos');

    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'alumbrado' } });

    await waitFor(() => {
      expect(mocks.getOperationsHeatmapV2).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantSlug: 'junin',
          include_ai: 0,
          categoria: 'alumbrado',
        }),
      );
    });
    expect(await screen.findByRole('button', { name: /Quitar filtro Categoría Alumbrado/i })).toBeTruthy();
  });

  it.each(['permission', 'profile', 'tenant'] as const)('does not offer the orders link without verified %s authority', async (missing) => {
    panelAuthority.kind = 'pyme';
    if (missing === 'permission') panelAuthority.ordersRead = false;
    else if (missing === 'profile') panelAuthority.verified = false;
    else mocks.getOperationsDashboardV2.mockResolvedValue({ ...dashboardFixture(), tenant: undefined });
    renderPanel();
    if (missing === 'profile') {
      expect(screen.getByText('Seleccioná una organización')).toBeVisible();
      Object.values(mocks).forEach(mock => expect(mock).not.toHaveBeenCalled());
    } else await screen.findByTestId('operations-command-cockpit');
    expect(screen.queryByRole('link', { name: /Abrir pedidos asistidos/i })).not.toBeInTheDocument();
  });

  it('exposes backend segments.zone as a declared-zone filter', async () => {
    mocks.getOperationsHeatmapV2.mockResolvedValue(
      heatmapFixture({
        segments: {
          zone: [
            { key: 'centro', label: 'Centro declarado', count: 2 },
            { key: 'sin_zona', label: 'Sin zona', count: 1 },
          ],
        },
      }),
    );

    renderMapa();

    const zoneFilter = await screen.findByLabelText('Zona declarada');
    expect(zoneFilter).toHaveTextContent('Centro declarado');
    expect(zoneFilter).not.toHaveTextContent('Sin zona');
    fireEvent.change(zoneFilter, { target: { value: 'centro' } });

    await waitFor(() => {
      expect(mocks.getOperationsHeatmapV2).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantSlug: 'junin',
          include_ai: 0,
          barrio: 'centro',
        }),
      );
    });
  });

  it('excludes points that do not declare the active filter field', async () => {
    const fixture = heatmapFixture();
    fixture.points = [
      { ...fixture.points[0], categoria: 'alumbrado' },
      { ...fixture.points[1], categoria: undefined, category: undefined },
    ];
    mocks.getOperationsHeatmapV2.mockResolvedValue(fixture);

    renderMapa();

    expect(await screen.findByTestId('premium-territory-heatmap')).toHaveTextContent('premium map 2 puntos');
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'alumbrado' } });

    await waitFor(() => {
      expect(screen.getByTestId('premium-territory-heatmap')).toHaveTextContent('premium map 1 puntos');
    });
  });

  it('keeps the declared-zone selector honest and disabled when backend only publishes placeholders', async () => {
    const fixture = heatmapFixture({
      segments: {
        zone: [
          { key: 'sin_zona', label: 'Sin zona', count: 1 },
          { key: 'unknown', label: 'Unknown', count: 1 },
        ],
      },
    });
    fixture.points = fixture.points.map((point) => ({ ...point, barrio: 'sin barrio' }));
    mocks.getOperationsHeatmapV2.mockResolvedValue(fixture);

    renderMapa();

    const zoneFilter = await screen.findByLabelText('Zona declarada');
    expect(zoneFilter).toBeDisabled();
    expect(zoneFilter).toHaveValue('');
    expect(zoneFilter).toHaveTextContent('Todos');
    expect(zoneFilter).not.toHaveTextContent('Sin zona');
    expect(zoneFilter).not.toHaveTextContent('Unknown');
    expect(screen.getByText('Sin zonas verificadas. Las ubicaciones pendientes no se ofrecen como zonas.')).toBeTruthy();
    expect(screen.getByLabelText('Categoría')).not.toBeDisabled();
    expect(screen.getByLabelText('Categoría')).toHaveTextContent(/alumbrado/i);
  });

  it('does not expose named territorial facets when the privacy contract suppresses zones', async () => {
    mocks.getOperationsHeatmapV2.mockResolvedValue(
      heatmapFixture({
        privacy: {
          mode: 'aggregated',
          suppressed: { zones: true },
        },
        segments: {
          zone: [{ key: 'centro', label: 'Centro declarado', count: 2 }],
        },
      }),
    );

    renderMapa();

    const zoneFilter = await screen.findByLabelText('Zona declarada');
    expect(zoneFilter).toBeDisabled();
    expect(zoneFilter).not.toHaveTextContent('Centro declarado');
    expect(screen.getByText('Segmentación territorial protegida por privacidad.')).toBeTruthy();
    expect(screen.getByLabelText('Categoría')).not.toBeDisabled();
    expect(screen.getByLabelText('Categoría')).toHaveTextContent(/alumbrado/i);
  });

  it('does not render queue truth or a healthy SLA state when the validated contract is unavailable', async () => {
    renderPanel();

    expect(await screen.findByTestId('operations-command-cockpit')).toBeTruthy();
    expect(screen.queryByTestId('operations-queue-truth')).toBeNull();
    expect(screen.getByText('Todavía sin datos de plazos')).toBeTruthy();
    expect(screen.queryByText('Bandeja operativa sin vencidos publicados')).toBeNull();
  });

  it('renders queue snapshot coverage without presenting unknown SLA as healthy', async () => {
    const fixture = dashboardFixture();
    fixture.queue_truth = {
      contract_version: 'operations.queue_truth.v1',
      grain: 'one_current_open_ticket',
      source_models: ['TenantTicket', 'MunicipioTicket', 'PymeTicket'],
      as_of: '2026-08-02T14:30:00+00:00',
      membership_quality: {
        contract_version: 'operations.queue_membership_quality.v1',
        creation_membership: 'created_at_null_or_lte_as_of',
        null_created_at: { policy: 'included_with_unknown_age', included_records: 1 },
        future_created_at: {
          state: 'quarantined',
          policy: 'excluded_from_queue',
          excluded_records: 2,
          by_source_model: [
            { source_model: 'TenantTicket', excluded_records: 1 },
            { source_model: 'MunicipioTicket', excluded_records: 1 },
            { source_model: 'PymeTicket', excluded_records: 0 },
          ],
        },
      },
      coverage: {
        source_records: 12,
        sla: { eligible: 12, known: 8, unknown: 4, non_eligible: 0, known_pct: 66.67 },
      },
      queue_snapshot: {
        grain: 'one_current_open_ticket',
        as_of: '2026-08-02T14:30:00+00:00',
        summary: {
          open_total: 12,
          sla_breached: 2,
          sla_at_risk: 1,
          sla_unknown: 4,
          unassigned: 3,
        },
        sla: {
          eligible: 12,
          known: 8,
          unknown: 4,
          breached: 2,
          at_risk: 1,
          numerator: 2,
          denominator: 8,
          breach_rate_pct: 25,
          at_risk_window_seconds: 14400,
        },
        ownership: {
          assigned: 9,
          unassigned: 3,
          assignment_rate_pct: 75,
        },
        age_buckets: [
          {
            key: 'lt_1h',
            label: 'Menos de 1 hora',
            count: 5,
            href: '/perfil?tab=tickets&focus=open_age_lt_1h',
            link_semantics: 'navigation_only',
            exact_filter: false,
          },
          {
            key: 'gte_7d',
            label: '7 dias o mas',
            count: 2,
            href: '/perfil?tab=tickets&focus=open_age_gte_7d',
            link_semantics: 'navigation_only',
            exact_filter: false,
          },
        ],
        links: {
          open: '/perfil?tab=tickets&focus=open_queue',
          sla_breached: '/perfil?tab=tickets&focus=sla_breached_queue',
          sla_at_risk: '/perfil?tab=tickets&focus=sla_at_risk_queue',
          unassigned: '/perfil?tab=tickets&focus=unassigned_open_queue&agent=unassigned',
        },
        link_contract: {
          open: { semantics: 'navigation_only', exact_filter: false },
          sla_breached: { semantics: 'navigation_only', exact_filter: false },
          sla_at_risk: { semantics: 'navigation_only', exact_filter: false },
          sla_unknown: { semantics: 'navigation_only', exact_filter: false },
          unassigned: { semantics: 'navigation_only', exact_filter: false },
          ownership_by_owner: { semantics: 'navigation_only', exact_filter: false },
          age_buckets: { semantics: 'navigation_only', exact_filter: false },
          reason_code: 'operational_queue_v1_not_yet_bound_to_queue_truth_snapshot',
          notice: 'Los drilldowns exactos están pendientes; estos contadores no abren filtros hasta vincular la bandeja al mismo corte y alcance.',
        },
      },
      period_flow: {
        grain: 'one_ticket_created_in_period',
        summary: { created_total: 6, currently_open: 3, currently_closed: 3 },
        does_not_measure: ['historical_backlog_snapshot'],
      },
    };
    mocks.getOperationsDashboardV2.mockResolvedValue(fixture);

    renderPanel();

    const queuePanel = await screen.findByTestId('operations-queue-truth');
    expect(queuePanel).toHaveTextContent('Casos abiertos ahora');
    expect(queuePanel).not.toHaveTextContent(/snapshot|backlog|SLA|drilldown|cuarentena/i);
    expect(queuePanel).toHaveTextContent('4 casos no tienen plazo de respuesta cargado: no sabemos si están atrasados.');
    expect(queuePanel).toHaveTextContent('2 casos con fecha futura no se cuentan');
    expect(queuePanel).toHaveTextContent('1 caso se cuenta aunque no tiene fecha de creación.');
    expect(queuePanel).toHaveTextContent('de 8 con plazo cargado');
    expect(queuePanel).toHaveTextContent('6 entraron en el período');
    abrirParte('Reclamos');
    // A figure is a way in only when the address says which filter the tray opens with.
    expect(within(queuePanel).getByRole('link', { name: /Sin responsable/ })).toHaveAttribute('href', '/perfil?tab=tickets&focus=unassigned_open_queue&agent=unassigned&tenant_slug=junin');
    expect(within(queuePanel).queryByRole('link', { name: /Fuera de plazo/ })).toBeNull();
    abrirParte('Resumen');
    expect(screen.queryByRole('link', { name: /Menos de 1 hora/i })).toBeNull();
    expect(screen.getByText(/2 fuera de plazo/)).toBeTruthy();
    expect(screen.queryByText('Bandeja operativa sin vencidos publicados')).toBeNull();
    expect(screen.getByRole('link', { name: /Abrir bandeja de reclamos/i }).getAttribute('href')).toBe(
      '/perfil?tab=tickets&focus=open_queue&tenant_slug=junin',
    );
    expect(mocks.getOperationsDashboardV2).toHaveBeenCalledWith(expect.objectContaining({ days: '7' }));
    expect(mocks.getOperationsHeatmapV2).toHaveBeenCalledWith(expect.objectContaining({ days: '7' }));
  });

  it('uses the fastest live contract interval for operational refreshes', async () => {
    const intervalSpy = vi.spyOn(window, 'setInterval');

    try {
      renderMapa();

      expect(await screen.findByText('Mapa de casos')).toBeTruthy();
      expect(intervalSpy).toHaveBeenCalledWith(expect.any(Function), 20_000);
    } finally {
      intervalSpy.mockRestore();
    }
  });

  it('refreshes operational analytics after coalescing a scoped realtime event', async () => {
    renderMapa();

    expect(await screen.findByText('Mapa de casos')).toBeTruthy();
    const initialHeatmapCalls = mocks.getOperationsHeatmapV2.mock.calls.length;
    const initialDashboardCalls = mocks.getOperationsDashboardV2.mock.calls.length;
    expect(socketMocks.socket.on).toHaveBeenCalledWith('ticket.updated', expect.any(Function));

    socketMocks.emit('ticket.updated', {
      tenant_slug: 'junin',
      payload: { ticket_id: 'M-378430' },
    });

    await waitFor(() => {
      expect(mocks.getOperationsHeatmapV2.mock.calls.length).toBeGreaterThan(initialHeatmapCalls);
      expect(mocks.getOperationsDashboardV2.mock.calls.length).toBeGreaterThan(initialDashboardCalls);
    });
  });

  it('ignores realtime operations events scoped to another tenant', async () => {
    renderMapa();

    expect(await screen.findByText('Mapa de casos')).toBeTruthy();
    const initialHeatmapCalls = mocks.getOperationsHeatmapV2.mock.calls.length;

    socketMocks.emit('ticket.updated', {
      tenant_slug: 'otro-tenant',
      payload: { ticket_id: 'M-000001' },
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mocks.getOperationsHeatmapV2.mock.calls.length).toBe(initialHeatmapCalls);
  });

  it('keeps the territorial section visible when the dedicated heatmap endpoint fails', async () => {
    mocks.getOperationsHeatmapV2.mockRejectedValue(new Error('heatmap offline'));

    renderMapa();

    expect(await screen.findByTestId('operations-command-cockpit')).toBeTruthy();
    expect(await screen.findByTestId('operations-heatmap')).toBeTruthy();
    expect(screen.getByText('Mapa temporalmente no disponible')).toBeTruthy();
    expect(screen.getByText('Reintento manual disponible')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Reintentar mapa/i })).toBeTruthy();
    const recoveryMap = screen.getByTestId('premium-territory-heatmap');
    expect(recoveryMap.getAttribute('data-contract')).toBe('operations.heatmap.recovery.v1');
    expect(recoveryMap.textContent).toContain('premium map 0 puntos');
    expect(recoveryMap.textContent).toContain('Mapa territorial en recuperacion');
    expect(screen.getByTestId('operations-ai-queue')).toBeTruthy();
  });

  it('keeps the cockpit, map and AI queue usable when the main dashboard summary times out', async () => {
    mocks.getOperationsDashboardV2.mockRejectedValue(new Error('operations_dashboard_timeout'));

    renderMapa();

    expect(await screen.findByTestId('operations-dashboard-degraded')).toBeTruthy();
    expect(screen.getByText('Tablero en continuidad operativa')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Refrescar resumen/i })).toBeTruthy();
    expect(screen.getByTestId('operations-command-cockpit')).toBeTruthy();
    expect(screen.getByTestId('operations-heatmap')).toBeTruthy();
    expect(screen.getByText('Mapa de casos')).toBeTruthy();
    expect(screen.getByTestId('operations-ai-queue')).toBeTruthy();
    expect(screen.getByText('continuidad activa')).toBeTruthy();
  });

  it('renders the AI operations queue for tickets, assisted orders and surveys', async () => {
    renderPanel();

    expect(await screen.findByText('Para mirar primero')).toBeTruthy();
    expect(screen.getAllByText('Valeria IA-Analytics').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('3 casos')).toBeTruthy();
    expect(screen.getByText('1 urgente')).toBeTruthy();
    expect(screen.getByText('Reclamo requiere revision humana')).toBeTruthy();
    expect(screen.getAllByText('Pedido asistido requiere revision').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Encuesta o votacion en monitoreo')).toBeTruthy();
    abrirParte(/^Acciones/);
    expect(screen.getByRole('link', { name: /Abrir caso/i }).getAttribute('href')).toBe(
      '/t/junin/tickets?ticket_id=1&source=tenant_ticket',
    );
    expect(screen.getByRole('link', { name: /Revisar pedido/i }).getAttribute('href')).toBe('/t/junin/pedidos/2');
    expect(screen.getByRole('link', { name: /Ver analítica/i }).getAttribute('href')).toBe('/admin/encuestas/3/analytics?focus=live');
    await waitFor(() => {
      expect(mocks.getOperationsAIOpsQueueV2).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantSlug: 'junin',
          limit: 12,
        }),
      );
    });
  });

  it('tells a client what the assistant can do, never how the server is set up', async () => {
    renderPanel();

    const panel = await screen.findByTestId('operations-ai-provider-status');
    abrirParte('Integraciones IA');
    await waitFor(() => expect(within(panel).getAllByRole('listitem')).toHaveLength(5));
    expect(panel).toHaveTextContent('Qué puede hacer el asistente');
    expect(within(panel).getByText('Leer fotos').closest('li')).toHaveTextContent('Preparado');
    expect(within(panel).getByText('Atender llamadas').closest('li')).toHaveTextContent('Todavía no');
    expect(panel).not.toHaveTextContent(/[A-Z]{3,}_[A-Z]{3,}|OpenAI|Gemini|Hugging|credencial|runtime|proveedor|tenant/);
    expect(screen.queryByTestId('openai-suite-readiness')).toBeNull();
  });

  it('hides the suggestions from a client while they are switched off', async () => {
    mocks.getOperationsAIOpsQueueV2.mockResolvedValue({ ...aiOpsQueueFixture(), enabled: false, items: [] });
    renderPanel();

    await screen.findByTestId('operations-command-cockpit');
    await waitFor(() => expect(screen.queryByTestId('operations-ai-queue')).toBeNull());
    expect(screen.queryByRole('link', { name: /Revisar cola IA/ })).toBeNull();
  });

  it('renders tenant scoped AI provider status without exposing internals', async () => {
    renderComoPlataforma();

    const panel = await screen.findByTestId('operations-ai-provider-status');
    expect(panel.textContent).toContain('IA operacional');
    expect(panel.textContent).toContain('Gemini');
    expect(panel.textContent).toContain('Hugging Face');
    expect(panel.textContent).toContain('chat configurado · sin verificar');
    expect(panel.textContent).toContain('IA especializada · sin verificar');
    expect(panel.textContent).toContain('solo lectura');
    expect(panel.textContent).toContain('Fallback local seguro');
    expect(panel.textContent).toContain('deterministic local fallback');
    expect(panel.textContent).toContain('huggingface quota or payment required');
    const suite = screen.getByTestId('openai-suite-readiness');
    expect(suite).toHaveTextContent('Suite OpenAI');
    expect(suite).toHaveTextContent('Configurada');
    expect(suite).toHaveTextContent('Sin verificación fechada');
    expect(suite).toHaveTextContent('Configuración compartida de la plataforma Chatboc');
    expect(suite).toHaveTextContent('no es una credencial ni integración propia de este tenant');
    expect(screen.getByTestId('openai-capability-chat_responses')).toHaveTextContent('configurado · sin verificar');
    expect(screen.getByTestId('openai-capability-vision')).toHaveTextContent('Runtime configurado');
    expect(screen.getByTestId('openai-capability-stt')).toHaveTextContent('Audio a texto');
    expect(screen.getByTestId('openai-capability-tts')).toHaveTextContent('Texto a voz');
    expect(screen.getByTestId('openai-capability-realtime_voice')).toHaveTextContent('bloqueado');
    expect(screen.getByTestId('openai-capability-realtime_voice')).toHaveTextContent('Falta autenticar los webhooks de Twilio');
    expect(suite.textContent).toContain('OPENAI_API_KEY');
    expect(suite.textContent).toContain('VOICE_STREAM_SIGNING_SECRET');
    expect(panel.textContent).not.toContain('sk-');
    expect(panel.textContent).not.toContain('hf_');
    await waitFor(() => {
      expect(mocks.getOperationsAIProviderStatusV2).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantSlug: 'junin',
        }),
      );
    });
  });

  it('shows dated provider evidence without promoting unverified modalities', async () => {
    const providerStatus = aiProviderStatusFixture();
    const verifiedAt = new Date(Date.now() - 5 * 60 * 1000).toISOString().replace('.000Z', 'Z');
    providerStatus.openai_suite = {
      ...providerStatus.openai_suite!,
      status: 'partially_verified',
      provider_verification: {
        status: 'live_verified',
        live_verified: true,
        live_verified_at: verifiedAt,
        scope: 'provider_connectivity_only',
      },
    };
    mocks.getOperationsAIProviderStatusV2.mockResolvedValue(providerStatus);

    renderComoPlataforma();

    const suite = await screen.findByTestId('openai-suite-readiness');
    expect(suite).toHaveTextContent('verificación parcial');
    expect(suite).toHaveTextContent('Conectividad verificada');
    expect(suite).toHaveTextContent(new Date(verifiedAt).toISOString().replace('T', ' ').replace('.000Z', ' UTC'));
    expect(screen.getByText('chat configurado · sin verificar')).toBeInTheDocument();
    expect(screen.getByTestId('openai-capability-chat_responses')).toHaveTextContent('configurado · sin verificar');
    expect(screen.getByTestId('openai-capability-vision')).not.toHaveTextContent('verificado en vivo');
  });

  it('renders a missing key as blocked instead of silently ready', async () => {
    const providerStatus = aiProviderStatusFixture();
    const blockedCapabilities = Object.fromEntries(
      Object.entries(providerStatus.openai_suite!.capabilities).map(([key, capability]) => [
        key,
        {
          ...capability,
          status: 'blocked',
          runtime_configured: false,
          reason_codes: ['openai_api_key_missing'],
        },
      ]),
    ) as OperationsOpenAISuiteReadiness['capabilities'];
    providerStatus.openai_suite = {
      ...providerStatus.openai_suite!,
      status: 'blocked',
      key_configured: false,
      runtime_configured: false,
      provider_verification: {
        status: 'missing',
        live_verified: false,
        live_verified_at: null,
      },
      capabilities: blockedCapabilities,
    };
    providerStatus.readiness = {
      selected_chat_provider: null,
      chat_runtime_configured: false,
      chat_ready: false,
      specialized_ai_runtime_configured: false,
      specialized_ai_ready: false,
      status: 'blocked',
      warnings: ['openai_api_key_missing'],
    };
    mocks.getOperationsAIProviderStatusV2.mockResolvedValue(providerStatus);

    renderComoPlataforma();

    const suite = await screen.findByTestId('openai-suite-readiness');
    expect(suite).toHaveTextContent('No configurada');
    expect(suite).toHaveTextContent('bloqueado');
    expect(screen.getByTestId('openai-capability-chat_responses')).toHaveTextContent('Falta la credencial de OpenAI');
  });

  it('keeps provider status as a recoverable card when the endpoint fails', async () => {
    mocks.getOperationsAIProviderStatusV2.mockRejectedValue(new Error('operations_ai_provider_status_timeout'));

    renderComoPlataforma();

    const panel = await screen.findByTestId('operations-ai-provider-status');
    expect(panel.textContent).toContain('Estado IA no disponible');
    expect(panel.textContent).toContain('fallback seguro');
    expect(screen.getByTestId('operations-ai-queue')).toBeTruthy();
  });

  it('keeps a professional map empty state visible when coordinates are not renderable', async () => {
    mocks.getOperationsHeatmapV2.mockResolvedValue(
      heatmapFixture({
        render_contract: {
          state: 'empty',
          layers: ['tickets'],
        },
        points: [],
        summary: { points: 0 },
        quality: {
          state: 'empty',
          label: 'Sin coordenadas suficientes',
          coverage_percent: 0,
          visible_points: 0,
          pending_geocode: 4,
          ticket_records_without_coordinates: 4,
        },
        geocoding: {
          status: 'pending',
          candidate_count: 4,
          candidates: [],
        },
      }),
    );

    renderMapa();

    expect(await screen.findByText('Todavía no hay casos con ubicación en este período')).toBeTruthy();
    expect(screen.getByText('4 direcciones esperan que alguien confirme dónde quedan.')).toBeTruthy();
    expect(screen.getByText('4 pendientes')).toBeTruthy();
    expect(screen.queryByTestId('premium-territory-heatmap')).toBeNull();
  });

  it('blocks decorative rendering when render_contract marks heatmap as not renderable', async () => {
    mocks.getOperationsHeatmapV2.mockResolvedValue(
      heatmapFixture({
        render_contract: {
          state: 'ready',
          layers: ['tickets'],
          can_render_heatmap: false,
        },
        quality: {
          state: 'ready',
          label: 'Mapa operativo confiable',
          coverage_percent: 95,
          visible_points: 2,
          can_render_heatmap: true,
        },
      }),
    );

    renderMapa();

    expect(await screen.findByText('Todavía no hay casos con ubicación en este período')).toBeTruthy();
    expect(screen.getByText(/dónde quedan\.|los vas a ver acá\./)).toBeTruthy();
    expect(screen.queryByTestId('premium-territory-heatmap')).toBeNull();
  });

  it('keeps an actionable territorial error state when the heatmap API fails', async () => {
    mocks.getOperationsHeatmapV2.mockRejectedValue(new Error('El servidor no pudo responder correctamente.'));

    renderMapa();

    expect(await screen.findByText('Mapa de casos')).toBeTruthy();
    expect(screen.getByText('mapa en recuperación')).toBeTruthy();
    expect(screen.getByText('Mapa temporalmente no disponible')).toBeTruthy();
    expect(screen.getByText('El servidor no pudo responder correctamente.')).toBeTruthy();
    expect(screen.getByText('Esperando heatmap operativo')).toBeTruthy();
    expect(screen.getByText('No se inventan puntos ni zonas hasta que backend publique coordenadas confiables.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Reintentar mapa/i })).toBeTruthy();
    const recoveryMap = screen.getByTestId('premium-territory-heatmap');
    expect(recoveryMap.getAttribute('data-contract')).toBe('operations.heatmap.recovery.v1');
    expect(recoveryMap.textContent).toContain('premium map 0 puntos');
  });
  it('does not request operations from an unconfirmed context or a stored organization', () => {
    tenantContext.slug = null;
    panelAuthority.privateSlug = null;
    renderPanel();
    expect(screen.getByText('Seleccioná una organización')).toBeVisible();
    Object.values(mocks).forEach((mock) => expect(mock).not.toHaveBeenCalled());
  });
  it('rejects an explicitly foreign response without exposing its records', async () => {
    mocks.getOperationsDashboardV2.mockResolvedValue({ ...dashboardFixture(), tenant: { slug: 'foreign-org' }, alerts: [{ id: 'secret', title: 'FOREIGN PRIVATE ALERT' }] });
    renderPanel();
    expect(await screen.findByTestId('operations-dashboard-degraded')).toBeVisible();
    expect(screen.queryByText('FOREIGN PRIVATE ALERT')).not.toBeInTheDocument();
    expect(screen.getByTestId('operations-workspace-status')).toHaveTextContent('con error');
  });
  it('withdraws a previously successful private map after a denied refresh', async () => {
    renderMapa(); await screen.findByText('Mapa de casos');
    expect(screen.getByTestId('premium-territory-heatmap')).toHaveTextContent('premium map 2 puntos');
    mocks.getOperationsHeatmapV2.mockRejectedValue({ status: 403 });
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar', exact: true }));
    await screen.findByText('Mapa temporalmente no disponible');
    expect(screen.getByTestId('premium-territory-heatmap')).toHaveTextContent('premium map 0 puntos');
    expect(screen.getByTestId('operations-workspace-status')).toHaveTextContent('Se retiró la información anterior.');
  });
  it('batches a burst of tenant events into one refresh without rebuilding the AI brief', async () => {
    renderMapa(); await screen.findByText('Mapa de casos');
    const initial = mocks.getOperationsHeatmapV2.mock.calls.length;
    const briefs = mocks.getOperationsAIBriefV2.mock.calls.length;
    for (let i = 0; i < 40; i++) socketMocks.emit('ticket.updated', { tenant_slug: 'junin' });
    await waitFor(() => expect(mocks.getOperationsHeatmapV2).toHaveBeenCalledTimes(initial + 1));
    expect(mocks.getOperationsAIBriefV2).toHaveBeenCalledTimes(briefs);
  });
  it('uses navigation targets without changing tenant, filters or issuing reads', async () => {
    renderPanel(); await screen.findByTestId('operations-command-cockpit');
    await waitFor(() => expect(mocks.getOperationsHeatmapV2).toHaveBeenCalled());
    const initial = mocks.getOperationsHeatmapV2.mock.calls.length;
    abrirParte('Mapa de calor');
    expect(screen.getByTestId('operations-heatmap')).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Mapa de calor' })).toHaveAttribute('aria-selected', 'true');
    expect(mocks.getOperationsHeatmapV2).toHaveBeenCalledTimes(initial);
  });
  it('resets geographic filters and selected scope when the organization changes', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    window.history.replaceState(null, '', '#operations-heatmap');
    const view = render(<MemoryRouter><QueryClientProvider client={client}><OperationsDashboardPanel /></QueryClientProvider></MemoryRouter>);
    await screen.findByText('Mapa de casos');
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'alumbrado' } });
    await waitFor(() => expect(mocks.getOperationsHeatmapV2).toHaveBeenLastCalledWith(expect.objectContaining({ categoria: 'alumbrado' })));
    tenantContext.slug = 'tierra-del-fuego';
    panelAuthority.privateSlug = 'tierra-del-fuego';
    view.rerender(<MemoryRouter><QueryClientProvider client={client}><OperationsDashboardPanel /></QueryClientProvider></MemoryRouter>);
    await waitFor(() => expect(mocks.getOperationsHeatmapV2).toHaveBeenLastCalledWith(expect.objectContaining({ tenantSlug: 'tierra-del-fuego' })));
    const latest = mocks.getOperationsHeatmapV2.mock.calls.at(-1)![0];
    expect(latest.categoria).toBeUndefined();
    expect(await screen.findByTestId('operations-workspace-status')).toHaveTextContent('tierra-del-fuego');
  });
  it('does not mix global hotspots with a filtered territorial response', async () => {
    const data = dashboardFixture(); data.maps = { heatmap: { hotspots: [{ label: 'GLOBAL OUTSIDE FILTER', value: 9 }] } };
    mocks.getOperationsDashboardV2.mockResolvedValue(data);
    renderMapa(); await screen.findByText('Mapa de casos');
    expect(screen.getAllByText('GLOBAL OUTSIDE FILTER').length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'alumbrado' } });
    await waitFor(() => expect(screen.queryByText('GLOBAL OUTSIDE FILTER')).not.toBeInTheDocument());
  });
  it('reads all private operations only from the verified actor after a public visit', async () => {
    tenantContext.slug = 'tierra-del-fuego';
    renderMapa(); await screen.findByText('Mapa de casos');
    for (const [name, read] of Object.entries(mocks)) {
      if (name === 'ensureReady') continue;
      expect(read.mock.calls.length).toBeGreaterThan(0);
      expect(read.mock.calls.every(([options]) => options.tenantSlug === 'junin')).toBe(true);
    }
  });
  it('does not dispatch private operations without a verified session', () => {
    panelAuthority.session = false;
    renderPanel();
    expect(screen.getByText('Seleccioná una organización')).toBeVisible();
    Object.values(mocks).forEach(mock => expect(mock).not.toHaveBeenCalled());
  });

});
