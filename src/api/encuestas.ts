import { ENABLE_PUBLIC_SURVEY_LEGACY_FALLBACK, PUBLIC_SURVEY_BASE_URL } from '@/config';
import { ApiError, apiFetch } from '@/utils/api';
import { readRelocationAction, readArchivedRelocations } from '@/api/surveyEditorialRelocation';
import {
  PreguntaTipo,
  PublicResponsePayload,
  PublicSurveySubmitOptions,
  SurveyAdmin,
  SurveyAdminAggregatePolicy,
  SurveyAdminAggregationScope,
  SurveyAdminDataQuality,
  SurveyAdminExecutiveOverview,
  SurveyAdminGeolocationCoverage,
  SurveyAdminJurisdictionAggregate,
  SurveyAdminOperationalScope,
  SurveyAdminOverview,
  SurveyAnalyticsFilters,
  SurveyComment,
  SurveyDraftPayload,
  SurveyAnalyticsHeatmap,
  SurveyHeatmapPoint,
  SurveyAdminListParams,
  SurveyListResponse,
  SurveyListPagination,
  SurveyLivePublicResultsPayload,
  SurveyPublic,
  SurveyResponseFilters,
  SurveyResponseList,
  SurveyResponseRecord,
  SnapshotCreatePayload,
  SnapshotSimulationResponse,
  SnapshotVerificationResult,
  SurveySnapshot,
  SurveySnapshotListResponse,
  SurveySummary,
  SurveyTimeseriesPoint,
  SurveyForecast,
  SurveyAlert,
  SurveyBrief,
  SurveySegmentsCompare,
  SurveySegmentsSuggestions,
  SurveyAnomalies,
  SurveyDashboardBundle,
  SurveyGovernanceRelease,
  SurveyGovernanceReleaseCreatePayload,
  SurveyGovernanceReleaseList,
} from '@/types/encuestas';
import { safeLocalStorage } from '@/utils/safeLocalStorage';
import { AmbiguousSurveySubmissionError } from '@/utils/surveySubmissionErrors';
import { assertSurveySubmissionId } from '@/utils/surveySubmissionIdentity';
import { SURVEY_ELIGIBILITY_CREDENTIAL_HEADER } from '@/utils/surveyEligibility';
import { resolveSurveyJurisdictionScope } from '@/utils/surveyJurisdictionScope';

type PrimitiveParam = string | number | boolean | undefined | null;
type QueryParamValue = PrimitiveParam | PrimitiveParam[] | readonly PrimitiveParam[];
type QueryParams = object;

const PUBLIC_SURVEY_API_BASE =
  typeof PUBLIC_SURVEY_BASE_URL === 'string' && PUBLIC_SURVEY_BASE_URL.trim()
    ? PUBLIC_SURVEY_BASE_URL.trim().replace(/\/$/, '')
    : undefined;

const PUBLIC_CHAT_CONTEXT_STORAGE_KEY = 'chatboc_public_chat_context';
const PUBLIC_RESPONSE_CONTRACTS = new Set([
  'surveys.public_response.v2',
  'encuestas.public_response.v1',
  'demo.survey_response_ack.v1',
]);

const buildQueryString = (params?: QueryParams) => {
  if (!params) return '';
  const search = new URLSearchParams();
  Object.entries(params as Record<string, QueryParamValue>).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;

    const appendValue = (input: PrimitiveParam) => {
      if (input === undefined || input === null || input === '') return;
      if (typeof input === 'number' && !Number.isFinite(input)) return;
      if (typeof input === 'boolean') {
        search.set(key, input ? '1' : '0');
        return;
      }
      search.set(key, String(input));
    };

    if (Array.isArray(value)) {
      const normalized = (value as readonly PrimitiveParam[])
        .map((item) => {
          if (item === undefined || item === null || item === '') return null;
          if (typeof item === 'number') {
            return Number.isFinite(item) ? String(item) : null;
          }
          if (typeof item === 'boolean') {
            return item ? '1' : '0';
          }
          return String(item);
        })
        .filter((item): item is string => item !== null);

      if (normalized.length) {
        search.set(key, normalized.join(','));
      }
      return;
    }

    appendValue(value as PrimitiveParam);
  });
  const query = search.toString();
  return query ? `?${query}` : '';
};

const withTenantSlugParam = (path: string, tenantSlug?: string) => {
  const normalizedTenant = tenantSlug?.trim();
  if (!normalizedTenant) return path;
  const query = buildQueryString({ tenant_slug: normalizedTenant });
  if (!query) return path;
  return `${path}${path.includes('?') ? '&' : '?'}${query.slice(1)}`;
};

type ApiFetchOptions = Parameters<typeof apiFetch>[1];


const isDevEnvironment = () => {
  const metaEnv = typeof import.meta !== 'undefined' ? (import.meta as any)?.env : undefined;
  return Boolean(metaEnv?.DEV || metaEnv?.MODE === 'development');
};

const ADMIN_SURVEY_BASE_PATHS = [
  '/api/admin/encuestas',
  '/admin/encuestas',
  '/municipal/encuestas',
  '/admin/surveys',
  '/municipal/surveys/admin',
] as const;

const joinAdminPath = (base: string, suffix?: string) => {
  if (!suffix) return base;
  if (suffix.startsWith('?')) {
    return `${base}${suffix}`;
  }
  const normalizedBase = base.replace(/\/$/, '');
  const normalizedSuffix = suffix.replace(/^\/+/, '');
  return `${normalizedBase}/${normalizedSuffix}`;
};

const shouldRetryAdminRequest = (error: unknown) => {
  if (error instanceof ApiError) {
    // Retry only route-compatibility failures. Authorization and domain
    // conflicts are authoritative and must never be masked by a legacy alias.
    if (error.status === 404 || error.status === 405) {
      return true;
    }

    if (error.status === 401 || error.status === 403) {
      return false;
    }

    if (error.status === 200 && error.message.toLowerCase().includes('respuesta inesperada')) {
      return true;
    }

    return false;
  }

  // Network, CORS and 5xx failures affect the selected backend, not the route
  // spelling. Fan-out across five legacy aliases only multiplies a gateway
  // incident and can turn one analytics page into dozens of failed requests.
  return false;
};

async function callAdminSurveyEndpoint<T>(pathSuffix = '', options?: ApiFetchOptions): Promise<T> {
  let lastError: unknown = null;

  for (const basePath of ADMIN_SURVEY_BASE_PATHS) {
    try {
      const targetPath = joinAdminPath(basePath, pathSuffix);
      const result = await apiFetch<T>(targetPath, options ?? {});

      if (basePath !== ADMIN_SURVEY_BASE_PATHS[0] && isDevEnvironment()) {
        console.warn(
          '[encuestas] Falling back to alternate admin endpoint',
          { preferred: ADMIN_SURVEY_BASE_PATHS[0], used: basePath },
        );
      }

      return result;
    } catch (error) {
      lastError = error;

      if (!shouldRetryAdminRequest(error)) {
        break;
      }
    }
  }

  throw lastError ?? new Error('No fue posible contactar al módulo de encuestas.');
}

const serializeUnknown = (value: unknown) => {
  if (typeof value === 'string') {
    return value;
  }

  try {
    return JSON.stringify(value);
  } catch (error) {
    console.warn('[encuestas] No se pudo serializar la respuesta inesperada', error);
    return '';
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));

const toFiniteNumberOrUndefined = (value: unknown) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
};

const toTrimmedStringOrUndefined = (value: unknown) => {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
};

const firstDefined = (record: Record<string, unknown>, keys: string[]) => {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) return record[key];
  }
  return undefined;
};

const arrayFromUnknown = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  if (isRecord(value)) return Object.values(value);
  return [];
};

const keyedRecordsFromUnknown = (
  value: unknown,
  identityKeys: string[],
): unknown[] => {
  if (Array.isArray(value)) return value;
  if (!isRecord(value)) return [];

  return Object.entries(value).map(([key, item]) => {
    if (!isRecord(item) || firstDefined(item, identityKeys) !== undefined) return item;
    return { ...item, id: key };
  });
};

const unwrapSurveyEnvelope = <T>(payload: unknown): T => {
  if (!isRecord(payload)) {
    return payload as T;
  }

  const nestedSurvey = payload.encuesta;
  if (isRecord(nestedSurvey)) {
    return {
      ...payload,
      ...nestedSurvey,
    } as T;
  }

  return payload as T;
};

const normalizePreguntaTipo = (value: unknown): PreguntaTipo => {
  if (typeof value !== 'string') {
    return 'opcion_unica';
  }

  const normalized = value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z_]/g, '');

  switch (normalized) {
    case 'opcion_unica':
    case 'opcion_simple':
    case 'opcion':
    case 'single':
    case 'single_choice':
    case 'radio':
      return 'opcion_unica';
    case 'multiple':
    case 'seleccion_multiple':
    case 'seleccionmultiple':
    case 'multiple_choice':
    case 'multiplechoice':
    case 'checkbox':
    case 'checkboxes':
      return 'multiple';
    case 'abierta':
    case 'respuesta_abierta':
    case 'texto':
    case 'text':
    case 'open':
    case 'open_text':
    case 'open_texto':
      return 'abierta';
    case 'rating':
    case 'rating_emoji':
    case 'emoji':
    case 'estrellas':
    case 'stars':
      return 'rating_emoji';
    default:
      return 'opcion_unica';
  }
};

const normalizeSurveyPreguntas = <T extends { preguntas?: Array<{ tipo?: unknown }> }>(survey: T): T => {
  if (!survey || !Array.isArray(survey.preguntas)) {
    return survey;
  }

  return {
    ...survey,
    preguntas: survey.preguntas.map((pregunta) => {
      if (!pregunta || typeof pregunta !== 'object') {
        return pregunta;
      }

      return {
        ...pregunta,
        tipo: normalizePreguntaTipo((pregunta as { tipo?: unknown }).tipo),
      };
    }) as T['preguntas'],
  };
};

export type PublicSurveyListResult = SurveyPublic[] & {
  __badPayload?: true;
  __raw?: string;
  __status?: number;
  __fallbackNotice?: string;
};

const asFlaggedEmptyList = (
  payload: { raw?: string; status?: number; fallbackNotice?: string },
): PublicSurveyListResult =>
  Object.assign([], {
    __badPayload: true as const,
    __raw: payload.raw,
    __status: payload.status,
    __fallbackNotice: payload.fallbackNotice,
  });

export const getPublicSurvey = async (slug: string, tenantSlug?: string): Promise<SurveyPublic> => {
  const response = await callPublicSurveyEndpoint<unknown>(buildPublicSurveyPaths(
    withTenantSlugParam(`/api/v2/public/surveys/${slug}`, tenantSlug),
    withTenantSlugParam(`/api/public/encuestas/v1/${slug}`, tenantSlug),
  ), {
    skipAuth: true,
    // A public 404/403 from the configured backend is authoritative; generic
    // base fallback would replay it before reading the resolution contract.
    singleAttempt: true,
    allowStartupRecovery: true,
    omitCredentials: true,
    isWidgetRequest: true,
    omitChatSessionId: true,
    tenantSlug,
    baseUrlOverride: PUBLIC_SURVEY_API_BASE,
    allowSafeBaseFallback: true,
    omitEntityToken: true,
    omitTenant: true,
  });

  if (!response || typeof response !== 'object' || Array.isArray(response)) {
    throw new Error('El servidor devolvió un formato inesperado para la encuesta solicitada.');
  }

  if ((response as Record<string, unknown>).contract_version === 'encuestas.public.v1') {
    return normalizeSurveyPreguntas(unwrapSurveyEnvelope<SurveyPublic>(response));
  }

  if ((response as Record<string, unknown>).contract_version === 'public.survey_resolution.v1') {
    const record = response as Record<string, unknown>;
    const status =
      typeof record.status === 'number'
        ? record.status
        : typeof record.status_code === 'number'
          ? record.status_code
          : 404;
    const message =
      typeof record.message === 'string' && record.message.trim()
        ? record.message.trim()
        : typeof record.title === 'string' && record.title.trim()
          ? record.title.trim()
          : 'No encontramos esta encuesta.';
    throw new ApiError(message, status, record, typeof record.request_id === 'string' ? record.request_id : undefined);
  }

  return normalizeSurveyPreguntas(response as SurveyPublic);
};


const shouldRetryPublicSurveyRequest = (
  error: unknown,
  method: ApiFetchOptions['method'],
) => {
  if (error instanceof ApiError) {
    if (error.body && typeof error.body === 'object' && error.body.retryable === false) return false;
    const reasonCode =
      error.body && typeof error.body === 'object' && typeof error.body.reason_code === 'string'
        ? error.body.reason_code.trim()
        : '';
    // A reason-coded 404 is an authoritative domain/security decision (for
    // example survey_not_found on a tenant mismatch), not evidence that the
    // route is absent. Retrying a compatibility alias could otherwise mask it.
    if (error.status === 404) return !reasonCode;
    if (error.status === 405) return true;
    return (method === undefined || method === 'GET') && error.status >= 500;
  }
  return false;
};

const callPublicSurveyEndpoint = async <T>(paths: string[], options: ApiFetchOptions): Promise<T> => {
  let lastError: unknown = null;

  for (const path of paths) {
    try {
      return await apiFetch<T>(path, options);
    } catch (error) {
      lastError = error;
      if (!shouldRetryPublicSurveyRequest(error, options.method)) {
        break;
      }
    }
  }

  throw lastError ?? new Error('No fue posible consultar el endpoint público de encuestas.');
};

