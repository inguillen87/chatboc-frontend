import { useEffect, useId, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { knowledgeEndpoint, type KnowledgeWorkspace } from './institutionalAssistantContract';

import {H3} from './niveles';
type Template = { name: string; language: string; category: string; body: string; footer: string; quick_reply: string; example: string[] };
export type AnnouncementsOverview = { organization: string; audience: number; signup_offered: boolean; sending: { available: boolean; blocked: string | null };
  limits: { notice: number }; template: Template; ui: Record<string, string> };

const text = (value: unknown, limit = 600): value is string => typeof value === 'string' && value.length > 0 && value.length <= limit;

/** Accept only the notices of this exact organization, in the shape the panel knows how to show. */
export function parseAnnouncements(value: unknown, workspace: KnowledgeWorkspace): AnnouncementsOverview {
  const data = value as Record<string, unknown> | null;
  const tenant = data?.tenant as { id?: unknown; slug?: unknown } | undefined;
  const template = data?.template as Record<string, unknown> | undefined;
  const sending = data?.sending as { available?: unknown; blocked?: unknown } | undefined;
  const limits = data?.limits as { notice?: unknown } | undefined;
  if (!data || data.contract_version !== 'chatboc.institutional_announcements.v1' || tenant?.id !== workspace.tenant.id || tenant?.slug !== workspace.tenant.slug
    || !text(data.organization, 60) || !Number.isSafeInteger(data.audience) || (data.audience as number) < 0 || typeof data.signup_offered !== 'boolean'
    || !sending || typeof sending.available !== 'boolean' || (sending.blocked !== null && !text(sending.blocked, 40))
    || !limits || !Number.isSafeInteger(limits.notice) || (limits.notice as number) < 50 || (limits.notice as number) > 1000
    || !template || !['name', 'language', 'category', 'body', 'footer', 'quick_reply'].every((key) => text(template[key]))
    || !Array.isArray(template.example) || template.example.length !== 2 || !template.example.every((item) => text(item, 300))
    || !(template.body as string).includes('{{1}}') || !(template.body as string).includes('{{2}}')
    || !data.ui || typeof data.ui !== 'object') throw new Error('announcements_invalid');
  const ui = Object.fromEntries(Object.entries(data.ui as Record<string, unknown>).filter((entry): entry is [string, string] => text(entry[1], 300)));
  return { organization: data.organization, audience: data.audience as number, signup_offered: data.signup_offered,
    sending: { available: sending.available, blocked: (sending.blocked as string | null) }, limits: { notice: limits.notice as number },
    template: template as unknown as Template, ui };
}

/** The same rules the server applies: what a template variable cannot carry. */
export function noticeProblems(notice: string, limit: number): Array<'too_long' | 'line_breaks' | 'spaces'> {
  const problems: Array<'too_long' | 'line_breaks' | 'spaces'> = [];
  if (notice.trim().length > limit) problems.push('too_long');
  if (/[\r\n\t]/.test(notice.trim())) problems.push('line_breaks');
  if (/ {4,}/.test(notice)) problems.push('spaces');
  return problems;
}

export async function loadAnnouncements(workspace: KnowledgeWorkspace, signal?: AbortSignal) {
  return parseAnnouncements(await apiFetch(`${knowledgeEndpoint(workspace.tenant.slug, 'admin')}/announcements`, {
    tenantSlug: workspace.tenant.slug, method: 'GET', cache: 'no-store', singleAttempt: true, omitEntityToken: true, omitChatSessionId: true,
    isWidgetRequest: false, persistTenantSlug: false, ...(signal ? { signal } : {}) }), workspace);
}

/**
 * Notices by WhatsApp to the people who asked for them. The team sees how many are waiting, writes a
 * notice and reads it exactly as it will arrive, and gets the template to ask Meta for. Sending stays
 * off until that template is approved in the organization's own WhatsApp account.
 */
export default function KnowledgeAnnouncements({ workspace }: { workspace: KnowledgeWorkspace }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<AnnouncementsOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const id = useId();

  useEffect(() => {
    if (!open) return undefined;
    const control = new AbortController();
    setFailed(false);
    loadAnnouncements(workspace, control.signal).then(setData).catch(() => { if (!control.signal.aborted) setFailed(true); });
    return () => control.abort();
  }, [open, workspace]);

  const ui = (key: string, fallback: string) => data?.ui[key] ?? fallback;
  const limit = data?.limits.notice ?? 550;
  const problems = noticeProblems(notice, limit);
  const shown = notice.trim() || data?.template.example[1] || '';
  const [before, after] = data ? data.template.body.replace('{{1}}', data.organization).split('{{2}}') : ['', ''];
  const forMeta = data ? `${data.template.body}\n\n${data.template.footer}\n\n[${data.template.quick_reply}]` : '';
  const copy = async () => {
    try { await navigator.clipboard.writeText(forMeta); setCopied(true); } catch { setCopied(false); }
  };
  const audience = !data ? '' : data.audience === 0 ? ui('audience_none', 'Todavía nadie pidió avisos.')
    : data.audience === 1 ? ui('audience_one', '1 persona pidió recibir avisos.')
    : ui('audience_many', '{n} personas pidieron recibir avisos.').replace('{n}', data.audience.toLocaleString('es-AR'));

  return <section className="mt-4 rounded-xl border border-border bg-card p-4" aria-labelledby={`${id}-title`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <H3 id={`${id}-title`} className="text-base font-semibold">{ui('title', 'Avisos por WhatsApp')}</H3>
        <p className="text-sm text-muted-foreground">{ui('intro', 'Para avisar un cambio de horario, una fecha o un trámite nuevo a quienes pidieron recibir avisos.')}</p>
      </div>
      <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-4 text-sm font-semibold hover:bg-muted" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Megaphone className="h-4 w-4" aria-hidden="true" />{open ? ui('hide', 'Cerrar') : ui('show', 'Ver avisos')}</button>
    </div>
    {open && <div className="mt-4 grid gap-4">
      {failed ? <p role="alert" className="text-sm text-destructive">{ui('unavailable', 'No se pudo consultar el estado de los avisos.')}</p>
        : !data ? <p className="text-sm text-muted-foreground">Consultando…</p> : <>
        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <p className="text-lg font-semibold">{audience}</p>
          <p className="text-sm text-muted-foreground">{data.signup_offered ? ui('signup_on', 'Se anotan escribiendo ALTA y se dan de baja con BAJA.') : ui('signup_off', 'La invitación a anotarse todavía no está activada.')}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="grid content-start gap-2">
            <label htmlFor={`${id}-notice`} className="text-sm font-medium">{ui('write', 'Escribí el aviso')}</label>
            <textarea id={`${id}-notice`} className="min-h-32 w-full rounded-md border border-border bg-background px-3 py-2 text-sm" value={notice}
              aria-describedby={`${id}-help ${id}-count`} aria-invalid={problems.length > 0} onChange={(event) => setNotice(event.target.value)} />
            <p id={`${id}-help`} className="text-sm text-muted-foreground">{ui('write_help', 'Un solo párrafo, sin saltos de línea, de hasta {max} caracteres.').replace('{max}', String(limit))}</p>
            <p id={`${id}-count`} className={`text-sm ${problems.includes('too_long') ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}>{ui('counter', '{n} de {max}').replace('{n}', String(notice.trim().length)).replace('{max}', String(limit))}</p>
            {problems.length > 0 && <ul role="alert" className="grid gap-1 text-sm text-destructive">
              {problems.map((problem) => <li key={problem}>{ui(problem, problem).replace('{max}', String(limit))}</li>)}</ul>}
            <button type="button" className="inline-flex min-h-11 w-fit items-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground opacity-60" aria-disabled="true" aria-describedby={`${id}-blocked`} onClick={(event) => event.preventDefault()}>{ui('send', 'Enviar el aviso')}</button>
            <p id={`${id}-blocked`} className="text-sm text-muted-foreground">{ui('sending_blocked', 'El envío se activa cuando la plantilla esté aprobada en la cuenta de WhatsApp del organismo.')}</p>
          </div>
          <div className="grid content-start gap-2">
            <p className="text-sm font-medium">{ui('preview', 'Así lo recibe la persona')}</p>
            {/* The message as WhatsApp shows it: the organization, the notice, how to leave. */}
            <div className="rounded-2xl rounded-tl-sm border border-border bg-background p-3 shadow-sm" role="group" aria-label={ui('preview', 'Así lo recibe la persona')}>
              <p className="whitespace-pre-wrap text-sm">{before}<span className={notice.trim() ? 'font-medium' : 'text-muted-foreground'}>{shown}</span>{after}</p>
              <p className="mt-2 text-xs text-muted-foreground">{data.template.footer}</p>
              <p className="mt-3 border-t border-border pt-2 text-center text-sm font-semibold" aria-hidden="true">{data.template.quick_reply}</p>
            </div>
          </div>
        </div>
        <details className="rounded-lg border border-border p-3">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold">{ui('template_title', 'Plantilla para pedirle a Meta')}</summary>
          <p className="mt-1 text-sm text-muted-foreground">{ui('template_help', 'Meta aprueba este texto una sola vez en la cuenta de WhatsApp del organismo.')}</p>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Nombre</dt><dd><code>{data.template.name}</code></dd>
            <dt className="text-muted-foreground">Idioma</dt><dd><code>{data.template.language}</code></dd>
          </dl>
          <p className="mt-1 text-sm text-muted-foreground">{ui('category_note', 'Categoría propuesta: marketing. Meta puede cambiarla cuando revisa la plantilla.')}</p>
          <pre className="mt-2 whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-sm">{forMeta}</pre>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button type="button" className="inline-flex min-h-11 items-center rounded-md border border-border px-4 text-sm font-semibold hover:bg-muted" onClick={() => void copy()}>{ui('copy', 'Copiar el texto de la plantilla')}</button>
            <span role="status" className="text-sm">{copied ? ui('copied', 'Texto copiado.') : ''}</span>
          </div>
        </details>
      </>}
    </div>}
  </section>;
}
