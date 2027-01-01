import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, MessageCircle, RefreshCw, AlertTriangle } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { knowledgeEndpoint, type KnowledgeWorkspace } from './institutionalAssistantContract';

import {H3} from './niveles';
type AccountState = 'published' | 'outdated' | 'failed' | 'none';
type Account = { ref: string; tail: string; state: AccountState; published_at: string | null; can_publish: boolean; blocked: string | null; problem: string | null };
export type WhatsAppFormStatus = { form: { cities: string[]; topics: string[] } | null; accounts: Account[]; blocked?: string; ui: Record<string, string> };

const text = (value: unknown, limit = 400): value is string => typeof value === 'string' && value.length > 0 && value.length <= limit;
const titles = (value: unknown): value is string[] => Array.isArray(value) && value.length <= 30 && value.every((item) => text(item, 60));
const STATES: AccountState[] = ['published', 'outdated', 'failed', 'none'];

/** Accept only the form of this exact organization, in the shape the panel knows how to show. */
export function parseWhatsAppFormStatus(value: unknown, workspace: KnowledgeWorkspace): WhatsAppFormStatus {
  const data = value as { contract_version?: unknown; tenant?: { id?: unknown; slug?: unknown }; form?: unknown; accounts?: unknown; blocked?: unknown; ui?: unknown } | null;
  const form = data?.form as { cities?: unknown; topics?: unknown } | null | undefined;
  if (!data || data.contract_version !== 'chatboc.institutional_flow_publication.v1' || data.tenant?.id !== workspace.tenant.id || data.tenant?.slug !== workspace.tenant.slug
    || !Array.isArray(data.accounts) || data.accounts.length > 10 || !data.ui || typeof data.ui !== 'object'
    || (form !== null && (!form || !titles(form.cities) || !titles(form.topics)))
    || (data.blocked !== undefined && !text(data.blocked, 40))) throw new Error('whatsapp_form_invalid');
  const accounts = (data.accounts as Array<Record<string, unknown>>).map((account) => {
    if (!account || typeof account.ref !== 'string' || !/^[0-9a-f]{16}$/.test(account.ref) || typeof account.tail !== 'string' || !/^\d{1,4}$/.test(account.tail)
      || !STATES.includes(account.state as AccountState) || typeof account.can_publish !== 'boolean'
      || (account.published_at !== null && !text(account.published_at, 40)) || (account.blocked !== null && !text(account.blocked, 40))
      || (account.problem !== null && !text(account.problem, 300))) throw new Error('whatsapp_form_invalid');
    return account as unknown as Account;
  });
  const ui = Object.fromEntries(Object.entries(data.ui as Record<string, unknown>).filter((entry): entry is [string, string] => text(entry[1], 300)));
  return { form: form ? { cities: form.cities as string[], topics: form.topics as string[] } : null, accounts, ...(text(data.blocked, 40) ? { blocked: data.blocked } : {}), ui };
}

const request = { singleAttempt: true, omitEntityToken: true, omitChatSessionId: true, isWidgetRequest: false, persistTenantSlug: false } as const;
export async function loadWhatsAppFormStatus(workspace: KnowledgeWorkspace, signal?: AbortSignal) {
  return parseWhatsAppFormStatus(await apiFetch(`${knowledgeEndpoint(workspace.tenant.slug, 'admin')}/whatsapp-flow/status`, {
    ...request, tenantSlug: workspace.tenant.slug, method: 'GET', cache: 'no-store', ...(signal ? { signal } : {}) }), workspace);
}
export async function publishWhatsAppForm(workspace: KnowledgeWorkspace, account: string) {
  await apiFetch(`${knowledgeEndpoint(workspace.tenant.slug, 'admin')}/whatsapp-flow/publish`, {
    ...request, tenantSlug: workspace.tenant.slug, method: 'POST', headers: { 'X-Chatboc-Knowledge': '1' }, body: { account } });
}

const when = (stamp: string | null) => {
  const date = stamp ? new Date(stamp) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
};
const tone: Record<AccountState, string> = {
  published: 'border-emerald-600/40 bg-emerald-600/10', outdated: 'border-amber-500/50 bg-amber-500/10',
  failed: 'border-destructive/50 bg-destructive/10', none: 'border-border bg-muted/40' };

/**
 * The WhatsApp form «Encontrá tu trámite», as people will see it, and one step to publish it in the
 * organization's own WhatsApp account. Publishing in Meta cannot be undone, so the step asks twice.
 */