const buildPublicSurveyPaths = (...paths: string[]) => {
  if (paths.length === 0) return [];
  const unique = Array.from(new Set(paths.filter(Boolean)));
  const contractPaths = unique.filter(
    (path) => path.startsWith('/api/v2/public/surveys') || path.startsWith('/api/public/encuestas/v1'),
  );
  if (contractPaths.length) return contractPaths;
  return unique.filter((path) => path.startsWith('/api/v2/public/') || path.startsWith('/api/public/'));
};

const FALLBACK_SURVEY_URL_REGEX = /https?:\/\/[\S]+\/e\/([a-z0-9-]+)/gi;

const extractSlugsFromRawPayload = (raw?: string | null): string[] => {
  if (!raw) return [];
  const slugs = new Set<string>();
  let match: RegExpExecArray | null = null;
  while ((match = FALLBACK_SURVEY_URL_REGEX.exec(raw)) !== null) {
    const [, slug] = match;
    if (slug) {
      slugs.add(slug.trim());
    }
  }
  return Array.from(slugs);
};

const attemptRecoveryFromRawPayload = async (
  raw: string,
  status?: number,
  tenantSlug?: string,
): Promise<PublicSurveyListResult | null> => {
  const slugs = extractSlugsFromRawPayload(raw);
  if (!slugs.length) {
    return null;
  }

  const recovered = await Promise.all(
    slugs.map(async (slug) => {
      try {
        return await getPublicSurvey(slug, tenantSlug);
      } catch (fetchError) {
        console.warn('[encuestas] No se pudo recuperar la encuesta pública a partir del enlace', {
          slug,
          error: fetchError,
        });
        return null;
      }
    }),
  );

  const surveys = recovered.filter((item): item is SurveyPublic => Boolean(item));
  if (!surveys.length) {
    return null;
  }

  return Object.assign(surveys, {
    __badPayload: true as const,
    __raw: raw,
    __status: status,
    __fallbackNotice:
      'Mostramos las encuestas detectadas desde los enlaces publicados porque la lista principal devolvió un formato inesperado.',
  });
};

export const listPublicSurveys = async (tenantSlug?: string): Promise<PublicSurveyListResult> => {
  const normalizedTenantSlug = tenantSlug?.trim().toLowerCase();
  if (!normalizedTenantSlug || normalizedTenantSlug === 'default') {
    throw new Error('Se requiere una organización explícita para consultar encuestas públicas.');
  }

  try {
    const response = await callPublicSurveyEndpoint<unknown>(buildPublicSurveyPaths(
      withTenantSlugParam('/api/public/encuestas/v1', normalizedTenantSlug),
    ), {
      skipAuth: true,
      omitCredentials: true,
      isWidgetRequest: true,
      omitChatSessionId: true,
      tenantSlug: normalizedTenantSlug,
      baseUrlOverride: PUBLIC_SURVEY_API_BASE,
      allowSafeBaseFallback: true,
      omitEntityToken: true,
      omitTenant: true,
    });

    if (Array.isArray(response)) {
      if (response.length > 0) {
        return response as SurveyPublic[];
      }

      return response as SurveyPublic[];
    }

    const record =
      response && typeof response === 'object' && !Array.isArray(response)
        ? (response as Record<string, unknown>)
        : null;
    if (record) {
      const items = Array.isArray(record.items)
        ? record.items
        : Array.isArray(record.encuestas)
          ? record.encuestas
          : Array.isArray(record.data)
            ? record.data
            : null;
      if (items) {
        return items as SurveyPublic[];
      }
    }

    const raw = serializeUnknown(response);
    if (ENABLE_PUBLIC_SURVEY_LEGACY_FALLBACK && raw) {
      const recovered = await attemptRecoveryFromRawPayload(raw, undefined, normalizedTenantSlug);
      if (recovered) {
        return recovered;
      }
    }

    return asFlaggedEmptyList({
      raw,
      fallbackNotice: ENABLE_PUBLIC_SURVEY_LEGACY_FALLBACK
        ? undefined
        : 'No pudimos cargar esta encuesta en este momento.',
    });
  } catch (error) {
    if (error instanceof ApiError) {
      const rawBody =
        typeof error.body?.raw === 'string'
          ? error.body.raw
          : typeof error.body === 'string'
            ? error.body
            : serializeUnknown(error.body);

      if (ENABLE_PUBLIC_SURVEY_LEGACY_FALLBACK && rawBody) {
        const recovered = await attemptRecoveryFromRawPayload(rawBody, error.status, normalizedTenantSlug);
        if (recovered) {
          return recovered;
        }
      }

      if (!ENABLE_PUBLIC_SURVEY_LEGACY_FALLBACK) {
        return asFlaggedEmptyList({
          raw: rawBody,
          status: error.status,
          fallbackNotice: 'No se pudo obtener el listado público de encuestas con contrato v1.',
        });
      }

      return asFlaggedEmptyList({
        raw: rawBody,
        status: error.status,
        fallbackNotice:
          'No se pudo obtener el listado público de encuestas desde el backend.',
      });
    }

    return asFlaggedEmptyList({
      fallbackNotice: 'No se pudo consultar el listado público de encuestas.',
    });
  }
};


const normalizeLiveOption = (
  value: unknown,
  index: number,
): NonNullable<NonNullable<SurveyLivePublicResultsPayload['preguntas']>[number]['opciones']>[number] | null => {
  if (!isRecord(value)) {
    const label = toTrimmedStringOrUndefined(value);
    return label ? { id: index, label, value: label, votos: 0, porcentaje: 0 } : null;
  }

  const label =
    toTrimmedStringOrUndefined(firstDefined(value, ['label', 'texto', 'opcion', 'title', 'name', 'value'])) ??
    `Opcion ${index + 1}`;
  return {
    id: firstDefined(value, ['id', 'option_id', 'key']) as string | number | undefined,
    label,
    texto: toTrimmedStringOrUndefined(firstDefined(value, ['texto', 'label', 'opcion', 'title', 'name'])),
    value: toTrimmedStringOrUndefined(firstDefined(value, ['value', 'key', 'id', 'label', 'texto'])),
    votos: toFiniteNumberOrUndefined(firstDefined(value, ['votos', 'votes', 'count', 'total', 'respuestas'])) ?? 0,
    porcentaje: toFiniteNumberOrUndefined(firstDefined(value, ['porcentaje', 'percentage', 'percent', 'pct'])),
  };
};

const normalizeLiveQuestion = (
  value: unknown,
  index: number,
): NonNullable<SurveyLivePublicResultsPayload['preguntas']>[number] | null => {
  if (!isRecord(value)) return null;
  const rawOptions = firstDefined(value, ['opciones', 'options', 'choices', 'resultados', 'results']);
  const opciones = keyedRecordsFromUnknown(rawOptions, ['id', 'option_id', 'key'])
    .map(normalizeLiveOption)
    .filter((option): option is NonNullable<NonNullable<SurveyLivePublicResultsPayload['preguntas']>[number]['opciones']>[number] =>
      Boolean(option),
    );
  const totalVotes =
    toFiniteNumberOrUndefined(firstDefined(value, ['total_votos', 'total_votes', 'votos', 'votes', 'respuestas', 'total'])) ??
    opciones.reduce((sum, option) => sum + (option.votos ?? 0), 0);
  const opcionesConPorcentaje = opciones.map((option) => {
    const explicitPercentage = toFiniteNumberOrUndefined(option.porcentaje);
    const calculatedPercentage = totalVotes > 0
      ? Math.round((((option.votos ?? 0) / totalVotes) * 100) * 10) / 10
      : 0;

    return {
      ...option,
      porcentaje: Math.max(0, Math.min(100, explicitPercentage ?? calculatedPercentage)),
    };
  });

  return {
    id: firstDefined(value, ['id', 'pregunta_id', 'question_id', 'key']) as string | number | undefined,
    tipo: toTrimmedStringOrUndefined(firstDefined(value, ['tipo', 'type'])),
    texto: toTrimmedStringOrUndefined(firstDefined(value, ['texto', 'titulo', 'title', 'pregunta', 'label'])),
    titulo: toTrimmedStringOrUndefined(firstDefined(value, ['titulo', 'title', 'texto', 'pregunta', 'label'])) ?? `Pregunta ${index + 1}`,
    total_votos: totalVotes,
    opciones: opcionesConPorcentaje,
  };
};

const normalizeHeatmapPoint = (value: unknown) => {
  if (!isRecord(value)) return null;
  const lat = toFiniteNumberOrUndefined(firstDefined(value, ['lat', 'latitude', 'centroid_lat']));
  const lng = toFiniteNumberOrUndefined(firstDefined(value, ['lng', 'lon', 'longitude', 'centroid_lng', 'centroid_lon']));
  const pointValue =
    toFiniteNumberOrUndefined(firstDefined(value, ['value', 'respuestas', 'votes', 'votos', 'count', 'total', 'weight'])) ?? 1;
  return {
    ...value,
    ...(lat !== undefined ? { lat } : {}),
    ...(lng !== undefined ? { lng } : {}),
    value: pointValue,
    respuestas: toFiniteNumberOrUndefined(firstDefined(value, ['respuestas', 'value', 'votes', 'votos', 'count', 'total', 'weight'])) ?? pointValue,
  };
};

const normalizeHeatmapCell = (value: unknown) => {
  if (!isRecord(value)) return null;
  const lat = toFiniteNumberOrUndefined(firstDefined(value, ['lat', 'latitude', 'centroid_lat']));
  const lng = toFiniteNumberOrUndefined(firstDefined(value, ['lng', 'lon', 'longitude', 'centroid_lng', 'centroid_lon']));
  const cellValue =
    toFiniteNumberOrUndefined(firstDefined(value, ['value', 'respuestas', 'votes', 'votos', 'count', 'total', 'weight'])) ?? 1;
  return {
    ...value,
    ...(lat !== undefined ? { lat } : {}),
    ...(lng !== undefined ? { lng } : {}),
    value: cellValue,
    respuestas: toFiniteNumberOrUndefined(firstDefined(value, ['respuestas', 'value', 'votes', 'votos', 'count', 'total', 'weight'])) ?? cellValue,
  };
};

export const normalizePublicSurveyLiveResults = (payload: unknown): SurveyLivePublicResultsPayload => {
  if (!isRecord(payload)) {
    return {
      contract_version: 'surveys.live_results.v2',
      total_respuestas: 0,
      preguntas: [],
      timeline_minute: [],
    };
  }

  const contractVersion = toTrimmedStringOrUndefined(firstDefined(payload, ['contract_version', 'contractVersion']));
  const rawResultVersion = firstDefined(payload, ['result_version', 'resultVersion', 'version']);
  const normalizedResultVersion =
    toFiniteNumberOrUndefined(rawResultVersion) ?? toTrimmedStringOrUndefined(rawResultVersion);
  const snapshotVersion = toTrimmedStringOrUndefined(firstDefined(payload, ['snapshot_version', 'snapshotVersion']));
  const rawQuestions = firstDefined(payload, ['preguntas', 'questions', 'resultados', 'results']);
  const preguntas = keyedRecordsFromUnknown(rawQuestions, ['id', 'pregunta_id', 'question_id', 'key'])
    .map(normalizeLiveQuestion)
    .filter((question): question is NonNullable<SurveyLivePublicResultsPayload['preguntas']>[number] => Boolean(question));

  const rawTimeline = firstDefined(payload, ['timeline_minute', 'timeline', 'series', 'timeseries']);
  const timeline_minute = arrayFromUnknown(rawTimeline).map((item) => {
    if (!isRecord(item)) return item as NonNullable<SurveyLivePublicResultsPayload['timeline_minute']>[number];
    return {
      ...item,
      respuestas: toFiniteNumberOrUndefined(firstDefined(item, ['respuestas', 'value', 'total', 'count'])),
      total: toFiniteNumberOrUndefined(firstDefined(item, ['total', 'respuestas', 'value', 'count'])),
    };
  });

  const heatmapRecord = isRecord(payload.heatmap) ? payload.heatmap : {};
  const rawHeatmapPoints =
    firstDefined(heatmapRecord, ['points', 'puntos', 'geo_points', 'heatmap_points']) ??
    firstDefined(payload, ['heatmap_points', 'geo_points', 'points', 'puntos']);
  const rawHeatmapCells =
    firstDefined(heatmapRecord, ['cells', 'celdas', 'heatmap_cells']) ??
    firstDefined(payload, ['heatmap_cells', 'cells', 'celdas']);
  const heatmap = {
    ...heatmapRecord,
    points: arrayFromUnknown(rawHeatmapPoints).map(normalizeHeatmapPoint).filter((item): item is NonNullable<ReturnType<typeof normalizeHeatmapPoint>> => Boolean(item)),
    cells: arrayFromUnknown(rawHeatmapCells).map(normalizeHeatmapCell).filter((item): item is NonNullable<ReturnType<typeof normalizeHeatmapCell>> => Boolean(item)),
    metadata: isRecord(heatmapRecord.metadata)
      ? heatmapRecord.metadata
      : isRecord(payload.heatmap_metadata)
        ? payload.heatmap_metadata
        : undefined,
  };

  return {
    ...payload,
    ...(contractVersion ? { contract_version: contractVersion } : {}),
    ...(normalizedResultVersion !== undefined ? { result_version: normalizedResultVersion } : {}),
    ...(snapshotVersion ? { snapshot_version: snapshotVersion } : {}),
    total_respuestas:
      toFiniteNumberOrUndefined(firstDefined(payload, ['total_respuestas', 'total_responses', 'total_votos', 'total_votes', 'votes', 'votos', 'responses', 'total'])) ??
      preguntas.reduce((sum, question) => sum + (question.total_votos ?? 0), 0),
    preguntas,
    timeline_minute,
    heatmap,
  };
};

