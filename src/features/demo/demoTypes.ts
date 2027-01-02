import type { Rubro } from '@/types/rubro';
import type {
  ChatAnimationTokens,
  ChatConversionCtasConfig,
  ChatExperienceBlock,
  ChatExperienceBlueprint,
  ChatLeadCaptureConfig,
  ChatMediaCapabilities,
} from '@/types/chat';
import type { DemoTrialPolicy, DemoTrialUsage } from './trialUsage';
import type { HandoffLabels, QuickReplyItem } from '@/features/chat/chatTypes';
import type { RealtimeVoiceCapabilities } from '@/types/realtimeVoice';

export type DemoSector = 'gobierno' | 'empresas' | 'educacion' | (string & {});

export interface DemoSectorGroup {
  key: DemoSector;
  label?: string | null;
  description?: string | null;
  cta_label?: string | null;
  tenant_slug?: string | null;
  demo_tenant_slug?: string | null;
  default_tenant_slug?: string | null;
  default_rubro?: string | null;
  default_rubro_slug?: string | null;
  [key: string]: unknown;
}

export interface DemoCatalogPillar {
  key?: DemoSector | string | null;
  sector?: DemoSector | string | null;
  slug?: string | null;
  label?: string | null;
  description?: string | null;
  cta_label?: string | null;
  default_rubro?: string | null;
  default_rubro_slug?: string | null;
  tenant_slug?: string | null;
  demo_tenant_slug?: string | null;
  default_tenant_slug?: string | null;
  [key: string]: unknown;
}

export interface DemoCatalogResponse {
  request_id?: string | null;
  contract_version?: string;
  pillar_contract_version?: string;
  sectors?: DemoSector[];
  pillars?: DemoCatalogPillar[];
  sector_groups?: DemoSectorGroup[];
  rubros?: Rubro[];
  catalog_error?: string | null;
}

export interface DemoAdminPreviewModule {
  id?: string | null;
  label?: string | null;
  title?: string | null;
  route?: string | null;
  endpoint?: string | null;
  widgets?: unknown[];
  [key: string]: unknown;
}

export interface DemoAdminPreviewCard {
  id?: string | null;
  key?: string | null;
  label?: string | null;
  title?: string | null;
  value?: string | number | null;
  description?: string | null;
  detail?: string | null;
  status?: string | null;
  icon?: string | null;
  period?: string | null;
  data_mode?: string | null;
  denominator?: { label?: string | null; value?: string | number | null } | null;
  denominator_label?: string | null;
  denominator_value?: string | number | null;
  [key: string]: unknown;
}

export interface DemoAdminPreviewMetric {
  id?: string | null;
  key?: string | null;
  label?: string | null;
  title?: string | null;
  value?: string | number | null;
  unit?: string | null;
  detail?: string | null;
  description?: string | null;
  period?: string | null;
  data_mode?: string | null;
  icon?: string | null;
  numerator?: { label?: string | null; value?: string | number | null } | null;
  denominator?: { label?: string | null; value?: string | number | null } | null;
  denominator_label?: string | null;
  denominator_value?: string | number | null;
  [key: string]: unknown;
}

export interface DemoAdminPreviewTimelineItem {
  id?: string | null;
  label?: string | null;
  title?: string | null;
  description?: string | null;
  detail?: string | null;
  time?: string | null;
  status?: string | null;
  channel?: string | null;
  data_mode?: string | null;
  [key: string]: unknown;
}

export interface DemoAdminPreviewMapPoint {
  id?: string | number | null;
  label?: string | null;
  title?: string | null;
  description?: string | null;
  address?: string | null;
  direccion?: string | null;
  category?: string | null;
  categoria?: string | null;
  zone?: string | null;
  status?: string | null;
  weight?: string | number | null;
  data_mode?: string | null;
  lat?: string | number | null;
  lng?: string | number | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
  latitud?: string | number | null;
  longitud?: string | number | null;
  [key: string]: unknown;
}