export default function KnowledgeWhatsAppForm({ workspace }: { workspace: KnowledgeWorkspace }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<WhatsAppFormStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'done' | 'refused'; text: string } | null>(null);

  const load = useCallback((signal?: AbortSignal) => {
    setFailed(false);
    return loadWhatsAppFormStatus(workspace, signal).then(setData).catch(() => { if (!signal?.aborted) setFailed(true); });
  }, [workspace]);
  useEffect(() => {
    if (!open) return undefined;
    const control = new AbortController();
    void load(control.signal);
    return () => control.abort();
  }, [open, load]);

  const ui = (key: string, fallback: string) => data?.ui[key] ?? fallback;
  const publish = async (account: Account) => {
    setBusy(account.ref); setAsking(null); setNotice(null);
    try {
      await publishWhatsAppForm(workspace, account.ref);
      setNotice({ kind: 'done', text: ui('published_now', 'Listo: el formulario quedó publicado.') });
    } catch {
      setNotice({ kind: 'refused', text: ui('failed', 'Meta no aceptó la publicación. No cambió nada en WhatsApp.') });
    } finally {
      await load(); setBusy(null);
    }
  };
  const blocked = data?.blocked === 'not_published' ? ui('blocked_not_published', 'Primero publicá la base de conocimiento.')
    : data?.blocked === 'no_accounts' ? ui('no_accounts', 'Esta organización todavía no tiene un número de WhatsApp conectado.') : '';

  return <section className="mt-4 rounded-xl border border-border bg-card p-4" aria-labelledby="knowledge-whatsapp-form-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <H3 id="knowledge-whatsapp-form-title" className="text-base font-semibold">{ui('title', 'Formulario de WhatsApp «Encontrá tu trámite»')}</H3>
        <p className="text-sm text-muted-foreground">{ui('intro', 'Un formulario dentro de WhatsApp para elegir ciudad y tema de una vez.')}</p>
      </div>
      <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-4 text-sm font-semibold hover:bg-muted" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <MessageCircle className="h-4 w-4" aria-hidden="true" />{open ? 'Cerrar' : 'Ver el formulario'}</button>
    </div>
    {open && <div className="mt-4 grid gap-4" aria-live="polite">
      {failed ? <p role="alert" className="text-sm text-destructive">{ui('unavailable', 'No se pudo consultar el estado del formulario.')}</p>
        : !data ? <p className="text-sm text-muted-foreground">Consultando…</p> : <>
        {data.form && <div className="grid gap-4 md:grid-cols-[minmax(0,18rem)_1fr]">
          {/* As a person sees it in WhatsApp: one screen, the city and the topic. */}
          <div className="rounded-2xl border border-border bg-background p-4 shadow-sm" role="group" aria-label="Así se ve en WhatsApp">
            <p className="text-base font-semibold">Encontrá tu trámite</p>
            {data.form.cities.length > 0 && <>
              <p className="mt-3 text-sm font-medium">{ui('asks_city', 'Pregunta la ciudad')}</p>
              <ul className="mt-1 grid gap-1">{data.form.cities.map((city) => <li key={city} className="flex items-center gap-2 text-sm"><span className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-muted-foreground/60" aria-hidden="true" />{city}</li>)}</ul>
            </>}
            <p className="mt-3 text-sm font-medium">{ui('asks_topic', 'Pregunta el tema')}</p>
            <ul className="mt-1 grid gap-1">{data.form.topics.map((topic) => <li key={topic} className="flex items-center gap-2 text-sm"><span className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-muted-foreground/60" aria-hidden="true" />{topic}</li>)}</ul>
            <p className="mt-4 rounded-full bg-emerald-700 px-4 py-2 text-center text-sm font-semibold text-white" aria-hidden="true">Ver la información</p>
          </div>
          <div className="grid content-start gap-3">
            {blocked && <p className="rounded-md border border-border bg-muted/40 p-3 text-sm">{blocked}</p>}
            {data.accounts.map((account) => {
              const label = ui('account', 'Cuenta de WhatsApp terminada en {tail}').replace('{tail}', account.tail);
              return <div key={account.ref} className={`rounded-lg border p-3 ${tone[account.state]}`}>
                <p className="text-sm font-semibold">{label}</p>
                <p className="mt-1 flex items-start gap-2 text-sm">
                  {account.state === 'published' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : account.state === 'none' ? null : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
                  <span>{ui(`state_${account.state}`, account.state)}{account.state === 'published' && when(account.published_at) ? ` · ${when(account.published_at)}` : ''}</span>
                </p>
                {account.problem && <p className="mt-1 text-sm">{ui('failed_detail', 'Meta respondió: {detail}').replace('{detail}', account.problem)}</p>}
                {account.blocked === 'permission' && account.state !== 'published' && <p className="mt-2 text-sm text-muted-foreground">{ui('blocked_permission', 'Falta el permiso del servidor para administrar formularios en esa cuenta de Meta.')}</p>}
                {account.can_publish && asking !== account.ref && <button type="button" className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60" disabled={busy !== null} onClick={() => setAsking(account.ref)}>
                  {busy === account.ref ? <RefreshCw className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
                  {busy === account.ref ? 'Publicando…' : ui(account.state === 'outdated' ? 'publish_again' : 'publish', 'Publicar en WhatsApp')}</button>}
                {asking === account.ref && <div className="mt-3 rounded-md border border-border bg-background p-3" role="group" aria-label={label}>
                  <p className="text-sm font-medium">{ui('confirm', 'Publicar un formulario en Meta no se puede deshacer. ¿Publicarlo en esta cuenta?')}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground" onClick={() => void publish(account)}>Sí, publicar</button>
                    <button type="button" className="inline-flex min-h-11 items-center rounded-md border border-border px-4 text-sm font-semibold hover:bg-muted" onClick={() => setAsking(null)}>Cancelar</button>
                  </div>
                </div>}
              </div>;
            })}
            {notice && <p role={notice.kind === 'refused' ? 'alert' : 'status'} className={`text-sm font-medium ${notice.kind === 'refused' ? 'text-destructive' : ''}`}>{notice.text}</p>}
          </div>
        </div>}
        {!data.form && blocked && <p className="rounded-md border border-border bg-muted/40 p-3 text-sm">{blocked}</p>}
      </>}
    </div>}
  </section>;
}