export const getPublicSurveyLiveResults = (
  slug: string,
  tenantSlug?: string,
  params?: {
    include_heatmap?: 0 | 1;
    range_preset?: 'last_60m' | 'today' | 'last_24h';
    range_timezone?: string;
    desde?: string;
    hasta?: string;
    momentum_window_minutes?: number;
    /** @deprecated Use momentum_window_minutes. */
    window_minutes?: number;
    max_points?: number;
    max_cells?: number;
    canal?: string;
    barrio?: string;
    ciudad?: string;
    provincia?: string;
  },
): Promise<SurveyLivePublicResultsPayload> =>
  callPublicSurveyEndpoint<SurveyLivePublicResultsPayload>(buildPublicSurveyPaths(
    `/api/v2/public/surveys/${slug}/live-results${buildQueryString({ ...(params ?? {}), tenant_slug: tenantSlug?.trim() })}`,
    `/api/public/encuestas/v1/${slug}/live-results${buildQueryString({ ...(params ?? {}), tenant_slug: tenantSlug?.trim() })}`,
  ), {
    skipAuth: true,
    singleAttempt: true,
    allowStartupRecovery: true,
    omitCredentials: true,
    isWidgetRequest: true,
    omitChatSessionId: true,
    tenantSlug,
    baseUrlOverride: PUBLIC_SURVEY_API_BASE,
    allowSafeBaseFallback: true,
    omitEntityToken: true,
    omitTenant: true,
  }).then(normalizePublicSurveyLiveResults);

export type PublicSurveyAckKind = 'durable_response' | 'synthetic_demo' | 'durable_demo';

type PublicSurveyResponseAckWire = {
  ok: boolean;
  ack_kind?: PublicSurveyAckKind;
  persisted?: boolean;
  durable?: boolean;
  replayed?: boolean;
  duplicate?: boolean;
  reason_code?: string;
  message?: string;
  id?: number;
  respuesta_id?: number | string;
  response_id?: number | string;
  contact_key?: string;
  conversation_id?: string;
  contract_version?: string;
  request_id?: string;
  live_results_url?: string;
  realtime?: Record<string, unknown>;
  idempotency?: Record<string, unknown>;
  [key: string]: unknown;
};

export type PublicSurveyResponseAck = PublicSurveyResponseAckWire & {
  ack_kind: PublicSurveyAckKind;
};

const DURABLE_PUBLIC_RESPONSE_CONTRACTS = new Set([
  'surveys.public_response.v2',
  'encuestas.public_response.v1',
]);

const nonNegativeInteger = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;

const isExplicitSyntheticDemoAck = (
  response: PublicSurveyResponseAckWire,
  requestedSlug: string,
  contractVersion?: string,
): boolean => {
  const normalizedRequestedSlug = requestedSlug.trim().toLowerCase();
  const responseSlug =
    typeof response.slug === 'string' ? response.slug.trim().toLowerCase() : '';
  const legacyContractVersion =
    typeof response.legacy_contract_version === 'string'
      ? response.legacy_contract_version
      : undefined;
  const hasDemoContract =
    contractVersion === 'demo.survey_response_ack.v1' ||
    (
      contractVersion === 'surveys.public_response.v2' &&
      legacyContractVersion === 'demo.survey_response_ack.v1'
    );
  const persistence = isRecord(response.persistence) ? response.persistence : null;
  const seededBefore = nonNegativeInteger(response.seeded_responses_before);
  const seededAfter = nonNegativeInteger(response.seeded_responses_after);
  const simulatedAfter = nonNegativeInteger(response.simulated_view_responses_after);

  return Boolean(
    hasDemoContract &&
    normalizedRequestedSlug.startsWith('demo-') &&
    responseSlug === normalizedRequestedSlug &&
    response.demo_mode === true &&
    response.ok === true &&
    response.accepted === true &&
    response.ignored === false &&
    response.duplicate === false &&
    response.persisted === false &&
    response.durable === false &&
    persistence?.contract_version === 'demo.survey_persistence.v1' &&
    persistence?.state === 'not_persisted' &&
    persistence?.durable === false &&
    persistence?.database_write === false &&
    persistence?.live_results_mutated === false &&
    persistence?.scope === 'current_view' &&
    seededBefore !== null &&
    seededAfter === seededBefore &&
    simulatedAfter === seededBefore + 1
  );
};

const isExplicitDurableDemoAck = (
  response: PublicSurveyResponseAckWire,
  requestedSlug: string,
  contractVersion?: string,
): boolean => {
  const normalizedRequestedSlug = requestedSlug.trim().toLowerCase();
  const responseSlug =
    typeof response.slug === 'string' ? response.slug.trim().toLowerCase() : '';
  const persistence = isRecord(response.persistence) ? response.persistence : null;
  const seededBefore = nonNegativeInteger(response.seeded_responses_before);
  const seededAfter = nonNegativeInteger(response.seeded_responses_after);
  const interactiveAfter = nonNegativeInteger(response.interactive_demo_responses_after);
  const totalAfter = nonNegativeInteger(response.total_responses_after);

  return Boolean(
    contractVersion === 'surveys.public_response.v2' &&
    normalizedRequestedSlug.startsWith('demo-') &&
    responseSlug === normalizedRequestedSlug &&
    response.participation_contract_version === 'demo.survey_participation.v1' &&
    response.demo_mode === true &&
    response.ok === true &&
    response.success === true &&
    response.accepted === true &&
    response.duplicate === false &&
    response.persisted === true &&
    response.durable === true &&
    response.municipal_truth === false &&
    response.response_origin === 'interactive_demo' &&
    persistence?.contract_version === 'demo.survey_persistence.v1' &&
    persistence?.state === 'durable_preview' &&
    persistence?.durable === true &&
    persistence?.database_write === true &&
    persistence?.scope === 'interactive_demo_only' &&
    persistence?.municipal_truth === false &&
    seededBefore !== null &&
    seededAfter === seededBefore &&
    interactiveAfter !== null &&
    totalAfter === seededBefore + interactiveAfter
  );
};

const positiveInteger = (value: unknown): number | null => {
  const numeric =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number(value)
        : Number.NaN;
  return Number.isInteger(numeric) && numeric > 0 ? numeric : null;
};

const FORBIDDEN_ELIGIBILITY_PAYLOAD_KEYS = new Set([
  'credential',
  'eligibilitycredential',
  'eligibilitytoken',
  'surveyeligibilitycredential',
  'grantcredential',
  'granttoken',
]);

const containsEligibilityCredentialField = (
  value: unknown,
  seen: WeakSet<object> = new WeakSet<object>(),
): boolean => {
  if (!value || typeof value !== 'object') return false;
  if (seen.has(value)) return false;
  seen.add(value);
  if (Array.isArray(value)) {
    return value.some((item) => containsEligibilityCredentialField(item, seen));
  }
  return Object.entries(value as Record<string, unknown>).some(([key, nested]) => {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    return (
      FORBIDDEN_ELIGIBILITY_PAYLOAD_KEYS.has(normalizedKey) ||
      containsEligibilityCredentialField(nested, seen)
    );
  });
};

const assertDurablePublicResponseAck = (
  response: PublicSurveyResponseAckWire,
  requestedSlug: string,
  payload: PublicResponsePayload,
  contractVersion?: string,
  eligibilityExpectation?: PublicSurveySubmitOptions['eligibilityExpectation'],
) => {
  // A synthetic demo is accepted only when the server explicitly proves that
  // it did not mutate durable or citizen data. Any ambiguous V2 wrapper still
  // fails closed through the normal receipt validation below.
  if (
    !eligibilityExpectation &&
    isExplicitSyntheticDemoAck(response, requestedSlug, contractVersion)
  ) return;

  if (
    response.demo_mode === true &&
    !isExplicitDurableDemoAck(response, requestedSlug, contractVersion)
  ) {
    throw new AmbiguousSurveySubmissionError(
      'El servidor no confirmó una clasificación durable y aislada para la interacción demo.',
    );
  }

  if (!contractVersion || !DURABLE_PUBLIC_RESPONSE_CONTRACTS.has(contractVersion)) {
    throw new AmbiguousSurveySubmissionError(
      'El servidor respondio sin un contrato durable de persistencia. Reintenta con la misma respuesta.',
    );
  }

  const receipt = isRecord(response.idempotency) ? response.idempotency : null;
  const responseId = positiveInteger(response.response_id);
  const respuestaId = positiveInteger(response.respuesta_id);
  const receiptResponseId = positiveInteger(receipt?.response_id);
  const receiptId = positiveInteger(receipt?.receipt_id);
  const responseRevision = positiveInteger(response.instrument_revision);
  const receiptRevision = positiveInteger(receipt?.instrument_revision);
  const expectedRevision = payload.instrument_revision ?? null;
  const disposition = receipt?.disposition;
  const replayed = response.replayed;
  const receiptReplayed = receipt?.replayed;
  const expectedGovernance = payload.governance;
  const eligibilityMatches = (raw: unknown, responseIdToMatch: number) => {
    if (!eligibilityExpectation) return true;
    if (!isRecord(raw)) return false;
    const redemption = isRecord(raw.redemption) ? raw.redemption : null;
    const denominatorStatus = isRecord(raw.denominator_status) ? raw.denominator_status : null;
    const redeemedAt = typeof redemption?.redeemed_at === 'string' ? redemption.redeemed_at : '';
    return (
      raw.contract_version === eligibilityExpectation.contractVersion &&
      raw.credential_required === true &&
      raw.gate_status === 'verified' &&
      raw.decision === 'verified_by_opaque_grant' &&
      raw.privacy_assurance === 'pseudonymous_internal_linkability' &&
      raw.assurance_level === 'human_reviewed_opaque_grant' &&
      raw.authority_binding === 'operator_attested_v1' &&
      raw.subject_identifier_exposed === false &&
      raw.plaintext_credential_persisted === false &&
      raw.persist_client_side === false &&
      raw.ballot_secrecy_certified === false &&
      raw.regulated_election_certified === false &&
      raw.result_certified === false &&
      raw.eligible_population === null &&
      raw.participation_rate === null &&
      raw.abstentions === null &&
      denominatorStatus?.available === false &&
      denominatorStatus.reason_code === 'survey_eligible_population_not_sealed' &&
      redemption !== null &&
      redemption.contract_version === 'surveys.eligibility_redemption.v1' &&
      redemption.state === 'committed' &&
      redemption.persisted === true &&
      positiveInteger(redemption.response_id) === responseIdToMatch &&
      positiveInteger(redemption.release_id) === eligibilityExpectation.releaseId &&
      redemption.policy_version === eligibilityExpectation.policyVersion &&
      redeemedAt.length > 0 &&
      Number.isFinite(Date.parse(redeemedAt)) &&
      !('credential' in raw) &&
      !('grant_ref' in raw) &&
      !('subject' in raw) &&
      !('credential' in redemption) &&
      !('grant_ref' in redemption) &&
      !('subject' in redemption)
    );
  };
  const governanceMatches = (raw: unknown, responseIdToMatch: number) => {
    if (!expectedGovernance) return !eligibilityExpectation;
    if (!isRecord(raw)) return false;
    return (
      raw.contract_version === 'surveys.public_governance.v1' &&
      raw.mode === 'governed_release' &&
      positiveInteger(raw.release_id) === expectedGovernance.release_id &&
      raw.snapshot_sha256 === expectedGovernance.snapshot_sha256 &&
      raw.eligibility_policy_version === expectedGovernance.eligibility_policy_version &&
      raw.consent_policy_version === expectedGovernance.consent_policy_version &&
      raw.eligibility_decision ===
        (eligibilityExpectation ? 'verified_by_opaque_grant' : 'not_evaluated') &&
      raw.human_review_required === true &&
      raw.regulated_election_certified === false &&
      raw.result_certified === false &&
      eligibilityMatches(raw.eligibility, responseIdToMatch)
    );
  };

  const durable =
    response.ok === true &&
    response.persisted === true &&
    typeof replayed === 'boolean' &&
    receipt !== null &&
    receipt.contract_version === 'surveys.response_receipt.v1' &&
    receipt.canonical_version === 'survey-response.v1' &&
    receipt.state === 'committed' &&
    (disposition === 'accepted' || disposition === 'replayed') &&
    receipt.persisted === true &&
    typeof receiptReplayed === 'boolean' &&
    receiptReplayed === replayed &&
    disposition === (replayed ? 'replayed' : 'accepted') &&
    receipt.submission_id === payload.submission_id &&
    responseId !== null &&
    respuestaId === responseId &&
    receiptResponseId === responseId &&
    receiptId !== null &&
    responseRevision !== null &&
    receiptRevision === responseRevision &&
    (expectedRevision === null || responseRevision === expectedRevision) &&
    governanceMatches(response.governance, responseId) &&
    governanceMatches(receipt.governance, responseId);

  if (!durable) {
    throw new AmbiguousSurveySubmissionError(
      'El servidor no confirmo un recibo durable completo. Reintenta con la misma respuesta.',
    );
  }
};

