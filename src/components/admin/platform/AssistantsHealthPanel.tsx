import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/utils/api';

type Alert = { level: 'high' | 'medium'; text: string };
export type AssistantHealth = { slug: string; name: string; active: boolean; visibility: 'public' | 'private' | null; version: string; topics: number;
  activity: number; unanswered: number; resolution: number | null; changed: string | null; pending_review: number; alerts: Alert[]; level: 'high' | 'medium' | 'ok';
  /** What the language models consumed for this assistant; a cost only when the operator configured prices. */
  ai?: { days: number; calls: number; input_tokens: number; output_tokens: number; models: string[]; cost_usd: number | null } | null };
export type FleetHealth = { generated: string; with_alerts: number; items: AssistantHealth[]; ui: Record<string, string> };

const text = (value: unknown, limit = 300): value is string => typeof value === 'string' && value.length <= limit;
const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

/** Accept only the shape this screen knows how to show. */
export function parseFleetHealth(value: unknown): FleetHealth {
  const data = value as Record<string, unknown> | null;
  if (!data || data.contract_version !== 'chatboc.institutional_fleet.v1' || !text(data.generated, 40) || !count(data.with_alerts) || !Array.isArray(data.items) || data.items.length > 200
    || !data.ui || typeof data.ui !== 'object' || !data.items.every((raw) => {
      const item = raw as AssistantHealth | null;
      return Boolean(item) && /^[a-z0-9][a-z0-9-]{0,120}$/.test(String(item!.slug)) && text(item!.name, 120) && item!.name.length > 0 && typeof item!.active === 'boolean'
        && (item!.visibility === null || ['public', 'private'].includes(item!.visibility)) && text(item!.version, 60) && count(item!.topics) && count(item!.activity) && count(item!.unanswered)
        && (item!.resolution === null || (count(item!.resolution) && item!.resolution <= 100)) && (item!.changed === null || text(item!.changed, 40)) && count(item!.pending_review)
        && ['high', 'medium', 'ok'].includes(item!.level) && Array.isArray(item!.alerts) && item!.alerts.length <= 12
        && (item!.ai == null || (count(item!.ai.days) && count(item!.ai.calls) && count(item!.ai.input_tokens) && count(item!.ai.output_tokens)
          && Array.isArray(item!.ai.models) && item!.ai.models.length <= 4 && item!.ai.models.every((model) => text(model, 60))
          && (item!.ai.cost_usd === null || (typeof item!.ai.cost_usd === 'number' && item!.ai.cost_usd >= 0 && item!.ai.cost_usd < 1_000_000))))
        && item!.alerts.every((alert) => alert && ['high', 'medium'].includes(alert.level) && text(alert.text, 200) && alert.text.length > 0);
    })) throw new Error('fleet_invalid');
  const ui = Object.fromEntries(Object.entries(data.ui as Record<string, unknown>).filter((entry): entry is [string, string] => text(entry[1]) && (entry[1] as string).length > 0));
  return { generated: data.generated, with_alerts: data.with_alerts, items: data.items as AssistantHealth[], ui };
}

export async function loadFleetHealth(signal?: AbortSignal) {
  return parseFleetHealth(await apiFetch('/api/admin/institutional-assistants/health', { omitTenant: true, omitEntityToken: true, omitChatSessionId: true,
    isWidgetRequest: false, singleAttempt: true, cache: 'no-store', ...(signal ? { signal } : {}) }));
}

const tone = { high: 'border-destructive/60 bg-destructive/10', medium: 'border-amber-500/60 bg-amber-500/15', ok: 'border-emerald-600/40 bg-emerald-600/10' } as const;

/**
 * Every institutional assistant of the platform on one screen: the ones that need attention first,
 * each with the facts behind its alerts and a way into its panel. Read-only, counts only.
 */
