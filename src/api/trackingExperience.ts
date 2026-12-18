import { apiFetch } from "@/utils/api";

export type TrackingKind = "claim" | "order";
export type TrackingRecord = Record<string, any>;

export interface TrackingExperienceQuery {
  kind: TrackingKind;
  code: string;
  pin?: string | null;
  token?: string | null;
  tenantSlug?: string | null;
}

export interface TrackingExperienceResponse extends TrackingRecord {
  contract_version?: string;
  request_id?: string;
  kind?: TrackingKind | string;
  code?: string;
  status?: string | TrackingRecord;
  timeline?: TrackingRecord[];
  milestones?: string[] | TrackingRecord[];
  map?: TrackingRecord;
  render_contract?: TrackingRecord;
  actions?: TrackingRecord[];
  support?: TrackingRecord;
}

export async function fetchTrackingExperience({
  kind,
  code,
  pin,
  token,
  tenantSlug,
}: TrackingExperienceQuery): Promise<TrackingExperienceResponse> {
  const params = new URLSearchParams();
  params.set("kind", kind);
  params.set("code", code);
  if (tenantSlug) params.set("tenant_slug", tenantSlug);

  const headers: Record<string, string> = {};
  if (tenantSlug) headers["X-Tenant-Slug"] = tenantSlug;
  if (token) headers["X-Tracking-Token"] = token;

  return apiFetch<TrackingExperienceResponse>(
    `/api/public/tracking/experience?${params.toString()}`,
    {
      skipAuth: true,
      omitCredentials: true,
      isWidgetRequest: true,
      omitEntityToken: true,
      omitChatSessionId: true,
      omitTenant: true,
      suppressPanel401Redirect: true,
      headers: Object.keys(headers).length ? headers : undefined,
      pin: pin || null,
    },
  );
}

export async function sendTrackingSupportMessage({
  endpoint,
  pin,
  message,
  code,
}: {
  endpoint: string;
  pin?: string | null;
  message: string;
  code?: string | null;
}): Promise<TrackingRecord> {
  const normalizedCode = (code || "").replace(/^(M|S)-/i, "");
  const isLegacyClaimEndpoint = endpoint.includes("/tracking/api/send-claim-message");
  return apiFetch<TrackingRecord>(endpoint, {
    method: "POST",
    body: isLegacyClaimEndpoint
      ? { nro_ticket: normalizedCode, mensaje: message, comentario: message }
      : { comentario: message, mensaje: message, texto: message },
    skipAuth: true,
    omitCredentials: true,
    isWidgetRequest: true,
    omitEntityToken: true,
    omitChatSessionId: true,
    omitTenant: true,
    suppressPanel401Redirect: true,
    pin: pin || null,
  });
}

/** One rating (1 to 5) for a finished claim. The PIN travels as a header, never in the body or the URL. */
export async function sendClaimSatisfaction({
  endpoint,
  pin,
  rating,
}: {
  endpoint: string;
  pin: string;
  rating: number;
}): Promise<TrackingRecord> {
  if (!/^\/api\/public\/tracking\/claims\/\d{1,10}\/satisfaction$/.test(endpoint)) throw new Error("satisfaction_endpoint_invalid");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error("satisfaction_rating_invalid");
  return apiFetch<TrackingRecord>(endpoint, {
    method: "POST",
    body: { rating },
    skipAuth: true,
    omitCredentials: true,
    isWidgetRequest: true,
    omitEntityToken: true,
    omitChatSessionId: true,
    omitTenant: true,
    suppressPanel401Redirect: true,
    singleAttempt: true,
    pin,
  });
}

/** Cancels an open claim for whoever holds its PIN. Nothing but the PIN travels. */
export async function cancelClaim({ endpoint, pin }: { endpoint: string; pin: string }): Promise<TrackingRecord> {
  if (!/^\/api\/public\/tracking\/claims\/\d{1,10}\/cancel$/.test(endpoint)) throw new Error("cancel_endpoint_invalid");
  return apiFetch<TrackingRecord>(endpoint, {
    method: "POST",
    body: {},
    skipAuth: true,
    omitCredentials: true,
    isWidgetRequest: true,
    omitEntityToken: true,
    omitChatSessionId: true,
    omitTenant: true,
    suppressPanel401Redirect: true,
    singleAttempt: true,
    pin,
  });
}