export const postPublicResponse = (
  slug: string,
  payload: PublicResponsePayload,
  tenantSlug?: string,
  options?: PublicSurveySubmitOptions,
): Promise<PublicSurveyResponseAck> => {
  const submissionId = assertSurveySubmissionId(payload.submission_id);
  if (containsEligibilityCredentialField(payload)) {
    throw new Error(
      'La credencial de elegibilidad sólo puede enviarse mediante el encabezado seguro dedicado.',
    );
  }
  const eligibilityCredential = options?.eligibilityCredential?.trim() || '';
  const eligibilityExpectation = options?.eligibilityExpectation;
  if (Boolean(eligibilityCredential) !== Boolean(eligibilityExpectation)) {
    throw new Error(
      eligibilityExpectation
        ? 'La credencial de elegibilidad es obligatoria para esta participación.'
        : 'La credencial no está vinculada a un contrato de elegibilidad verificable.',
    );
  }
  if (
    eligibilityExpectation &&
    (
      eligibilityExpectation.contractVersion !== 'surveys.public_eligibility.v1' ||
      (eligibilityExpectation.mode !== 'institution_attested' &&
        eligibilityExpectation.mode !== 'manual_review') ||
      !payload.governance ||
      payload.governance.release_id !== eligibilityExpectation.releaseId ||
      payload.governance.eligibility_policy_version !== eligibilityExpectation.policyVersion
    )
  ) {
    throw new Error(
      'La credencial no coincide con el release y la política de elegibilidad de esta respuesta.',
    );
  }
  const requestPayload: PublicResponsePayload = {
    ...payload,
    submission_id: submissionId,
  };

  return callPublicSurveyEndpoint<PublicSurveyResponseAckWire>(buildPublicSurveyPaths(
    withTenantSlugParam(`/api/v2/public/surveys/${slug}/respond`, tenantSlug),
    withTenantSlugParam(`/api/public/encuestas/v1/${slug}/responder`, tenantSlug),
  ), {
    method: 'POST',
    headers: {
      'Idempotency-Key': submissionId,
      ...(eligibilityCredential
        ? { [SURVEY_ELIGIBILITY_CREDENTIAL_HEADER]: eligibilityCredential }
        : {}),
    },
    body: requestPayload,
    omitCredentials: true,
    isWidgetRequest: true,
    omitChatSessionId: true,
    tenantSlug,
    baseUrlOverride: PUBLIC_SURVEY_API_BASE,
    omitEntityToken: true,
    omitTenant: true,
  }).then((response) => {
    const contractVersion =
      typeof (response as Record<string, unknown>)?.contract_version === 'string'
        ? String((response as Record<string, unknown>).contract_version)
        : undefined;
    if (
      response.ok === true &&
      response.duplicate === true &&
      response.reason_code === 'survey_response_duplicate'
    ) {
      throw new ApiError(
        typeof response.message === 'string' && response.message.trim()
          ? response.message
          : 'La respuesta ya fue registrada.',
        409,
        response,
        typeof response.request_id === 'string' ? response.request_id : undefined,
      );
    }
    assertDurablePublicResponseAck(
      response,
      slug,
      requestPayload,
      contractVersion,
      eligibilityExpectation,
    );
    if (!ENABLE_PUBLIC_SURVEY_LEGACY_FALLBACK && (!contractVersion || !PUBLIC_RESPONSE_CONTRACTS.has(contractVersion))) {
      throw new Error('No pudimos confirmar la respuesta de la encuesta en este momento.');
    }

    const contactKey = typeof response?.contact_key === 'string' ? response.contact_key.trim() : '';
    const conversationId =
      typeof response?.conversation_id === 'string' ? response.conversation_id.trim() : '';
    const rawNormalizedId = response?.id ?? response?.response_id ?? response?.respuesta_id;
    const numericId =
      typeof rawNormalizedId === 'number'
        ? rawNormalizedId
        : typeof rawNormalizedId === 'string' && rawNormalizedId.trim() && Number.isFinite(Number(rawNormalizedId))
          ? Number(rawNormalizedId)
          : undefined;
    const ackKind: PublicSurveyAckKind = isExplicitSyntheticDemoAck(response, slug, contractVersion)
      ? 'synthetic_demo'
      : isExplicitDurableDemoAck(response, slug, contractVersion)
        ? 'durable_demo'
        : 'durable_response';
    const normalizedResponse: PublicSurveyResponseAck = {
      ...response,
      ack_kind: ackKind,
      ...(numericId !== undefined ? { id: numericId } : {}),
      ...(contractVersion ? { contract_version: contractVersion } : {}),
    };

    if (!contactKey && !conversationId) {
      return normalizedResponse;
    }

    try {
      const currentRaw = safeLocalStorage.getItem(PUBLIC_CHAT_CONTEXT_STORAGE_KEY);
      const currentContext = currentRaw ? JSON.parse(currentRaw) : null;
      const normalizedContext =
        currentContext && typeof currentContext === 'object'
          ? (currentContext as Record<string, unknown>)
          : {};

      safeLocalStorage.setItem(
        PUBLIC_CHAT_CONTEXT_STORAGE_KEY,
        JSON.stringify({
          ...normalizedContext,
          ...(contactKey ? { contact_key: contactKey } : {}),
          ...(conversationId ? { conversation_id: conversationId } : {}),
          ...(tenantSlug ? { tenantSlug } : {}),
          updatedAt: new Date().toISOString(),
        }),
      );
    } catch {
      // no-op: identity persistence is best-effort
    }

    return normalizedResponse;
  });
};

export const getSurveyComments = (
  slug: string,
  tenantSlug?: string,
  limit = 50,
  offset = 0,
): Promise<SurveyComment[]> =>
  callPublicSurveyEndpoint<SurveyComment[]>(buildPublicSurveyPaths(
    `/api/public/encuestas/v1/${slug}/comentarios${buildQueryString({ limit, offset, tenant_slug: tenantSlug?.trim() })}`,
  ), {
    skipAuth: true,
    singleAttempt: true,
    allowStartupRecovery: true,
    omitCredentials: true,
    isWidgetRequest: true,
    omitChatSessionId: true,
    tenantSlug,
    baseUrlOverride: PUBLIC_SURVEY_API_BASE,
    allowSafeBaseFallback: true,
    omitEntityToken: true,
    omitTenant: true,
  });

export const postSurveyComment = (
  slug: string,
  payload: {
    texto: string;
    nombre?: string;
    nombre_autor?: string;
    anon_id?: string;
    modo?: 'anonimo' | 'facebook' | 'google' | 'instagram' | 'social';
    auth_provider?: string;
    auth_user_id?: string;
    auth_email?: string;
    auth_first_name?: string;
    auth_last_name?: string;
    mode?: 'anon' | 'social';
    social_token?: string;
  },
  tenantSlug?: string,
): Promise<SurveyComment> =>
  callPublicSurveyEndpoint<unknown>(buildPublicSurveyPaths(
    withTenantSlugParam(`/api/public/encuestas/v1/${slug}/comentarios`, tenantSlug),
  ), {
    method: 'POST',
    body: (() => {
      const rawMode = payload.mode ?? payload.modo ?? 'anon';
      const mode = rawMode === 'anon' || rawMode === 'anonimo' ? 'anon' : 'social';
      return mode === 'anon'
        ? { texto: payload.texto, mode }
        : { ...payload, mode, modo: undefined };
    })(),
    skipAuth: true,
    omitCredentials: true,
    isWidgetRequest: true,
    omitChatSessionId: true,
    tenantSlug,
    baseUrlOverride: PUBLIC_SURVEY_API_BASE,
    omitEntityToken: true,
    omitTenant: true,
  }).then((response) => {
    const comment = isRecord(response) && isRecord(response.comentario)
      ? response.comentario
      : response;
    if (!isRecord(comment) || !Number.isInteger(comment.id) || typeof comment.texto !== 'string' || typeof comment.fecha !== 'string') {
      throw new ApiError('No pudimos confirmar el comentario publicado.', 502, { reason_code: 'invalid_comment_ack' });
    }
    return comment as unknown as SurveyComment;
  });

export type AdminSurveyComment = SurveyComment & {
  estado?: string | null;
  report_count?: number | null;
  updated_at?: string | null;
};

export const adminGetSurveyComments = (
  id: number,
  params?: { limit?: number; offset?: number },
  options?: ApiFetchOptions,
): Promise<AdminSurveyComment[]> =>
  callAdminSurveyEndpoint<AdminSurveyComment[]>(
    `${id}/comentarios${buildQueryString({ limit: params?.limit ?? 50, offset: params?.offset ?? 0 })}`,
    options,
  );

export const adminModerateSurveyComment = (
  commentId: number,
  accion: 'aprobar' | 'ocultar' | 'eliminar',
  options?: ApiFetchOptions,
): Promise<{ id: number; estado?: string | null; report_count?: number | null }> =>
  callAdminSurveyEndpoint<{ id: number; estado?: string | null; report_count?: number | null }>(
    `comentarios/${commentId}`,
    {
      method: 'PATCH',
      body: { accion },
      ...options,
    },
  );

const isSurveyListMeta = (value: unknown): SurveyListResponse['meta'] | undefined => {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const candidate = value as SurveyListResponse['meta'];
  const knownKeys = ['total', 'draftCount', 'activeCount'] as const;
  if (knownKeys.some((key) => Object.prototype.hasOwnProperty.call(candidate, key))) {
    return candidate;
  }

  return undefined;
};

const SURVEY_ARRAY_KEYS = [
  'data',
  'results',
  'items',
  'records',
  'encuestas',
  'surveys',
  'docs',
  'rows',
] as const;

const looksLikeSurveyRecord = (value: unknown) => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    Object.prototype.hasOwnProperty.call(candidate, 'titulo') ||
    Object.prototype.hasOwnProperty.call(candidate, 'slug') ||
    Object.prototype.hasOwnProperty.call(candidate, 'id')
  );
};

const extractSurveyArray = (
  payload: unknown,
  parentMeta?: SurveyListResponse['meta'],
  depth = 0,
  visited: Set<unknown> = new Set(),
): SurveyListResponse | null => {
  if (depth > 6 || payload === null || payload === undefined) {
    return null;
  }

  if (visited.has(payload)) {
    return null;
  }

  if (Array.isArray(payload)) {
    if (!payload.length || looksLikeSurveyRecord(payload[0])) {
      return { data: payload, meta: parentMeta };
    }
    return null;
  }

  if (typeof payload !== 'object') {
    return null;
  }

  visited.add(payload);

  const container = payload as Record<string, unknown>;
  const metaFromCurrent = isSurveyListMeta(container.meta) ?? parentMeta;

  for (const key of SURVEY_ARRAY_KEYS) {
    if (Object.prototype.hasOwnProperty.call(container, key)) {
      const extracted = extractSurveyArray(container[key], metaFromCurrent, depth + 1, visited);
      if (extracted) {
        return {
          data: extracted.data,
          meta: extracted.meta ?? metaFromCurrent,
        };
      }
    }
  }

  for (const value of Object.values(container)) {
    const extracted = extractSurveyArray(value, metaFromCurrent, depth + 1, visited);
    if (extracted) {
      return extracted;
    }
  }

  return null;
};

const ADMIN_LIFECYCLE_PHASES = new Set([
  'draft',
  'scheduled',
  'collecting',
  'live_voting',
  'window_ended',
  'closed',
  'archived',
  'unknown',
]);
const ADMIN_PERSISTED_STATES = new Set(['borrador', 'publicada', 'cerrada', 'archivada', 'unknown']);
const SURVEY_LIST_CURSOR_PATTERN = /^[A-Za-z0-9_-]+$/;
const isNonNegativeSafeInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const isIsoDateOrNull = (value: unknown) =>
  value === null || (typeof value === 'string' && Boolean(value) && Number.isFinite(Date.parse(value)));

const normalizeAdminSurveyPagination = (
  value: unknown,
  itemCount: number,
): SurveyListPagination | null => {
  if (!isRecord(value) || value.contract_version !== 'surveys.pagination.v1') return null;

  const limit = value.limit;
  const page = value.page;
  const cursor = value.cursor;
  const nextCursor = value.next_cursor;
  const nextPage = value.next_page;
  const hasMore = value.has_more;
  const returned = value.returned;
  const totalItems = value.total_items;
  const validCursor = (candidate: unknown): candidate is string | null =>
    candidate === null ||
    (typeof candidate === 'string' &&
      candidate.length > 0 &&
      candidate.length <= 128 &&
      SURVEY_LIST_CURSOR_PATTERN.test(candidate));
  const validPage = (candidate: unknown): candidate is number | null =>
    candidate === null ||
    (isNonNegativeSafeInteger(candidate) && candidate >= 1 && candidate <= 10_000);

  if (
    !isNonNegativeSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !validPage(page) ||
    !validCursor(cursor) ||
    !validCursor(nextCursor) ||
    !validPage(nextPage) ||
    typeof hasMore !== 'boolean' ||
    !isNonNegativeSafeInteger(returned) ||
    returned !== itemCount ||
    returned > limit ||
    !isNonNegativeSafeInteger(totalItems) ||
    totalItems < returned ||
    value.ordering !== 'id_desc'
  ) {
    return null;
  }

  if (
    (cursor !== null && (page !== null || nextPage !== null)) ||
    (cursor === null && page === null) ||
    hasMore !== (nextCursor !== null) ||
    (!hasMore && nextPage !== null) ||
    (page !== null && hasMore && nextPage !== page + 1)
  ) {
    return null;
  }

  return {
    contract_version: 'surveys.pagination.v1',
    limit,
    page,
    cursor,
    next_cursor: nextCursor,
    next_page: nextPage,
    has_more: hasMore,
    returned,
    total_items: totalItems,
    ordering: 'id_desc',
  };
};

