import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { knowledgeEndpoint, type KnowledgeWorkspace } from './institutionalAssistantContract';

import {H3} from './niveles';
type Entry = { at: string | null; operation: string; label: string; version: string | null; topic_count: number;
  topics: Array<{ id: string; title: string | null }>; current: boolean; by: string | null };
type HistoryUi = { title: string; intro: string; empty: string; current: string; topics_one: string; topics_many: string;
  more: string; removed: string; by: string; show: string; failed: string };
export type KnowledgeHistoryData = { entries: Entry[]; ui: HistoryUi };

const text = (value: unknown, limit = 300): value is string => typeof value === 'string' && value.length > 0 && value.length <= limit;
const UI_KEYS = ['title', 'intro', 'empty', 'current', 'topics_one', 'topics_many', 'more', 'removed', 'by', 'show', 'failed'] as const;

/** Accept only the history of this exact organization, in the shape the panel knows how to show. */
export function parseKnowledgeHistory(value: unknown, workspace: KnowledgeWorkspace): KnowledgeHistoryData {
  const data = value as { contract_version?: unknown; tenant?: { id?: unknown; slug?: unknown }; entries?: unknown; ui?: Record<string, unknown> } | null;
  if (!data || data.contract_version !== 'chatboc.institutional_history.v1' || data.tenant?.id !== workspace.tenant.id || data.tenant?.slug !== workspace.tenant.slug
    || !Array.isArray(data.entries) || data.entries.length > 50 || !data.ui || !UI_KEYS.every((key) => text(data.ui?.[key]))) throw new Error('knowledge_history_invalid');
  const entries = (data.entries as Array<Record<string, unknown>>).map((entry) => {
    if (!entry || !text(entry.operation, 20) || !text(entry.label, 120) || !Array.isArray(entry.topics) || entry.topics.length > 50
      || !Number.isSafeInteger(entry.topic_count) || (entry.at !== null && !text(entry.at, 40)) || (entry.version !== null && !text(entry.version, 60))
      || (entry.by !== null && !text(entry.by, 40)) || typeof entry.current !== 'boolean') throw new Error('knowledge_history_invalid');
    const topics = (entry.topics as Array<Record<string, unknown>>).map((topic) => {
      if (!topic || !text(topic.id, 120) || (topic.title !== null && !text(topic.title, 250))) throw new Error('knowledge_history_invalid');
      return { id: topic.id, title: topic.title as string | null };
    });
    return { at: entry.at as string | null, operation: entry.operation, label: entry.label, version: entry.version as string | null,
      topic_count: entry.topic_count as number, topics, current: entry.current, by: entry.by as string | null };
  });
  return { entries, ui: Object.fromEntries(UI_KEYS.map((key) => [key, data.ui?.[key] as string])) as HistoryUi };
}

export async function loadKnowledgeHistory(workspace: KnowledgeWorkspace, signal?: AbortSignal) {
  return parseKnowledgeHistory(await apiFetch(`${knowledgeEndpoint(workspace.tenant.slug, 'admin')}/history`, {
    tenantSlug: workspace.tenant.slug, method: 'GET', cache: 'no-store', singleAttempt: true, omitEntityToken: true, omitChatSessionId: true,
    isWidgetRequest: false, persistTenantSlug: false, ...(signal ? { signal } : {}) }), workspace);
}

const when = (stamp: string | null) => {
  const date = stamp ? new Date(stamp) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString('es-AR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
};

/**
 * What changed in the answers and when, for the organization's own team. Opened on request: it reads
 * the trail every change already leaves and shows one line per change, newest first.
 */
export default function KnowledgeHistory({ workspace }: { workspace: KnowledgeWorkspace }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<KnowledgeHistoryData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const control = new AbortController();
    setFailed(false);
    loadKnowledgeHistory(workspace, control.signal).then(setData).catch(() => { if (!control.signal.aborted) setFailed(true); });
    return () => control.abort();
  }, [open, workspace]);

  const ui = data?.ui;
  return <section className="mt-4 rounded-xl border border-border bg-card p-4" aria-labelledby="knowledge-history-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <H3 id="knowledge-history-title" className="text-base font-semibold">{ui?.title ?? 'Historial de cambios'}</H3>
        <p className="text-sm text-muted-foreground">{ui?.intro ?? 'Qué se cambió en las respuestas y cuándo.'}</p>
      </div>
      <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-4 text-sm font-semibold hover:bg-muted" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <History className="h-4 w-4" aria-hidden="true" />{open ? 'Cerrar' : 'Ver el historial'}</button>
    </div>
    {open && <div className="mt-4" aria-live="polite">
      {failed ? <p role="alert" className="text-sm text-destructive">{ui?.failed ?? 'No se pudo cargar el historial.'}</p>
        : !data ? <p className="text-sm text-muted-foreground">Cargando…</p>
        : !data.entries.length ? <p className="text-sm text-muted-foreground">{data.ui.empty}</p>
        : <ol className="grid gap-3 border-l-2 border-border pl-4">
          {data.entries.map((entry, index) => <li key={`${entry.at}:${index}`} className="relative">
            <span className={`absolute -left-[1.4rem] top-1.5 h-3 w-3 rounded-full border-2 border-card ${entry.current ? 'bg-primary' : 'bg-muted-foreground/50'}`} aria-hidden="true" />
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span className="font-semibold">{entry.label}</span>
              {entry.version ? <span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium">{entry.version}</span> : null}
              {entry.current ? <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{data.ui.current}</span> : null}
            </p>
            <p className="text-sm text-muted-foreground">
              <time dateTime={entry.at ?? undefined}>{when(entry.at)}</time>
              {entry.by ? ` · ${data.ui.by.replace('{name}', entry.by)}` : ''}
              {entry.topic_count ? ` · ${entry.topic_count === 1 ? data.ui.topics_one : data.ui.topics_many.replace('{n}', String(entry.topic_count))}` : ''}
            </p>
            {entry.topics.length ? <details className="mt-1 text-sm">
              <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">{data.ui.show}</summary>
              <ul className="mt-1 list-disc pl-5">
                {entry.topics.map((topic) => <li key={topic.id}>{topic.title ?? <span className="text-muted-foreground">{data.ui.removed} (<code>{topic.id}</code>)</span>}</li>)}
                {entry.topic_count > entry.topics.length ? <li className="list-none text-muted-foreground">{data.ui.more.replace('{n}', String(entry.topic_count - entry.topics.length))}</li> : null}
              </ul>
            </details> : null}
          </li>)}
        </ol>}
    </div>}
  </section>;
}