export default function AssistantsHealthPanel() {
  const [data, setData] = useState<FleetHealth | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = useCallback((signal?: AbortSignal) => {
    setLoading(true); setFailed(false);
    return loadFleetHealth(signal).then(setData).catch(() => { if (!signal?.aborted) setFailed(true); }).finally(() => { if (!signal?.aborted) setLoading(false); });
  }, []);
  useEffect(() => { const control = new AbortController(); void load(control.signal); return () => control.abort(); }, [load]);

  const ui = (key: string, fallback: string) => data?.ui[key] ?? fallback;
  const summary = !data ? '' : data.with_alerts === 0 ? ui('summary_ok', 'Sin alertas')
    : data.with_alerts === 1 ? ui('summary_one', '1 con alertas') : ui('summary_many', '{n} con alertas').replace('{n}', String(data.with_alerts));
  const level = (item: AssistantHealth) => item.level === 'high' ? ui('level_high', 'Atender ahora') : item.level === 'medium' ? ui('level_medium', 'Para revisar') : ui('level_ok', 'Todo en orden');
  const state = (item: AssistantHealth) => !item.active ? ui('state_inactive', 'Organización desactivada')
    : item.visibility === 'public' ? ui('state_public', 'Publicado') : ui('state_private', 'Sin publicar');

  const ai = (used: NonNullable<AssistantHealth['ai']>) => {
    if (!used.calls) return ui('ai_none', 'Todavía sin consumo medido.');
    const calls = used.calls === 1 ? ui('ai_calls_one', '1 llamada al modelo') : ui('ai_calls_many', '{n} llamadas al modelo').replace('{n}', used.calls.toLocaleString('es-AR'));
    const tokens = ui('ai_tokens', '{input} tokens de entrada y {output} de salida').replace('{input}', used.input_tokens.toLocaleString('es-AR')).replace('{output}', used.output_tokens.toLocaleString('es-AR'));
    const cost = used.cost_usd === null ? ui('ai_unpriced', 'Sin precio cargado para estimar el costo.')
      : ui('ai_cost', 'Costo estimado: USD {usd}').replace('{usd}', used.cost_usd.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: used.cost_usd < 1 ? 4 : 2 }));
    return `${calls} · ${tokens}${used.models.length ? ` (${used.models.join(', ')})` : ''}. ${cost}`;
  };

  return <section className="platform-panel" aria-labelledby="assistants-health-title" data-testid="assistants-health">
    <div className="platform-panel-heading"><div>
      <h2 id="assistants-health-title">{ui('title', 'Salud de los asistentes')}</h2>
      <p>{ui('intro', 'Cada asistente institucional de la plataforma, con lo que conviene mirar primero.')}{data ? ` ${summary}.` : ''}</p>
    </div><Button variant="outline" disabled={loading} onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />{ui('refresh', 'Actualizar')}</Button></div>
    <div className="platform-panel-body" aria-live="polite">
      {failed ? <p role="alert" className="text-sm text-destructive">{ui('unavailable', 'No se pudo consultar la salud de los asistentes.')}</p>
        : !data ? <p className="text-sm text-muted-foreground">Consultando…</p>
        : !data.items.length ? <p className="text-sm text-muted-foreground">{ui('empty', 'Todavía no hay asistentes institucionales cargados.')}</p>
        : <ul className="grid gap-3">{data.items.map((item) => <li key={item.slug} className={`rounded-xl border p-4 ${item.active ? 'border-border' : 'border-border opacity-70'}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold">{item.name}</h3>
              <p className="text-sm text-muted-foreground">{state(item)}{item.version ? ` · ${item.version}` : ''}</p>
            </div>
            <span className={`inline-flex min-h-8 items-center gap-2 rounded-full border px-3 text-sm font-semibold ${tone[item.level]}`}>
              {item.level === 'ok' ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : <AlertTriangle className="h-4 w-4" aria-hidden="true" />}{level(item)}</span>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-5">
            <div><dt className="text-muted-foreground">{ui('activity', 'Consultas en 7 días')}</dt><dd className="text-lg font-semibold tabular-nums">{item.activity.toLocaleString('es-AR')}</dd></div>
            <div><dt className="text-muted-foreground">{ui('resolution', 'Resueltas')}</dt><dd className="text-lg font-semibold tabular-nums">{item.resolution === null ? '—' : `${item.resolution} %`}</dd></div>
            <div><dt className="text-muted-foreground">{ui('unanswered', 'Sin respuesta')}</dt><dd className="text-lg font-semibold tabular-nums">{item.unanswered.toLocaleString('es-AR')}</dd></div>
            <div><dt className="text-muted-foreground">{ui('topics', 'Temas')}</dt><dd className="text-lg font-semibold tabular-nums">{item.topics.toLocaleString('es-AR')}</dd></div>
            <div><dt className="text-muted-foreground">{ui('changed', 'Último cambio')}</dt><dd className="font-medium">{item.changed ?? ui('never', 'Sin registro')}</dd></div>
          </dl>
          {item.ai ? <p className="mt-3 text-sm"><span className="font-semibold">{ui('ai', 'IA en 30 días')}: </span>{ai(item.ai)}</p> : null}
          {item.alerts.length ? <ul className="mt-3 grid gap-1 text-sm" aria-label={ui('alerts', 'Alertas')}>{item.alerts.map((alert) => <li key={alert.text} className="flex items-start gap-2">
            <span className={`mt-1.5 h-2 w-2 flex-none rounded-full ${alert.level === 'high' ? 'bg-destructive' : 'bg-amber-500'}`} aria-hidden="true" />
            <span>{alert.level === 'high' ? <strong>{alert.text}</strong> : alert.text}</span></li>)}</ul> : null}
          {item.active ? <Link className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4" to={`/admin/knowledge?tenant=${item.slug}`}>
            {ui('open_panel', 'Abrir su panel')}<span className="sr-only">: {item.name}</span></Link> : null}
        </li>)}</ul>}
    </div>
  </section>;
}