const sameAdminAggregationScope = (
  left: SurveyAdminAggregationScope,
  right: SurveyAdminAggregationScope,
) =>
  left.mode === right.mode &&
  left.returned_items === right.returned_items &&
  left.query_total_items === right.query_total_items &&
  left.complete_for_query === right.complete_for_query;

const matchesAdminAggregationScope = (
  value: unknown,
  expected: SurveyAdminAggregationScope,
) =>
  isRecord(value) &&
  value.mode === expected.mode &&
  value.returned_items === expected.returned_items &&
  value.query_total_items === expected.query_total_items &&
  value.complete_for_query === expected.complete_for_query;

const normalizeAdminAggregationScope = (
  value: unknown,
  pagination: SurveyListPagination,
  itemCount: number,
): SurveyAdminAggregationScope | null => {
  if (!isRecord(value) || value.mode !== 'returned_page') return null;
  const expectedComplete = Boolean(
    pagination.cursor === null &&
    pagination.page === 1 &&
    !pagination.has_more &&
    pagination.returned === pagination.total_items,
  );
  if (
    !isNonNegativeSafeInteger(value.returned_items) ||
    !isNonNegativeSafeInteger(value.query_total_items) ||
    typeof value.complete_for_query !== 'boolean' ||
    value.returned_items !== itemCount ||
    value.returned_items !== pagination.returned ||
    value.query_total_items !== pagination.total_items ||
    value.complete_for_query !== expectedComplete
  ) {
    return null;
  }
  return {
    mode: 'returned_page',
    returned_items: value.returned_items,
    query_total_items: value.query_total_items,
    complete_for_query: value.complete_for_query,
  };
};

const normalizeAdminGeolocationCoverage = (
  value: unknown,
  expectedNumerator: number,
  expectedDenominator: number,
): SurveyAdminGeolocationCoverage | null => {
  if (!isRecord(value)) return null;
  const available = expectedDenominator > 0;
  const rawPercentage = available
    ? (expectedNumerator / expectedDenominator) * 100
    : null;
  const reportedPercentage = typeof value.percentage === 'number' && Number.isFinite(value.percentage)
    ? value.percentage
    : null;
  if (
    typeof value.available !== 'boolean' ||
    value.available !== available ||
    value.numerator !== expectedNumerator ||
    (available ? value.denominator !== expectedDenominator : value.denominator !== null) ||
    (available
      ? reportedPercentage === null ||
        reportedPercentage < 0 ||
        reportedPercentage > 100 ||
        Math.abs(reportedPercentage - (rawPercentage ?? 0)) > 0.005000001 ||
        value.reason_code !== null
      : value.percentage !== null || value.reason_code !== 'survey_response_denominator_empty')
  ) {
    return null;
  }
  return {
    available,
    numerator: expectedNumerator,
    denominator: available ? expectedDenominator : null,
    percentage: available ? reportedPercentage : null,
    reason_code: available ? null : 'survey_response_denominator_empty',
  };
};

const normalizeAdminLimitations = (value: unknown) => {
  if (!Array.isArray(value)) return null;
  const limitations = value.filter(
    (item): item is { reason_code: string; impact: string } =>
      isRecord(item) &&
      typeof item.reason_code === 'string' &&
      Boolean(item.reason_code.trim()) &&
      typeof item.impact === 'string' &&
      Boolean(item.impact.trim()),
  );
  return limitations.length === value.length ? limitations : null;
};

const normalizeAdminJurisdictionAggregate = (
  value: unknown,
  scope: SurveyAdminAggregationScope,
  surveys: SurveyAdmin[],
): SurveyAdminJurisdictionAggregate | null => {
  if (!isRecord(value) || value.contract_version !== 'surveys.admin_jurisdiction_aggregate.v1') {
    return null;
  }
  if (!matchesAdminAggregationScope(value.aggregation_scope, scope)) return null;

  const classifications = surveys.map(resolveSurveyJurisdictionScope);
  if (
    classifications.some(
      (item) =>
        item.source !== 'admin_scope' ||
        item.reasonCode === 'survey_admin_scope_contract_invalid' ||
        item.reasonCode === 'survey_jurisdiction_contract_inconsistent' ||
        item.reasonCode === 'survey_jurisdiction_contract_contradiction',
    )
  ) {
    return null;
  }
  const count = (status: 'compatible' | 'conflict' | 'unverified') =>
    classifications.filter((item) => item.classification === status).length;
  const compatible = count('compatible');
  const conflict = count('conflict');
  const unverified = count('unverified');
  if (
    value.compatible !== compatible ||
    value.conflict !== conflict ||
    value.unverified !== unverified ||
    value.separation_required !== conflict ||
    value.review_required !== conflict + unverified ||
    value.authoritative_source !== 'server_owned_persisted_refs' ||
    value.title_inference_used !== false ||
    value.content_review_included !== false
  ) {
    return null;
  }
  return value as unknown as SurveyAdminJurisdictionAggregate;
};

const normalizeAdminAggregatePolicy = (
  value: unknown,
  jurisdiction: SurveyAdminJurisdictionAggregate,
): SurveyAdminAggregatePolicy | null => {
  if (
    !isRecord(value) ||
    value.contract_version !== 'surveys.admin_aggregate_policy.v1' ||
    !isRecord(value.general_scope) ||
    !isRecord(value.operational_scope)
  ) {
    return null;
  }
  const generalStatuses = value.general_scope.included_jurisdiction_statuses;
  const operationalStatuses = value.operational_scope.included_jurisdiction_statuses;
  const excludedStatuses = value.operational_scope.excluded_jurisdiction_statuses;
  if (
    !Array.isArray(generalStatuses) ||
    generalStatuses.join('|') !== 'compatible|conflict|unverified' ||
    value.general_scope.conflict_instruments_included !== jurisdiction.conflict ||
    !Array.isArray(operationalStatuses) ||
    operationalStatuses.join('|') !== 'compatible|unverified' ||
    !Array.isArray(excludedStatuses) ||
    excludedStatuses.join('|') !== 'conflict' ||
    value.operational_scope.unverified_is_compatible !== false
  ) {
    return null;
  }
  return value as unknown as SurveyAdminAggregatePolicy;
};

const adminSurveyMetrics = (surveys: SurveyAdmin[]) => {
  const sum = (select: (survey: SurveyAdmin) => number) =>
    surveys.reduce((total, survey) => total + select(survey), 0);
  return {
    returned: surveys.length,
    active: surveys.filter((survey) => survey.esta_activa === true).length,
    accepting: surveys.filter((survey) => survey.admin_lifecycle?.accepts_responses === true).length,
    withResponses: surveys.filter(
      (survey) => (survey.admin_lifecycle?.participation.responses ?? 0) > 0,
    ).length,
    surveys: surveys.filter((survey) => survey.admin_lifecycle?.instrument_kind === 'survey').length,
    votings: surveys.filter((survey) => survey.admin_lifecycle?.instrument_kind === 'voting').length,
    governed: surveys.filter((survey) => survey.governance?.release_required === true).length,
    responses: sum((survey) => survey.admin_lifecycle?.participation.responses ?? 0),
    responsesLast24h: sum(
      (survey) => survey.admin_lifecycle?.participation.responses_last_24h ?? 0,
    ),
    responsesWithCoordinates: sum((survey) => survey.metricas?.respuestas_con_coordenadas ?? 0),
  };
};

const normalizeAdminOperationalScope = (
  value: unknown,
  scope: SurveyAdminAggregationScope,
  policy: SurveyAdminAggregatePolicy,
  jurisdiction: SurveyAdminJurisdictionAggregate,
  surveys: SurveyAdmin[],
): SurveyAdminOperationalScope | null => {
  if (
    !isRecord(value) ||
    value.contract_version !== 'surveys.admin_operational_scope.v1' ||
    !isRecord(value.instruments) ||
    !isRecord(value.participation) ||
    !isRecord(value.territorial) ||
    !isRecord(value.selection) ||
    JSON.stringify(value.selection) !== JSON.stringify(policy.operational_scope)
  ) {
    return null;
  }
  if (!matchesAdminAggregationScope(value.aggregation_scope, scope)) {
    return null;
  }
  const included = surveys.filter(
    (survey) => resolveSurveyJurisdictionScope(survey).classification !== 'conflict',
  );
  const metrics = adminSurveyMetrics(included);
  const coverage = normalizeAdminGeolocationCoverage(
    value.territorial.geolocation_coverage,
    metrics.responsesWithCoordinates,
    metrics.responses,
  );
  if (
    !coverage ||
    value.instruments.included !== metrics.returned ||
    value.instruments.excluded_conflict !== jurisdiction.conflict ||
    value.instruments.active !== metrics.active ||
    value.instruments.accepting_responses !== metrics.accepting ||
    value.instruments.with_responses !== metrics.withResponses ||
    value.instruments.surveys !== metrics.surveys ||
    value.instruments.votings !== metrics.votings ||
    value.instruments.governed !== metrics.governed ||
    value.participation.real_responses !== metrics.responses ||
    value.participation.responses_last_24h !== metrics.responsesLast24h ||
    value.participation.eligible_population !== null ||
    value.participation.participation_rate !== null ||
    value.territorial.responses_with_coordinates !== metrics.responsesWithCoordinates
  ) {
    return null;
  }
  return value as unknown as SurveyAdminOperationalScope;
};

const normalizeAdminExecutiveContracts = ({
  executiveValue,
  dataQualityValue,
  pagination,
  overview,
  surveys,
}: {
  executiveValue: unknown;
  dataQualityValue: unknown;
  pagination: SurveyListPagination;
  overview: SurveyAdminOverview;
  surveys: SurveyAdmin[];
}): { executiveSummary: SurveyAdminExecutiveOverview; dataQuality: SurveyAdminDataQuality } | null => {
  if (
    !isRecord(executiveValue) ||
    executiveValue.contract_version !== 'surveys.admin_executive_overview.v1' ||
    !isRecord(executiveValue.instruments) ||
    !isRecord(executiveValue.participation) ||
    !isRecord(executiveValue.territorial) ||
    !isRecord(executiveValue.assurance)
  ) {
    return null;
  }
  const scope = normalizeAdminAggregationScope(
    executiveValue.aggregation_scope,
    pagination,
    surveys.length,
  );
  if (!scope) return null;
  const jurisdiction = normalizeAdminJurisdictionAggregate(
    executiveValue.jurisdiction,
    scope,
    surveys,
  );
  if (!jurisdiction) return null;
  const policy = normalizeAdminAggregatePolicy(executiveValue.aggregate_policy, jurisdiction);
  if (!policy) return null;
  const operationalScope = normalizeAdminOperationalScope(
    executiveValue.operational_scope,
    scope,
    policy,
    jurisdiction,
    surveys,
  );
  if (!operationalScope) return null;
  const metrics = adminSurveyMetrics(surveys);
  const coverage = normalizeAdminGeolocationCoverage(
    executiveValue.territorial.geolocation_coverage,
    metrics.responsesWithCoordinates,
    metrics.responses,
  );
  const limitations = normalizeAdminLimitations(executiveValue.limitations);
  if (
    !coverage ||
    !limitations ||
    executiveValue.instruments.returned !== metrics.returned ||
    executiveValue.instruments.active !== metrics.active ||
    executiveValue.instruments.accepting_responses !== metrics.accepting ||
    executiveValue.instruments.with_responses !== metrics.withResponses ||
    executiveValue.instruments.surveys !== metrics.surveys ||
    executiveValue.instruments.votings !== metrics.votings ||
    executiveValue.instruments.governed !== metrics.governed ||
    executiveValue.participation.real_responses !== overview.total_respuestas ||
    executiveValue.participation.responses_last_24h !== overview.respuestas_ultimas_24h ||
    executiveValue.participation.eligible_population !== null ||
    executiveValue.participation.participation_rate !== null ||
    executiveValue.territorial.responses_with_coordinates !== overview.respuestas_con_coordenadas ||
    executiveValue.assurance.regulated_election_certified !== false ||
    executiveValue.assurance.result_certified !== false ||
    executiveValue.assurance.external_verification !== 'not_performed'
  ) {
    return null;
  }

  if (
    !isRecord(dataQualityValue) ||
    dataQualityValue.contract_version !== 'surveys.admin_data_quality.v1'
  ) {
    return null;
  }
  const qualityScope = normalizeAdminAggregationScope(
    dataQualityValue.aggregation_scope,
    pagination,
    surveys.length,
  );
  const qualityCoverage = normalizeAdminGeolocationCoverage(
    dataQualityValue.geolocation_coverage,
    metrics.responsesWithCoordinates,
    metrics.responses,
  );
  const qualityJurisdiction = normalizeAdminJurisdictionAggregate(
    dataQualityValue.jurisdiction,
    scope,
    surveys,
  );
  const qualityLimitations = normalizeAdminLimitations(dataQualityValue.limitations);
  const responseProvenance = dataQualityValue.response_provenance;
  if (
    !qualityScope ||
    !sameAdminAggregationScope(qualityScope, scope) ||
    !qualityCoverage ||
    !qualityJurisdiction ||
    JSON.stringify(qualityJurisdiction) !== JSON.stringify(jurisdiction) ||
    !qualityLimitations ||
    !isRecord(responseProvenance) ||
    responseProvenance.contract_version !== 'surveys.response_provenance.v1' ||
    responseProvenance.mode !== 'real' ||
    responseProvenance.server_trusted_classification !== true
  ) {
    return null;
  }

  return {
    executiveSummary: executiveValue as unknown as SurveyAdminExecutiveOverview,
    dataQuality: dataQualityValue as unknown as SurveyAdminDataQuality,
  };
};