export interface DemoAdminPreviewMap {
  enabled?: boolean | null;
  sample?: boolean | null;
  displayed_points?: string | number | null;
  represented_cases?: string | number | null;
  total_cases?: string | number | null;
  coverage_note?: string | null;
  title?: string | null;
  label?: string | null;
  description?: string | null;
  center?: {
    lat?: string | number | null;
    lng?: string | number | null;
    latitude?: string | number | null;
    longitude?: string | number | null;
    [key: string]: unknown;
  } | null;
  zoom?: string | number | null;
  points?: DemoAdminPreviewMapPoint[] | null;
  legend?: Array<{
    status?: string | null;
    label?: string | null;
    [key: string]: unknown;
  }> | null;
  data_mode?: string | null;
  render_contract?: {
    can_render_map?: boolean | null;
    can_render_heatmap?: boolean | null;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
}

export interface DemoAdminPreviewDataProvenance {
  contract_version?: string | null;
  mode?: 'synthetic_demo_scenario' | 'session_generated_events' | 'mixed_partitioned' | (string & {}) | null;
  synthetic?: boolean | null;
  contains_synthetic?: boolean | null;
  municipal_truth?: boolean | null;
  suitable_for_product_demonstration?: boolean | null;
  suitable_for_government_decisions?: boolean | null;
  label?: string | null;
  tenant_scope?: string | null;
  scope?: string | null;
  scenario_scope?: string | null;
  source_partitions?: Record<string, unknown> | unknown[] | null;
  [key: string]: unknown;
}

export interface DemoAdminPreviewCase {
  id?: string | number | null;
  case_code?: string | null;
  title?: string | null;
  description?: string | null;
  category?: string | null;
  status?: string | null;
  priority?: string | null;
  channel?: string | null;
  zone?: string | null;
  sla_status?: string | null;
  opened_at_label?: string | null;
  data_mode?: string | null;
  [key: string]: unknown;
}

export interface DemoAdminPreviewChannelItem {
  id?: string | null;
  label?: string | null;
  value?: string | number | null;
  share_pct?: string | number | null;
  [key: string]: unknown;
}

export interface DemoAdminPreviewChannelSummary {
  contract_version?: string | null;
  data_mode?: string | null;
  total_interactions?: string | number | null;
  observed_items?: string | number | null;
  total_cases?: string | number | null;
  observed_cases?: string | number | null;
  note?: string | null;
  label?: string | null;
  channels?: DemoAdminPreviewChannelItem[] | null;
  whatsapp?: {
    conversations?: string | number | null;
    first_response_minutes?: string | number | null;
    resolved_without_handoff_pct?: string | number | null;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
}

export interface DemoAdminPreviewCaseSample {
  contract_version?: string | null;
  sample?: boolean | null;
  total_cases?: string | number | null;
  displayed_cases?: string | number | null;
  represented_cases_on_map?: string | number | null;
  label?: string | null;
  [key: string]: unknown;
}

export interface DemoAdminPreviewSurveyOption {
  label?: string | null;
  texto?: string | null;
  count?: string | number | null;
  votos?: string | number | null;
  porcentaje?: string | number | null;
  [key: string]: unknown;
}

export interface DemoAdminPreviewSurveySegmentItem {
  label?: string | null;
  count?: string | number | null;
  [key: string]: unknown;
}

export interface DemoAdminPreviewSurveyItem {
  id?: string | number | null;
  slug?: string | null;
  title?: string | null;
  titulo?: string | null;
  description?: string | null;
  descripcion?: string | null;
  question?: string | null;
  status?: string | null;
  estado?: string | null;
  demo_mode?: boolean | null;
  seeded_responses?: string | number | null;
  interactive_demo_responses?: string | number | null;
  total_respuestas?: string | number | null;
  verified_citizen_responses?: string | number | null;
  results?: {
    total_respuestas?: string | number | null;
    seeded_responses?: string | number | null;
    interactive_demo_responses?: string | number | null;
    verified_citizen_responses?: string | number | null;
    options?: DemoAdminPreviewSurveyOption[] | null;
    segment_scope?: string | null;
    segments?: Record<string, DemoAdminPreviewSurveySegmentItem[] | null> | null;
    [key: string]: unknown;
  } | null;
  data_provenance?: {
    mode?: string | null;
    contains_synthetic?: boolean | null;
    real_responses_included?: string | number | null;
    synthetic_responses_included?: string | number | null;
    [key: string]: unknown;
  } | null;
  links?: {
    public_page_path?: string | null;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
}

export interface DemoAdminPreviewSurveyVoting {
  contract_version?: string | null;
  enabled?: boolean | null;
  demo_mode?: boolean | null;
  label?: string | null;
  description?: string | null;
  total_available?: string | number | null;
  items?: DemoAdminPreviewSurveyItem[] | null;
  all_items?: DemoAdminPreviewSurveyItem[] | null;
  seed_policy?: {
    responses_per_item?: string | number | null;
    real_people?: boolean | null;
    deterministic?: boolean | null;
    [key: string]: unknown;
  } | null;
  frontend_contract?: {
    render_as?: string | null;
    empty_state_behavior?: string | null;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
}

export interface DemoAdminPreviewResponse {
  contract_version?: string | null;
  presentation_mode?: string | null;
  request_id?: string | null;
  sector?: DemoSector | string | null;
  tenant_slug?: string | null;
  title?: string | null;
  subtitle?: string | null;
  description?: string | null;
  outcome?: string | null;
  status_label?: string | null;
  modules?: DemoAdminPreviewModule[];
  cards?: DemoAdminPreviewCard[];
  metrics?: DemoAdminPreviewMetric[];
  timeline?: DemoAdminPreviewTimelineItem[];
  map?: DemoAdminPreviewMap | null;
  cases?: DemoAdminPreviewCase[];
  case_sample?: DemoAdminPreviewCaseSample | null;
  channel_summary?: DemoAdminPreviewChannelSummary | null;
  survey_voting?: DemoAdminPreviewSurveyVoting | null;
  data_provenance?: DemoAdminPreviewDataProvenance | null;
  operations?: {
    data_policy?: string | null;
    [key: string]: unknown;
  } | null;
  session_activity?: {
    has_session_data?: boolean | null;
    items?: unknown[] | null;
    [key: string]: unknown;
  } | null;
  catalog?: Record<string, unknown> | null;
  labels?: Record<string, string | null | undefined> | null;
  [key: string]: unknown;
}

export interface DemoSessionResponse {
  contract_version?: string;
  ok?: boolean | null;
  ready?: boolean | null;
  status?: string | null;
  next_step?: string | null;
  requires_rubro_selection?: boolean | null;
  response_profile?: string | null;
  request_id?: string;
  session_id?: string;
  chat_session_id?: string | null;
  demo_session_id?: string;
  session?: {
    demo_session_id?: string | null;
    chat_session_id?: string | null;
    session_id?: string | null;
    tenant_slug?: string | null;
    sector?: DemoSector | string | null;
    rubro?: string | null;
    [key: string]: unknown;
  } | null;
  tenant_slug?: string | null;
  tenant?: {
    id?: number | string | null;
    slug?: string | null;
    nombre?: string | null;
    tipo?: string | null;
  } | null;
  chat_bootstrap?: DemoChatBootstrap | null;
  workspace?: DemoWorkspaceConfig | null;
  experience_blueprint?: ChatExperienceBlueprint | null;
  lead_capture?: ChatLeadCaptureConfig | null;
  media_capabilities?: ChatMediaCapabilities | null;
  conversion_ctas?: ChatConversionCtasConfig | null;
  animation_tokens?: ChatAnimationTokens | null;
  empty_states?: Record<string, ChatExperienceBlock>;
  realtime_voice?: RealtimeVoiceCapabilities | null;
  support_channels?: {
    voice_call?: {
      enabled?: boolean | null;
      capabilities?: RealtimeVoiceCapabilities | null;
      [key: string]: unknown;
    } | null;
    [key: string]: unknown;
  } | null;
  widget_onboarding?: {
    status?: string | null;
    open_chat?: boolean | null;
    close_selector?: boolean | null;
    send_init_once?: boolean | null;
    chat_bootstrap_path?: string | null;
    rubro_selector?: Record<string, unknown> | null;
    default_menu?: unknown;
    [key: string]: unknown;
  } | null;
  frontend_contract?: {
    render_as?: string | null;
    next_step?: string | null;
    rubro_selector_path?: string | null;
    [key: string]: unknown;
  } | null;
  chat_seed?: {
    chat_bootstrap?: DemoChatBootstrap | null;
    sample_conversations?: ChatExperienceBlock[];
  } | null;
  welcome_message?: string | null;
  quick_replies?: QuickReplyItem[];
  value_cards?: DemoWorkspaceCard[];
  catalog_resources?: DemoCatalogResource[];
  analytics_summary?: Record<string, unknown> | null;
  handoff_labels?: HandoffLabels | null;
  trial_policy?: DemoTrialPolicy | null;
  trial_usage?: DemoTrialUsage | null;
}

export interface DemoChatBootstrap {
  contract_version?: string | null;
  endpoint?: string | null;
  same_origin_endpoint?: string | null;
  fallback_endpoint?: string | null;
  method?: string | null;
  headers?: Record<string, string>;
  query?: Record<string, unknown>;
  payload?: Record<string, unknown>;
  default_menu?: unknown;
  quick_menu?: unknown;
  session?: {
    chat_session_id?: string | null;
    demo_session_id?: string | null;
    [key: string]: unknown;
  } | null;
  empty_states?: Record<string, ChatExperienceBlock>;
  supports?: Record<string, boolean>;
}

export interface DemoWorkspaceCard {
  key?: string;
  title: string;
  desc?: string | null;
  description?: string | null;
  status?: string | null;
  cta_label?: string | null;
}

export interface DemoRubroToolField {
  label?: string | null;
  value?: string | number | boolean | null;
  [key: string]: unknown;
}

export interface DemoRubroToolLocation {
  label?: string | null;
  address?: string | null;
  direccion?: string | null;
  lat?: string | number | null;
  lng?: string | number | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
  maps_url?: string | null;
  google_maps_url?: string | null;
  [key: string]: unknown;
}

export interface DemoRubroTool {
  id?: string | null;
  key?: string | null;
  kind?: string | null;
  type?: string | null;
  label?: string | null;
  title?: string | null;
  name?: string | null;
  description?: string | null;
  detail?: string | null;
  status?: string | null;
  status_label?: string | null;
  enabled?: boolean | null;
  cta_label?: string | null;
  action_label?: string | null;
  url?: string | null;
  href?: string | null;
  action_url?: string | null;
  endpoint?: string | null;
  method?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  direccion?: string | null;
  lat?: string | number | null;
  lng?: string | number | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
  maps_url?: string | null;
  google_maps_url?: string | null;
  fields?: DemoRubroToolField[] | Record<string, unknown> | null;
  location?: DemoRubroToolLocation | null;
  [key: string]: unknown;
}

export interface DemoCatalogResource {
  id?: string | null;
  key?: string | null;
  label?: string | null;
  title?: string | null;
  url?: string | null;
  href?: string | null;
  action?: string | null;
  intent?: string | null;
  payload?: Record<string, unknown> | null;
}

export interface DemoWorkspaceConfig {
  label?: string | null;
  title?: string | null;
  welcome_message?: string | null;
  rubro?: string | null;
  rubro_clave?: string | null;
  rubro_context?: Record<string, unknown> | null;
  rubro_selector?: {
    contract_version?: string | null;
    render_as?: string | null;
    sector?: DemoSector | string | null;
    categories?: unknown[];
    [key: string]: unknown;
  } | null;
  default_menu?: unknown;
  quick_menu?: unknown;
  quick_replies?: QuickReplyItem[];
  value_cards?: DemoWorkspaceCard[];
  catalog_resources?: DemoCatalogResource[];
  analytics_summary?: Record<string, unknown> | null;
  handoff_labels?: HandoffLabels | null;
  trial_policy?: DemoTrialPolicy | null;
  trial_usage?: DemoTrialUsage | null;
  first_visit?: ChatExperienceBlock | null;
  sample_conversations?: ChatExperienceBlock[];
  trust_signals?: ChatExperienceBlock[];
  experience_blueprint?: ChatExperienceBlueprint | null;
  lead_capture?: ChatLeadCaptureConfig | null;
  media_capabilities?: ChatMediaCapabilities | null;
  conversion_ctas?: ChatConversionCtasConfig | null;
  animation_tokens?: ChatAnimationTokens | null;
  empty_states?: Record<string, ChatExperienceBlock>;
  realtime_voice?: RealtimeVoiceCapabilities | null;
  support_channels?: {
    voice_call?: {
      enabled?: boolean | null;
      capabilities?: RealtimeVoiceCapabilities | null;
      [key: string]: unknown;
    } | null;
    [key: string]: unknown;
  } | null;
  rubro_tools?: DemoRubroTool[] | Record<string, unknown> | null;
  business_tools?: DemoRubroTool[] | null;
  operational_tools?: DemoRubroTool[] | null;
  tools?: DemoRubroTool[] | null;
  toolkit?: {
    tools?: DemoRubroTool[] | null;
    [key: string]: unknown;
  } | null;
  education?: {
    profile?: Record<string, unknown> | null;
    primary_actions?: unknown[] | null;
    quick_menu?: unknown[] | null;
    whatsapp_playbook?: Record<string, unknown> | null;
    admin_menu?: Record<string, unknown> | null;
    [key: string]: unknown;
  } | null;
  chat_bootstrap?: DemoChatBootstrap | null;
  chat_seed?: {
    chat_bootstrap?: DemoChatBootstrap | null;
    sample_conversations?: ChatExperienceBlock[];
  } | null;
}

export interface DemoWhatsappSandboxOption {
  id?: string | null;
  key?: string | null;
  value?: string | null;
  slug?: string | null;
  label?: string | null;
  title?: string | null;
  name?: string | null;
  description?: string | null;
  detail?: string | null;
  subtitle?: string | null;
  sector?: DemoSector | string | null;
  rubro?: string | null;
  rubro_slug?: string | null;
  tenant_slug?: string | null;
  disabled?: boolean | null;
  [key: string]: unknown;
}

export interface DemoWhatsappSandboxScript {
  id?: string | null;
  key?: string | null;
  label?: string | null;
  title?: string | null;
  message?: string | null;
  text?: string | null;
  prompt?: string | null;
  description?: string | null;
  steps?: unknown[] | null;
  [key: string]: unknown;
}

export interface DemoWhatsappSandboxResource {
  id?: string | null;
  key?: string | null;
  label?: string | null;
  title?: string | null;
  url?: string | null;
  href?: string | null;
  type?: string | null;
  kind?: string | null;
  [key: string]: unknown;
}

export interface DemoWhatsappSandboxResponse {
  contract_version?: string | null;
  request_id?: string | null;
  requires_auth?: boolean | null;
  session?: {
    demo_session_id?: string | null;
    chat_session_id?: string | null;
    session_id?: string | null;
    max_messages?: number | string | null;
    [key: string]: unknown;
  } | null;
  whatsapp_sandbox?: {
    contract_version?: string | null;
    rubro_options?: DemoWhatsappSandboxOption[];
    sandbox?: {
      display_number?: string | null;
      join_phrase?: string | null;
      activation_message?: string | null;
      requires_join_phrase?: boolean | null;
      wa_deeplink?: string | null;
      qr_url?: string | null;
      [key: string]: unknown;
    } | null;
    trial_policy?: {
      max_messages?: number | string | null;
      free_inputs?: string[] | null;
      [key: string]: unknown;
    } | null;
    scenario_scripts?: DemoWhatsappSandboxScript[];
    whatsapp_playbook?: Record<string, unknown> | null;
    catalog?: {
      resources?: DemoWhatsappSandboxResource[];
      pdf_excel_upload_demo?: {
        enabled?: boolean | null;
        label?: string | null;
        title?: string | null;
        description?: string | null;
        [key: string]: unknown;
      } | null;
      [key: string]: unknown;
    } | null;
    surveys_votings?: {
      enabled?: boolean | null;
      label?: string | null;
      title?: string | null;
      description?: string | null;
      endpoint?: string | null;
      url?: string | null;
      href?: string | null;
      [key: string]: unknown;
    } | null;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
}