const normalizeSurveyListResponse = (payload: unknown): SurveyListResponse => {
  if (isRecord(payload) && Object.prototype.hasOwnProperty.call(payload, 'contract_version')) {
    if (payload.contract_version !== 'surveys.admin_list.v2') {
      throw new Error('survey_admin_list_contract_unsupported');
    }
    const tenant = payload.tenant;
    const freshness = payload.freshness;
    const overview = payload.resumen;
    const items = payload.encuestas;
    const pagination = normalizeAdminSurveyPagination(
      payload.pagination,
      Array.isArray(items) ? items.length : -1,
    );
    const validTenant =
      isRecord(tenant) &&
      isNonNegativeSafeInteger(tenant.id) &&
      tenant.id > 0 &&
      typeof tenant.slug === 'string' &&
      Boolean(tenant.slug.trim());
    const validFreshness =
      isRecord(freshness) &&
      typeof freshness.generated_at === 'string' &&
      Number.isFinite(Date.parse(freshness.generated_at)) &&
      typeof freshness.source === 'string' &&
      Boolean(freshness.source.trim()) &&
      freshness.synthetic === false;
    const validLifecycle = (item: Record<string, unknown>) => {
      const value = item.admin_lifecycle;
      if (!isRecord(value) || value.contract_version !== 'surveys.admin_lifecycle.v1') return false;
      if (!['survey', 'voting'].includes(String(value.instrument_kind))) return false;
      if (!ADMIN_LIFECYCLE_PHASES.has(String(value.phase))) return false;
      if (!ADMIN_PERSISTED_STATES.has(String(value.persisted_state))) return false;
      if (typeof value.accepts_responses !== 'boolean') return false;
      const hasPublicAccess = Object.prototype.hasOwnProperty.call(item, 'public_access');
      const publicAccess = item.public_access;
      if (hasPublicAccess && (
        !isRecord(publicAccess) ||
        publicAccess.contract_version !== 'surveys.public_access.v1' ||
        typeof publicAccess.allowed !== 'boolean' ||
        !(publicAccess.reason_code === null || (typeof publicAccess.reason_code === 'string' && Boolean(publicAccess.reason_code.trim()))) ||
        !(publicAccess.next_action === null || (typeof publicAccess.next_action === 'string' && Boolean(publicAccess.next_action.trim())))
      )) return false;
      // Older list contracts omit public_access. When present, its public guard
      // veto is part of the backend's effective participation calculation.
      const publicParticipationAllowed = !hasPublicAccess ||
        (isRecord(publicAccess) && publicAccess.allowed === true);
      const scope = resolveSurveyJurisdictionScope(item as unknown as SurveyAdmin);
      if (scope.source !== 'admin_scope') return false;
      const jurisdictionConflict = scope.classification === 'conflict';
      const phaseAcceptsResponses = ['collecting', 'live_voting'].includes(String(value.phase));
      if (value.accepts_responses !== (phaseAcceptsResponses && !jurisdictionConflict && publicParticipationAllowed)) return false;
      if (!isRecord(value.jurisdiction)) return false;
      if (
        value.jurisdiction.status !== scope.classification ||
        value.jurisdiction.reason_code !== scope.reasonCode ||
        value.jurisdiction.content_review_included !== false
      ) return false;
      if (jurisdictionConflict) {
        if (
          !isRecord(value.operational_block) ||
          value.operational_block.reason_code !== 'survey_jurisdiction_binding_conflict' ||
          value.operational_block.action_hint !== 'separate_and_review_foreign_jurisdiction_instrument'
        ) return false;
      } else if (value.operational_block !== null) {
        return false;
      }
      if (!isRecord(value.schedule) || !isIsoDateOrNull(value.schedule.opens_at) || !isIsoDateOrNull(value.schedule.closes_at)) return false;
      if (typeof value.schedule.evaluated_at !== 'string' || !Number.isFinite(Date.parse(value.schedule.evaluated_at))) return false;
      if (!isRecord(value.capabilities) || !isRecord(value.participation) || !isRecord(value.actions)) return false;
      const capabilityKeys = ['can_publish', 'can_close', 'can_delete', 'can_share', 'can_view_results'];
      if (!capabilityKeys.every((key) => typeof value.capabilities[key] === 'boolean')) return false;
      if (!publicParticipationAllowed && value.capabilities.can_share !== false) return false;
      if (
        jurisdictionConflict &&
        (value.capabilities.can_publish !== false || value.capabilities.can_share !== false)
      ) return false;
      if (!['responses', 'unique_participants', 'responses_last_24h'].every((key) => isNonNegativeSafeInteger(value.participation[key]))) return false;
      if (!isIsoDateOrNull(value.participation.last_response_at)) return false;
      if (
        value.participation.eligible_population !== null ||
        value.participation.participation_rate !== null ||
        value.participation.abstentions !== null ||
        !isRecord(value.participation.denominator_status) ||
        value.participation.denominator_status.available !== false ||
        value.participation.denominator_status.reason_code !== 'survey_eligible_population_not_configured'
      ) return false;

      const surveyId = item.id;
      if (!isNonNegativeSafeInteger(surveyId) || surveyId <= 0) return false;
      const publish = value.actions.publish;
      const close = value.actions.close;
      if (!isRecord(publish) || !isRecord(close)) return false;
      if (
        publish.method !== 'POST' ||
        publish.endpoint !== `/api/v2/surveys/${surveyId}/publish` ||
        publish.enabled !== value.capabilities.can_publish ||
        close.method !== 'POST' ||
        close.endpoint !== `/api/v2/surveys/${surveyId}/close` ||
        close.enabled !== value.capabilities.can_close ||
        close.confirmation_required !== true ||
        close.irreversible !== true ||
        !Array.isArray(close.required_capabilities) ||
        close.required_capabilities.length !== 1 ||
        close.required_capabilities[0] !== 'survey.close'
      ) return false;
      if (publish.enabled === false && typeof publish.disabled_reason_code !== 'string') return false;
      if (close.enabled === false && typeof close.disabled_reason_code !== 'string') return false;
      if (
        jurisdictionConflict &&
        publish.disabled_reason_code !== 'survey_jurisdiction_binding_conflict'
      ) return false;

      const metrics = item.metricas;
      if (!isRecord(metrics)) return false;
      if (!['total_respuestas', 'respuestas_ultimas_24h', 'respuestas_con_coordenadas', 'participantes_unicos'].every((key) => isNonNegativeSafeInteger(metrics[key]))) return false;
      return (
        metrics.total_respuestas === value.participation.responses &&
        metrics.respuestas_ultimas_24h === value.participation.responses_last_24h &&
        metrics.participantes_unicos === value.participation.unique_participants
      );
    };
    const validItems =
      Array.isArray(items) &&
      items.every((item) => isRecord(item) && validLifecycle(item));
    const validOverviewShape =
      isRecord(overview) &&
      [
        overview.total,
        overview.activas,
        overview.con_respuestas,
        overview.total_respuestas,
        overview.respuestas_con_coordenadas,
        overview.respuestas_ultimas_24h,
        overview.accepting_responses,
      ].every(isNonNegativeSafeInteger) &&
      isRecord(overview.por_estado) &&
      isRecord(overview.por_tipo_instrumento) &&
      isRecord(overview.participation_denominator) &&
      overview.participation_denominator.available === false &&
      overview.participation_denominator.reason_code === 'survey_eligible_population_not_configured';

    let reconciles = false;
    if (validItems && validOverviewShape && Array.isArray(items) && isRecord(overview)) {
      const records = items as Array<Record<string, unknown>>;
      const instrumentCounts = overview.por_tipo_instrumento as Record<string, unknown>;
      const sum = (select: (item: Record<string, unknown>) => number) =>
        records.reduce((total, item) => total + select(item), 0);
      const lifecycle = (item: Record<string, unknown>) => item.admin_lifecycle as Record<string, unknown>;
      const participation = (item: Record<string, unknown>) => lifecycle(item).participation as Record<string, unknown>;
      const metrics = (item: Record<string, unknown>) => item.metricas as Record<string, unknown>;
      reconciles =
        overview.total === records.length &&
        overview.activas === records.filter((item) => item.esta_activa === true).length &&
        overview.con_respuestas === records.filter((item) => Number(participation(item).responses) > 0).length &&
        overview.accepting_responses === records.filter((item) => lifecycle(item).accepts_responses === true).length &&
        overview.total_respuestas === sum((item) => Number(participation(item).responses)) &&
        overview.respuestas_ultimas_24h === sum((item) => Number(participation(item).responses_last_24h)) &&
        overview.respuestas_con_coordenadas === sum((item) => Number(metrics(item).respuestas_con_coordenadas)) &&
        instrumentCounts.survey === records.filter((item) => lifecycle(item).instrument_kind === 'survey').length &&
        instrumentCounts.voting === records.filter((item) => lifecycle(item).instrument_kind === 'voting').length;
    }

    if (!validTenant || !validFreshness || !validOverviewShape || !validItems || !pagination || !reconciles) {
      throw new Error('survey_admin_list_contract_invalid');
    }

    const typedItems = items as SurveyAdmin[];
    const hasExecutiveSummary = Object.prototype.hasOwnProperty.call(payload, 'executive_summary');
    const hasDataQuality = Object.prototype.hasOwnProperty.call(payload, 'data_quality');
    if (hasExecutiveSummary !== hasDataQuality) {
      throw new Error('survey_admin_list_contract_invalid');
    }
    const executiveContracts = hasExecutiveSummary
      ? normalizeAdminExecutiveContracts({
          executiveValue: payload.executive_summary,
          dataQualityValue: payload.data_quality,
          pagination,
          overview: overview as unknown as SurveyAdminOverview,
          surveys: typedItems,
        })
      : null;
    if (hasExecutiveSummary && !executiveContracts) {
      throw new Error('survey_admin_list_contract_invalid');
    }
    if (executiveContracts && isRecord(overview)) {
      if (
        JSON.stringify(overview.jurisdiccion) !== JSON.stringify(executiveContracts.executiveSummary.jurisdiction) ||
        JSON.stringify(overview.politica_agregacion) !== JSON.stringify(executiveContracts.executiveSummary.aggregate_policy) ||
        JSON.stringify(overview.alcance_operativo) !== JSON.stringify(executiveContracts.executiveSummary.operational_scope)
      ) {
        throw new Error('survey_admin_list_contract_invalid');
      }
    }

    const dataProvenance = payload.data_provenance;
    if (
      dataProvenance !== undefined &&
      (!isRecord(dataProvenance) ||
        dataProvenance.contract_version !== 'surveys.response_provenance.v1' ||
        dataProvenance.mode !== 'real' ||
        dataProvenance.server_trusted_classification !== true)
    ) {
      throw new Error('survey_admin_list_contract_invalid');
    }

    return {
      contract_version: 'surveys.admin_list.v2',
      editorial_relocation: readRelocationAction(payload.editorial_relocation) ?? undefined,
      include_archived: payload.include_archived === true,
      archived_editorial_relocations: payload.include_archived === true ? readArchivedRelocations(payload.archived_editorial_relocations) : undefined,
      tenant: { id: tenant.id as number, slug: (tenant.slug as string).trim() },
      freshness: {
        generated_at: freshness.generated_at as string,
        source: freshness.source as string,
        synthetic: false,
      },
      data_provenance: dataProvenance as SurveyListResponse['data_provenance'],
      data_quality: executiveContracts?.dataQuality,
      executive_summary: executiveContracts?.executiveSummary,
      overview: overview as unknown as NonNullable<SurveyListResponse['overview']>,
      pagination,
      data: typedItems,
    };
  }

  const extracted = extractSurveyArray(payload);

  if (extracted) {
    return extracted;
  }

  throw new Error('survey_admin_list_payload_invalid');
};

export const adminListSurveys = async (
  params?: SurveyAdminListParams,
  options?: ApiFetchOptions,
): Promise<SurveyListResponse> => {
  const expectedTenantSlug = options?.tenantSlug?.trim();
  if (!expectedTenantSlug) {
    throw new Error('survey_admin_tenant_required');
  }
  const rawResponse = await callAdminSurveyEndpoint<unknown>(
    buildQueryString(params),
    options,
  );
  const normalized = normalizeSurveyListResponse(rawResponse);
  if (
    normalized.contract_version === 'surveys.admin_list.v2' &&
    normalized.tenant?.slug?.toLowerCase() !== expectedTenantSlug.toLowerCase()
  ) {
    throw new Error('survey_admin_tenant_mismatch');
  }
  if (!Array.isArray(normalized.data)) {
    return normalized;
  }

  return {
    ...normalized,
    data: normalized.data.map((survey) => normalizeSurveyPreguntas(survey)),
  };
};

export const adminCreateSurvey = async (
  payload: SurveyDraftPayload,
  options?: ApiFetchOptions,
): Promise<SurveyAdmin> => {
  const survey = await callAdminSurveyEndpoint<SurveyAdmin>('', {
    method: 'POST',
    body: payload,
    ...options,
  });
  return normalizeSurveyPreguntas(survey);
};

export const adminUpdateSurvey = async (
  id: number,
  payload: SurveyDraftPayload,
  options?: ApiFetchOptions,
): Promise<SurveyAdmin> => {
  const survey = await callAdminSurveyEndpoint<SurveyAdmin>(`${id}`, {
    method: 'PUT',
    body: payload,
    ...options,
  });
  return normalizeSurveyPreguntas(survey);
};

export const adminDuplicateSurvey = async (
  id: number,
  payload?: { titulo?: string; slug?: string },
  options?: ApiFetchOptions,
): Promise<SurveyAdmin> => {
  const survey = await callAdminSurveyEndpoint<unknown>(`${id}/duplicar`, {
    method: 'POST',
    body: payload ?? {},
    ...options,
  });
  return normalizeSurveyPreguntas(unwrapSurveyEnvelope<SurveyAdmin>(survey));
};

export const adminDeleteSurvey = (id: number, options?: ApiFetchOptions): Promise<void> =>
  callAdminSurveyEndpoint(`${id}`, {
    method: 'DELETE',
    ...options,
  });

export const adminGetSurvey = async (id: number, options?: ApiFetchOptions): Promise<SurveyAdmin> => {
  const survey = await callAdminSurveyEndpoint<SurveyAdmin>(`${id}`, options);
  return normalizeSurveyPreguntas(survey);
};

export const adminPublishSurvey = async (id: number, options?: ApiFetchOptions): Promise<SurveyAdmin> => {
  const survey = await callAdminSurveyEndpoint<unknown>(`${id}/publicar`, {
    method: 'POST',
    ...options,
  });
  return normalizeSurveyPreguntas(unwrapSurveyEnvelope<SurveyAdmin>(survey));
};

export const adminCloseSurvey = async (id: number, options?: ApiFetchOptions): Promise<SurveyAdmin> => {
  const tenantSlug = options?.tenantSlug?.trim();
  if (!tenantSlug) {
    throw new Error('survey_admin_tenant_required');
  }
  const survey = await apiFetch<SurveyAdmin>(`/api/v2/surveys/${id}/close`, {
    method: 'POST',
    ...options,
    tenantSlug,
  });
  return normalizeSurveyPreguntas(survey);
};

const requireSurveyGovernanceOptions = (options?: ApiFetchOptions): ApiFetchOptions => {
  const tenantSlug = options?.tenantSlug?.trim();
  if (!tenantSlug) {
    throw new Error('survey_governance_tenant_required');
  }
  return {
    ...options,
    tenantSlug,
    cache: 'no-store',
  };
};

export const adminListSurveyGovernanceReleases = (
  id: number,
  options?: ApiFetchOptions,
): Promise<SurveyGovernanceReleaseList> =>
  apiFetch<SurveyGovernanceReleaseList>(
    `/api/v2/surveys/${id}/releases`,
    requireSurveyGovernanceOptions(options),
  );

export const adminCreateSurveyGovernanceRelease = (
  id: number,
  payload: SurveyGovernanceReleaseCreatePayload,
  idempotencyKey: string,
  options?: ApiFetchOptions,
): Promise<SurveyGovernanceRelease> =>
  apiFetch<SurveyGovernanceRelease>(`/api/v2/surveys/${id}/releases`, {
    ...requireSurveyGovernanceOptions(options),
    method: 'POST',
    body: payload,
    headers: {
      ...options?.headers,
      'Idempotency-Key': idempotencyKey,
    },
  });

export const adminPublishSurveyGovernanceRelease = (
  surveyId: number,
  releaseId: number,
  snapshotSha256: string,
  idempotencyKey: string,
  options?: ApiFetchOptions,
): Promise<SurveyGovernanceRelease> =>
  apiFetch<SurveyGovernanceRelease>(
    `/api/v2/surveys/${surveyId}/releases/${releaseId}/publish`,
    {
      ...requireSurveyGovernanceOptions(options),
      method: 'POST',
      body: { expected_snapshot_sha256: snapshotSha256 },
      headers: {
        ...options?.headers,
        'Idempotency-Key': idempotencyKey,
      },
    },
  );

export const adminCloseSurveyGovernanceRelease = (
  surveyId: number,
  releaseId: number,
  humanReviewReference: string,
  idempotencyKey: string,
  options?: ApiFetchOptions,
): Promise<SurveyGovernanceRelease> =>
  apiFetch<SurveyGovernanceRelease>(
    `/api/v2/surveys/${surveyId}/releases/${releaseId}/close`,
    {
      ...requireSurveyGovernanceOptions(options),
      method: 'POST',
      body: { human_review_reference: humanReviewReference },
      headers: {
        ...options?.headers,
        'Idempotency-Key': idempotencyKey,
      },
    },
  );

export const adminSeedSurvey = async (
  id: number,
  payload: {
    cantidad: number;
    reset?: boolean;
    geo_profile_key?: string;
    municipality_label?: string;
    scenario?: string;
  },
  options?: ApiFetchOptions,
): Promise<{ creadas: number; reset?: { respuestas?: number; comentarios?: number } }> => {
  return callAdminSurveyEndpoint<{ creadas: number }>(`${id}/seed-demo`, {
    method: 'POST',
    body: payload,
    ...options,
  });
};

const optionalNonNegativeNumber = (
  record: Record<string, unknown>,
  keys: string[],
): number | undefined => {
  const raw = firstDefined(record, keys);
  if (raw === undefined) return undefined;
  return Math.max(0, toFiniteNumberOrUndefined(raw) ?? 0);
};

const normalizeSummaryOption = (
  value: unknown,
  index: number,
): SurveySummary['preguntas'][number]['opciones'][number] | null => {
  if (!isRecord(value)) return null;

  const rawId = firstDefined(value, ['opcion_id', 'option_id', 'id', 'key']);
  const opcionId =
    typeof rawId === 'string' ||
    (typeof rawId === 'number' && Number.isFinite(rawId))
      ? rawId
      : index;
  const respuestas =
    optionalNonNegativeNumber(value, [
      'respuestas',
      'conteo',
      'value',
      'count',
      'total',
    ]) ?? 0;
  const porcentaje =
    optionalNonNegativeNumber(value, [
      'porcentaje',
      'percentage',
      'percent',
      'pct',
    ]) ?? 0;
  const conteo = optionalNonNegativeNumber(value, ['conteo']);
  const optionValue = optionalNonNegativeNumber(value, ['value']);
  const respuestasSeleccionaron = optionalNonNegativeNumber(value, [
    'respuestas_seleccionaron',
    'respuestasSeleccionaron',
  ]);
  const porcentajeTotalEncuesta = optionalNonNegativeNumber(value, [
    'porcentaje_total_encuesta',
    'porcentajeTotalEncuesta',
  ]);
  const porcentajeElegibles = optionalNonNegativeNumber(value, [
    'porcentaje_elegibles',
    'porcentajeElegibles',
  ]);
  const porcentajeRespuestasPregunta = optionalNonNegativeNumber(value, [
    'porcentaje_respuestas_pregunta',
    'porcentajeRespuestasPregunta',
  ]);

  return {
    ...value,
    opcion_id: opcionId,
    texto:
      toTrimmedStringOrUndefined(
        firstDefined(value, ['texto', 'label', 'opcion', 'name']),
      ) ?? `Opción ${index + 1}`,
    respuestas,
    porcentaje,
    ...(conteo !== undefined ? { conteo } : {}),
    ...(optionValue !== undefined ? { value: optionValue } : {}),
    ...(respuestasSeleccionaron !== undefined
      ? { respuestas_seleccionaron: respuestasSeleccionaron }
      : {}),
    ...(porcentajeTotalEncuesta !== undefined
      ? { porcentaje_total_encuesta: porcentajeTotalEncuesta }
      : {}),
    ...(porcentajeElegibles !== undefined
      ? { porcentaje_elegibles: porcentajeElegibles }
      : {}),
    ...(porcentajeRespuestasPregunta !== undefined
      ? { porcentaje_respuestas_pregunta: porcentajeRespuestasPregunta }
      : {}),
  };
};

const normalizeSummaryQuestion = (
  value: unknown,
  index: number,
  surveyTotal: number,
): SurveySummary['preguntas'][number] | null => {
  if (!isRecord(value)) return null;

  const rawQuestionId = firstDefined(value, [
    'pregunta_id',
    'question_id',
    'id',
  ]);
  const preguntaId = toFiniteNumberOrUndefined(rawQuestionId) ?? index;
  const respuestasElegibles = optionalNonNegativeNumber(value, [
    'respuestas_elegibles',
    'respuestasElegibles',
  ]);
  const respuestasRespondidas = optionalNonNegativeNumber(value, [
    'respuestas_respondidas',
    'respuestasRespondidas',
  ]);
  const tasaRespuestaElegible = optionalNonNegativeNumber(value, [
    'tasa_respuesta_elegible',
    'tasaRespuestaElegible',
  ]);
  const opciones = arrayFromUnknown(
    firstDefined(value, ['opciones', 'options', 'choices']),
  )
    .map(normalizeSummaryOption)
    .filter(
      (
        option,
      ): option is SurveySummary['preguntas'][number]['opciones'][number] =>
        Boolean(option),
    );

  return {
    ...value,
    pregunta_id: preguntaId,
    texto:
      toTrimmedStringOrUndefined(
        firstDefined(value, ['texto', 'pregunta', 'label', 'title', 'nombre']),
      ) ?? `Pregunta ${index + 1}`,
    tipo: toTrimmedStringOrUndefined(firstDefined(value, ['tipo', 'type'])),
    tipo_interno: toTrimmedStringOrUndefined(
      firstDefined(value, ['tipo_interno', 'tipoInterno', 'internal_type']),
    ),
    total_respuestas:
      optionalNonNegativeNumber(value, ['total_respuestas', 'totalResponses']) ??
      surveyTotal,
    opciones,
    ...(respuestasElegibles !== undefined
      ? { respuestas_elegibles: respuestasElegibles }
      : {}),
    ...(respuestasRespondidas !== undefined
      ? { respuestas_respondidas: respuestasRespondidas }
      : {}),
    ...(tasaRespuestaElegible !== undefined
      ? { tasa_respuesta_elegible: tasaRespuestaElegible }
      : {}),
  };
};

export const normalizeSurveySummary = (payload: unknown): SurveySummary => {
  if (!isRecord(payload)) {
    return {
      total_respuestas: 0,
      participantes_unicos: 0,
      tasa_completitud: 0,
      preguntas: [],
    };
  }

  const totalRespuestas =
    optionalNonNegativeNumber(payload, [
      'total_respuestas',
      'totalResponses',
      'total_responses',
      'total',
    ]) ?? 0;
  const preguntas = arrayFromUnknown(
    firstDefined(payload, ['preguntas', 'questions']),
  )
    .map((question, index) =>
      normalizeSummaryQuestion(question, index, totalRespuestas),
    )
    .filter(
      (question): question is SurveySummary['preguntas'][number] =>
        Boolean(question),
    );

  return {
    ...payload,
    total_respuestas: totalRespuestas,
    participantes_unicos:
      optionalNonNegativeNumber(payload, [
        'participantes_unicos',
        'participantesUnicos',
        'unique_participants',
      ]) ?? 0,
    tasa_completitud:
      optionalNonNegativeNumber(payload, [
        'tasa_completitud',
        'tasaCompletitud',
        'completion_rate',
      ]) ?? 0,
    preguntas,
  };
};

export const getSummary = async (
  id: number,
  filtros?: SurveyAnalyticsFilters,
  options?: ApiFetchOptions,
): Promise<SurveySummary> => {
  const payload = await callAdminSurveyEndpoint<unknown>(
    `${id}/analytics/resumen${buildQueryString(filtros)}`,
    options,
  );
  return normalizeSurveySummary(payload);
};

export const getTimeseries = (
  id: number,
  filtros?: SurveyAnalyticsFilters,
  options?: ApiFetchOptions,
): Promise<SurveyTimeseriesPoint[]> =>
  callAdminSurveyEndpoint(`${id}/analytics/series${buildQueryString(filtros)}`, options);

const SURVEY_HEATMAP_METADATA_KEYS = [
  'headline',
  'legend',
  'empty_state',
  'recommended_action',
  'render_contract',
  'map',
  'map_experience',
  'category_layers',
  'ai_layers',
  'quality',
  'privacy',
  'privacy_mode',
  'coordinate_precision',
  'using_synthetic_points',
  'source',
  'provider',
] as const;

const buildSurveyHeatmapMetadata = (record: Record<string, unknown>): Record<string, unknown> | undefined => {
  const metadata: Record<string, unknown> = isRecord(record.metadata) ? { ...record.metadata } : {};

  SURVEY_HEATMAP_METADATA_KEYS.forEach((key) => {
    if (record[key] !== undefined && metadata[key] === undefined) {
      metadata[key] = record[key];
    }
  });

  return Object.keys(metadata).length ? metadata : undefined;
};

const normalizeSurveyAnalyticsHeatmap = (payload: unknown): SurveyAnalyticsHeatmap => {
  if (Array.isArray(payload)) {
    return {
      points: payload
        .map(normalizeHeatmapPoint)
        .filter((item): item is NonNullable<ReturnType<typeof normalizeHeatmapPoint>> =>
          Boolean(item?.lat !== undefined && item?.lng !== undefined),
        )
        .map((item) => item as SurveyHeatmapPoint),
    };
  }

  if (isRecord(payload)) {
    const rawPoints = firstDefined(payload, ['points', 'data', 'puntos', 'geo_points', 'heatmap_points']);
    const rawCells = firstDefined(payload, ['cells', 'celdas', 'heatmap_cells']);
    const points = arrayFromUnknown(rawPoints)
      .map(normalizeHeatmapPoint)
      .filter((item): item is NonNullable<ReturnType<typeof normalizeHeatmapPoint>> =>
        Boolean(item?.lat !== undefined && item?.lng !== undefined),
      )
      .map((item) => item as SurveyHeatmapPoint);
    const cells = arrayFromUnknown(rawCells)
      .map(normalizeHeatmapCell)
      .filter((item): item is NonNullable<ReturnType<typeof normalizeHeatmapCell>> => Boolean(item));

    return {
      ...payload,
      points,
      ...(cells.length || Array.isArray(rawCells) ? { cells } : {}),
      metadata: buildSurveyHeatmapMetadata(payload),
    };
  }

  return { points: [] };
};

export const getHeatmap = async (
  id: number,
  filtros?: SurveyAnalyticsFilters,
  options?: ApiFetchOptions,
): Promise<SurveyAnalyticsHeatmap> => {
  const payload = await callAdminSurveyEndpoint<unknown>(
    `${id}/analytics/heatmap${buildQueryString(filtros)}`,
    options,
  );
  return normalizeSurveyAnalyticsHeatmap(payload);
};


export const getSurveyForecast = (
  id: number,
  params?: { window_minutes?: number; horizon_minutes?: number },
  options?: ApiFetchOptions,
): Promise<SurveyForecast> =>
  callAdminSurveyEndpoint(`${id}/analytics/forecast${buildQueryString(params)}`, options);

export const getSurveyAlerts = (
  id: number,
  params?: { window_minutes?: number; min_activity?: number },
  options?: ApiFetchOptions,
): Promise<SurveyAlert[]> =>
  callAdminSurveyEndpoint(`${id}/analytics/alerts${buildQueryString(params)}`, options);

export const getSurveyBrief = (id: number, options?: ApiFetchOptions): Promise<SurveyBrief> =>
  callAdminSurveyEndpoint(`${id}/analytics/brief`, options);


export const getSurveySegmentsCompare = (
  id: number,
  params?: {
    a_canal?: string;
    b_canal?: string;
    a_genero?: string;
    b_genero?: string;
    a_territorio?: string;
    b_territorio?: string;
  },
  options?: ApiFetchOptions,
): Promise<SurveySegmentsCompare> =>
  callAdminSurveyEndpoint(`${id}/analytics/segments/compare${buildQueryString(params)}`, options);


export const getSurveySegmentsSuggestions = (
  id: number,
  params?: { limit?: number },
  options?: ApiFetchOptions,
): Promise<SurveySegmentsSuggestions> =>
  callAdminSurveyEndpoint(`${id}/analytics/segments/suggestions${buildQueryString(params)}`, options);

export const getSurveyAnomalies = (
  id: number,
  params?: { burst_window_minutes?: number; burst_threshold?: number },
  options?: ApiFetchOptions,
): Promise<SurveyAnomalies> =>
  callAdminSurveyEndpoint(`${id}/analytics/anomalies${buildQueryString(params)}`, options);

export const getSurveyDashboardBundle = (
  id: number,
  filtros?: SurveyAnalyticsFilters,
  options?: ApiFetchOptions,
): Promise<SurveyDashboardBundle> =>
  callAdminSurveyEndpoint<SurveyDashboardBundle>(`${id}/analytics/dashboard${buildQueryString(filtros)}`, options).then((bundle) => {
    const heatmap = bundle?.modules?.heatmap;
    if (!heatmap) return bundle;
    return {
      ...bundle,
      modules: {
        ...bundle.modules,
        heatmap: normalizeSurveyAnalyticsHeatmap(heatmap),
      },
    };
  });

export const downloadExportCsv = async (
  id: number,
  filtros?: SurveyAnalyticsFilters,
  options?: ApiFetchOptions,
): Promise<Blob> => {
  const responseText = await callAdminSurveyEndpoint<string>(
    `${id}/analytics/export${buildQueryString(filtros)}`,
    {
      method: 'GET',
      headers: { Accept: 'text/csv' },
      ...options,
    },
  );
  return new Blob([responseText], { type: 'text/csv;charset=utf-8' });
};

export const createSnapshot = (
  id: number,
  payload: SnapshotCreatePayload,
  options?: ApiFetchOptions,
): Promise<SurveySnapshot> =>
  callAdminSurveyEndpoint(`${id}/snapshot`, {
    method: 'POST',
    body: payload,
    ...options,
  });

export const simulateSnapshotAnchor = (
  id: number,
  snapshotId: number,
  options?: ApiFetchOptions,
): Promise<SnapshotSimulationResponse> =>
  callAdminSurveyEndpoint(`${id}/simulate/${snapshotId}`, {
    method: 'POST',
    body: { chain: 'polygon' },
    ...options,
  });

/** @deprecated This operation creates a local simulation; it does not publish externally. */
export const publishSnapshot = simulateSnapshotAnchor;

export const verifyResponse = (
  id: number,
  snapshotId: number,
  respuestaId: number,
  options?: ApiFetchOptions,
): Promise<SnapshotVerificationResult> =>
  callAdminSurveyEndpoint(
    `${id}/${snapshotId}/verify${buildQueryString({ respuesta_id: respuestaId })}`,
    { method: 'GET', ...options },
  );

export const listSnapshots = async (id: number, options?: ApiFetchOptions): Promise<SurveySnapshot[]> => {
  const response = await callAdminSurveyEndpoint<SurveySnapshotListResponse>(`${id}/snapshots`, options);
  if (!response || !Array.isArray(response.snapshots)) {
    throw new Error('El backend devolvio un contrato de snapshots inesperado.');
  }
  return response.snapshots;
};

const surveyResponseContractError = () =>
  Object.assign(new Error('No pudimos cargar las respuestas de esta encuesta. Actualizá e intentá nuevamente.'),
    { code: 'survey_response_contract_invalid' });

const normalizeSurveyResponseRecord = (value: unknown, canonical: boolean): SurveyResponseRecord => {
  if (!isRecord(value)) throw surveyResponseContractError();
  const row = { ...value } as SurveyResponseRecord;

  if (canonical || Object.prototype.hasOwnProperty.call(value, 'submitted_at')) {
    const submittedAt = value.submitted_at;
    if (submittedAt !== null && (typeof submittedAt !== 'string' || !Number.isFinite(Date.parse(submittedAt)))) {
      throw surveyResponseContractError();
    }
    // Preserve explicit null: a missing response date must never become "now".
    row.created_at = submittedAt as string | null;
  }

  if (canonical || Object.prototype.hasOwnProperty.call(value, 'detalles')) {
    if (!Array.isArray(value.detalles)) throw surveyResponseContractError();
    row.respuestas = value.detalles.map((detail) => {
      if (!isRecord(detail)) throw surveyResponseContractError();
      const text = (key: string) => {
        const item = detail[key];
        if (item === null || item === undefined) return undefined;
        if (typeof item !== 'string') throw surveyResponseContractError();
        return item;
      };
      const option = text('opcion_texto');
      const freeText = text('texto_libre');
      const answer = [option, freeText].filter((part): part is string => Boolean(part?.trim())).join(' · ');
      return { pregunta: text('pregunta_texto'), opcion: option, texto_libre: freeText,
        respuesta: answer || undefined };
    });
  }

  // Other fields (including privacy metadata and nulled identifiers) stay as
  // received. Do not infer identity or restore fields from another response.
  return row;
};

const normalizeSurveyResponseList = (payload: unknown): SurveyResponseList => {
  if (!isRecord(payload)) throw surveyResponseContractError();
  const legacy = Object.prototype.hasOwnProperty.call(payload, 'data');
  const rows = legacy ? payload.data : payload.respuestas;
  if (!Array.isArray(rows)) throw surveyResponseContractError();
  const metaSource = legacy ? payload.meta : payload;
  if (metaSource !== undefined && metaSource !== null && !isRecord(metaSource)) {
    throw surveyResponseContractError();
  }
  const meta = isRecord(metaSource)
    ? legacy ? { ...metaSource } : { total: metaSource.total, limit: metaSource.limit, offset: metaSource.offset }
    : undefined;
  for (const key of ['total', 'limit', 'offset'] as const) {
    const value = metaSource && isRecord(metaSource) ? metaSource[key] : undefined;
    if ((!legacy || value !== undefined) &&
        (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)) {
      throw surveyResponseContractError();
    }
  }
  return { ...payload, data: rows.map((row) => normalizeSurveyResponseRecord(row, !legacy)),
    meta: meta as SurveyResponseList['meta'] };
};

export const listSurveyResponses = async (
  id: number,
  params?: SurveyResponseFilters,
  options?: ApiFetchOptions,
): Promise<SurveyResponseList> => {
  const payload = await callAdminSurveyEndpoint<unknown>(
    `${id}/respuestas${buildQueryString(params as QueryParams)}`, options,
  );
  return normalizeSurveyResponseList(payload);
};

export type SurveyInferenceDesign = 'probability' | 'nonprobability' | 'census' | 'unknown';

export interface SurveyInferenceOption {
  option_id: number;
  label: string | null;
  count: number;
  share: number;
  /** What people answered, before correcting by population. */
  raw_share?: number;
  low: number | null;
  high: number | null;
}

export interface SurveyInferenceQuestion {
  question_id: number;
  question: string;
  type: string;
  answered: number;
  effective_n: number;
  leader_is_clear: boolean | null;
  options: SurveyInferenceOption[];
}

export interface SurveyInferenceVariableTarget {
  field: string;
  label?: string;
  targets: Record<string, number>;
}

export interface SurveyInferenceConfig {
  universe: number | null;
  universe_label: string | null;
  confidence: number;
  variables: SurveyInferenceVariableTarget[];
  exclude_flagged: boolean;
}

export interface SurveyInferenceComposition {
  category: string;
  key: string;
  count: number;
  share: number;
}

export interface SurveyInference {
  contract_version: string;
  /** Who answered, by sex (genero), age (rango_etario) and neighbourhood (barrio). */
  composition?: Record<string, SurveyInferenceComposition[]>;
  design: SurveyInferenceDesign;
  inference_authorized: boolean;
  sample: {
    responses: number;
    used: number;
    excluded: number;
    effective_n: number;
    design_effect: number | null;
    margin_of_error: number | null;
    confidence: number;
  };
  weighting: {
    applied: boolean;
    converged: boolean;
    trimmed: number;
    variables: Array<{
      field: string;
      missing: number;
      empty_categories: string[];
      categories: Array<{ category: string; target: number; sample: number; weighted: number; count: number }>;
    }>;
  };
  quality: {
    responses: number;
    flagged: number;
    flagged_share: number;
    score: number | null;
    reasons: Record<string, number>;
    reason_labels: Record<string, string>;
  };
  results: SurveyInferenceQuestion[];
  technical_sheet: { lines: Array<{ label: string; value: string }>; note: string; margin_of_error: number | null };
  config: SurveyInferenceConfig;
}

export const getSurveyInference = (
  id: number,
  options?: ApiFetchOptions,
  params?: { data_mode?: 'real' | 'synthetic' },
): Promise<SurveyInference> => callAdminSurveyEndpoint(`${id}/analytics/inference${buildQueryString(params)}`, options);

export interface SurveyWaves {
  contract_version: string;
  certified: boolean;
  matched_questions: number;
  current: { id: number; title: string; responses: number };
  previous: { id: number; title: string; responses: number };
  questions: Array<{
    question: string;
    current_n: number;
    previous_n: number;
    options: Array<{ label: string | null; current: number; previous: number; change: number; significant: boolean | null }>;
  }>;
}

export const getSurveyWaves = (
  id: number,
  previousId: number,
  options?: ApiFetchOptions,
  params?: { data_mode?: 'real' | 'synthetic' },
): Promise<SurveyWaves> =>
  callAdminSurveyEndpoint(`${id}/analytics/inference/waves${buildQueryString({ con: previousId, ...(params ?? {}) })}`, options);

export interface SurveyShowcaseCatalog {
  available: boolean;
  count: number;
  kinds: Array<{ kind: string; label: string; summary: string }>;
}

export interface SurveyShowcaseCreated {
  survey_id: number;
  kind: string;
  title: string;
  responses: number;
  data_mode: 'synthetic';
}

export const getSurveyShowcases = (options?: ApiFetchOptions): Promise<SurveyShowcaseCatalog> =>
  callAdminSurveyEndpoint('demos', options);

export const pulseSurveyShowcase = (
  id: number,
  count: number,
  options?: ApiFetchOptions,
): Promise<{ survey_id: number; added: number }> =>
  callAdminSurveyEndpoint(`demos/${id}/pulso`, { method: 'POST', body: { count }, ...options });

export const createSurveyShowcase = (kind: string, options?: ApiFetchOptions): Promise<SurveyShowcaseCreated> =>
  callAdminSurveyEndpoint('demos', { method: 'POST', body: { kind }, ...options });

export const saveSurveyInferenceConfig = (
  id: number,
  config: SurveyInferenceConfig,
  options?: ApiFetchOptions,
): Promise<{ config: SurveyInferenceConfig }> =>
  callAdminSurveyEndpoint(`${id}/analytics/inference/config`, { method: 'PUT', body: config, ...options });
