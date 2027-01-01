import { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { knowledgeEndpoint, reviseWorkspace, type KnowledgeWorkspace } from './institutionalAssistantContract';

import {H3,H4,H5} from './niveles';
type Topic = { id: string; title: string };
type Value = { value: string; topics: Topic[]; more_topics: number };
export type ReviewFinding = { id: string; kind: string; about: string | null; values: Value[] };
type DueLink = { id: string; label: string | null; url: string | null; state: 'expired' | 'soon'; days: number; date: string; topics: Topic[]; more_topics: number };
type Stale = { id: string; title: string; date: string };
export type ReviewData = { pending: number; checked: { topics: number; links: number }; findings: ReviewFinding[]; accepted: ReviewFinding[];
  links: DueLink[]; stale: Stale[]; stale_count: number; ui: Record<string, string> };

const text = (value: unknown, limit = 400): value is string => typeof value === 'string' && value.length > 0 && value.length <= limit;
const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const topics = (value: unknown): value is Topic[] => Array.isArray(value) && value.length <= 12
  && value.every((item) => item && text((item as Topic).id, 120) && text((item as Topic).title, 250));
const finding = (value: unknown): value is ReviewFinding => {
  const item = value as ReviewFinding | null;
  return Boolean(item) && /^[0-9a-f]{24}$/.test(String(item!.id)) && text(item!.kind, 30) && (item!.about === null || text(item!.about, 200))
    && Array.isArray(item!.values) && item!.values.length >= 1 && item!.values.length <= 12
    && item!.values.every((entry) => entry && text(entry.value, 300) && topics(entry.topics) && count(entry.more_topics));
};

/** Accept only the review of this exact organization, in the shape the panel knows how to show. */
export function parseReview(value: unknown, workspace: KnowledgeWorkspace): ReviewData {
  const data = value as Record<string, unknown> | null;
  const tenant = data?.tenant as { id?: unknown; slug?: unknown } | undefined;
  const checked = data?.checked as { topics?: unknown; links?: unknown } | undefined;
  if (!data || data.contract_version !== 'chatboc.institutional_review.v1' || tenant?.id !== workspace.tenant.id || tenant?.slug !== workspace.tenant.slug
    || !count(data.pending) || !checked || !count(checked.topics) || !count(checked.links)
    || !Array.isArray(data.findings) || !data.findings.every(finding) || !Array.isArray(data.accepted) || !data.accepted.every(finding)
    || !Array.isArray(data.links) || !data.links.every((item) => item && text((item as DueLink).id, 120) && ((item as DueLink).label === null || text((item as DueLink).label, 250))
      && ((item as DueLink).url === null || (text((item as DueLink).url, 2000) && /^https?:\/\//.test((item as DueLink).url as string)))
      && ['expired', 'soon'].includes((item as DueLink).state) && Number.isSafeInteger((item as DueLink).days) && text((item as DueLink).date, 40)
      && topics((item as DueLink).topics) && count((item as DueLink).more_topics))
    || !Array.isArray(data.stale) || !data.stale.every((item) => item && text((item as Stale).id, 120) && text((item as Stale).title, 250) && text((item as Stale).date, 40))
    || !count(data.stale_count) || !data.ui || typeof data.ui !== 'object') throw new Error('review_invalid');
  const ui = Object.fromEntries(Object.entries(data.ui as Record<string, unknown>).filter((entry): entry is [string, string] => text(entry[1], 300)));
  return { pending: data.pending, checked: { topics: checked.topics, links: checked.links }, findings: data.findings as ReviewFinding[],
    accepted: data.accepted as ReviewFinding[], links: data.links as DueLink[], stale: data.stale as Stale[], stale_count: data.stale_count, ui };
}

const request = { singleAttempt: true, omitEntityToken: true, omitChatSessionId: true, isWidgetRequest: false, persistTenantSlug: false } as const;
export async function loadReview(workspace: KnowledgeWorkspace, signal?: AbortSignal) {
  return parseReview(await apiFetch(`${knowledgeEndpoint(workspace.tenant.slug, 'admin')}/review`, {
    ...request, tenantSlug: workspace.tenant.slug, method: 'GET', cache: 'no-store', ...(signal ? { signal } : {}) }), workspace);
}
export async function markReviewFinding(workspace: KnowledgeWorkspace, action: 'accept' | 'restore', id: string) {
  return parseReview(await apiFetch(`${knowledgeEndpoint(workspace.tenant.slug, 'admin')}/review/${action}`, {
    ...request, tenantSlug: workspace.tenant.slug, method: 'POST', headers: { 'X-Chatboc-Knowledge': '1' }, body: { finding: id } }), workspace);
}

const fallbackKind: Record<string, string> = {
  phone_area: 'El mismo número figura con dos características distintas', phone_length: 'Este teléfono tiene un dígito de más o de menos',
  phone_alike: 'Dos teléfonos casi iguales: puede haber un dígito mal escrito', email_alike: 'Dos correos casi iguales: puede haber una letra mal escrita',
  hours: 'El mismo contacto figura con horarios distintos', address: 'El mismo contacto figura con direcciones distintas',
};
const chip = 'inline-flex min-h-11 items-center rounded-md border border-border px-3 text-left text-sm font-medium underline-offset-4 hover:bg-muted hover:underline';

/**
 * A second pair of eyes on the answers: the same phone with two area codes, one contact with two
 * schedules, a link whose review date has passed. The platform points; the team decides which value
 * is right, fixes the topic or says it is fine as it is. Nothing here changes an answer.
 */
export default function KnowledgeReview({ workspace, onOpenTopic, onSaved }: { workspace: KnowledgeWorkspace; onOpenTopic?: (id: string, origin: HTMLElement) => void;
  /** A renewed link is a new version of the content: the panel has to carry on from it. */ onSaved?: (fresh: KnowledgeWorkspace) => void }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<ReviewData | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const id = useId();

  const [wanted, setWanted] = useState(false);
  const section = useRef<HTMLElement>(null);

  // Asked when the card comes into view, so the count is there before anyone opens it; a browser
  // that cannot tell asks when the card is opened.
  useEffect(() => {
    if (wanted || typeof IntersectionObserver === 'undefined' || !section.current) return undefined;
    const watcher = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) setWanted(true); }, { rootMargin: '200px' });
    watcher.observe(section.current);
    return () => watcher.disconnect();
  }, [wanted]);
  const asked = wanted || open;
  useEffect(() => {
    if (!asked) return undefined;
    const control = new AbortController();
    setFailed(false);
    loadReview(workspace, control.signal).then(setData).catch(() => { if (!control.signal.aborted) setFailed(true); });
    return () => control.abort();
  }, [asked, workspace]);

  const ui = (key: string, fallback: string) => data?.ui[key] ?? fallback;
  const mark = async (action: 'accept' | 'restore', findingId: string) => {
    setBusy(findingId); setStatus('');
    try {
      setData(await markReviewFinding(workspace, action, findingId));
      setStatus(action === 'accept' ? ui('accepted_done', 'Listo. No se vuelve a avisar mientras esos datos no cambien.') : ui('restored_done', 'Listo. Vuelve a aparecer en la revisión.'));
    } catch { setStatus(ui('accept_failed', 'No se pudo guardar. Probá de nuevo.')); } finally { setBusy(null); }
  };
  const renew = async (link: DueLink) => {
    setBusy(link.id); setStatus('');
    try {
      const fresh = await reviseWorkspace(workspace, { renew_links: [link.id] });
      setData((current) => current ? { ...current, links: current.links.filter((item) => item.id !== link.id), pending: Math.max(0, current.pending - 1) } : current);
      setStatus(ui('link_renewed', 'Listo. El enlace se muestra seis meses más.'));
      onSaved?.(fresh);
    } catch { setStatus(ui('link_renew_failed', 'No se pudo guardar. Recargá la página y probá de nuevo.')); } finally { setBusy(null); }
  };
  const badge = !data ? '' : data.pending === 0 ? ui('badge_none', 'Sin puntos para revisar')
    : data.pending === 1 ? ui('badge_one', '1 punto para revisar') : ui('badge_many', '{n} puntos para revisar').replace('{n}', String(data.pending));
  const where = (list: Topic[], more: number) => <span className="flex flex-wrap items-center gap-2">
    <span className="text-sm text-muted-foreground">{ui('appears_in', 'Figura en')}</span>
    {list.map((topic) => onOpenTopic
      ? <button key={topic.id} type="button" className={chip} aria-label={ui('open_topic', 'Abrir «{title}»').replace('{title}', topic.title)}
          onClick={(event) => onOpenTopic(topic.id, event.currentTarget)}>{topic.title}</button>
      : <span key={topic.id} className="rounded-md border border-border px-2 py-1 text-sm">{topic.title}</span>)}
    {more > 0 ? <span className="text-sm text-muted-foreground">{ui('more', 'Y {n} más.').replace('{n}', String(more))}</span> : null}
  </span>;
  const linkState = (link: DueLink) => link.state === 'expired' ? ui('link_expired', 'Dejó de mostrarse el {date}').replace('{date}', link.date)
    : link.days <= 0 ? ui('link_today', 'Deja de mostrarse hoy') : link.days === 1 ? ui('link_soon_one', 'Deja de mostrarse mañana')
    : ui('link_soon_many', 'Deja de mostrarse en {n} días, el {date}').replace('{n}', String(link.days)).replace('{date}', link.date);
  const card = (item: ReviewFinding, accepted: boolean) => <li key={item.id} className="rounded-lg border border-border p-3">
    <H5 className="text-sm font-semibold">{ui(`kind_${item.kind}`, fallbackKind[item.kind] ?? item.kind)}{item.about ? <span className="font-normal text-muted-foreground"> · {item.about}</span> : null}</H5>
    <ul className="mt-2 grid gap-3">
      {item.values.map((entry) => <li key={entry.value} className="grid gap-1">
        <p className="w-fit rounded-md bg-muted px-2 py-1 text-base font-semibold [overflow-wrap:anywhere]">{entry.value}</p>
        {where(entry.topics, entry.more_topics)}
      </li>)}
    </ul>
    <button type="button" className="mt-3 inline-flex min-h-11 items-center rounded-md border border-border px-4 text-sm font-semibold hover:bg-muted disabled:opacity-60"
      disabled={busy !== null} onClick={() => void mark(accepted ? 'restore' : 'accept', item.id)}>
      {busy === item.id ? ui('accepting', 'Guardando…') : accepted ? ui('restore', 'Volver a avisar') : ui('accept', 'Está bien así')}</button>
  </li>;

  return <section ref={section} className="mt-4 rounded-xl border border-border bg-card p-4" aria-labelledby={`${id}-title`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <H3 id={`${id}-title`} className="text-base font-semibold">{ui('title', 'Revisión del contenido')}</H3>
        <p className="text-sm text-muted-foreground">{ui('intro', 'La plataforma compara teléfonos, correos y horarios entre todos los temas, y avisa qué enlaces hay que volver a revisar.')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {data ? <span className={`inline-flex min-h-8 items-center gap-2 rounded-full border px-3 text-sm font-semibold ${data.pending ? 'border-amber-500/60 bg-amber-500/15' : 'border-emerald-600/40 bg-emerald-600/10'}`}>
          {data.pending ? <AlertTriangle className="h-4 w-4" aria-hidden="true" /> : <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}{badge}</span> : null}
        <button type="button" className="inline-flex min-h-11 items-center rounded-md border border-border px-4 text-sm font-semibold hover:bg-muted" aria-expanded={open}
          onClick={() => setOpen((value) => !value)}>{open ? ui('hide', 'Cerrar') : ui('show', 'Ver la revisión')}</button>
      </div>
    </div>
    {open && <div className="mt-4 grid gap-5">
      {failed ? <p role="alert" className="text-sm text-destructive">{ui('unavailable', 'No se pudo hacer la revisión. Probá de nuevo en un momento.')}</p>
        : !data ? <p className="text-sm text-muted-foreground">Revisando…</p>
        : !data.checked.topics ? <p className="text-sm text-muted-foreground">{ui('empty', 'No hay contenido cargado para revisar.')}</p> : <>
        <p className="text-sm text-muted-foreground">{ui('checked', 'Se revisaron {topics} temas y {links} enlaces.').replace('{topics}', String(data.checked.topics)).replace('{links}', String(data.checked.links))}
          {!data.pending ? ` ${ui('all_good', 'No se encontraron datos que se contradigan ni enlaces por vencer.')}` : ''}</p>
        {data.findings.length ? <div>
          <H4 className="text-sm font-semibold">{ui('findings_title', 'Datos que no coinciden')}</H4>
          <p className="text-sm text-muted-foreground">{ui('findings_help', 'La plataforma no sabe cuál es el correcto. Abrí el tema, corregilo, o marcá que está bien así.')}</p>
          <ul className="mt-2 grid gap-3">{data.findings.map((item) => card(item, false))}</ul>
        </div> : null}
        {data.links.length ? <div>
          <H4 className="text-sm font-semibold">{ui('links_title', 'Enlaces para volver a revisar')}</H4>
          <p className="text-sm text-muted-foreground">{ui('links_help', 'Cada enlace tiene una fecha de revisión. Cuando esa fecha pasa, el asistente deja de mostrarlo hasta que el equipo confirme que sigue funcionando.')}</p>
          <ul className="mt-2 grid gap-3">{data.links.map((link) => <li key={link.id} className="grid gap-1 rounded-lg border border-border p-3">
            <p className="text-sm font-semibold [overflow-wrap:anywhere]">{link.label ?? link.id}</p>
            <p className="text-sm"><span className={`rounded-full border px-2 py-0.5 font-medium ${link.state === 'expired' ? 'border-destructive/50 bg-destructive/10' : 'border-amber-500/60 bg-amber-500/15'}`}>{linkState(link)}</span></p>
            {where(link.topics, link.more_topics)}
            <p className="text-sm text-muted-foreground">{ui('link_check', 'Abrí el enlace y confirmá que sigue llevando a donde dice. Si ya no sirve, quitalo desde el tema.')}</p>
            <div className="flex flex-wrap items-center gap-3">
              {link.url ? <a className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-4 text-sm font-semibold underline underline-offset-4 hover:bg-muted"
                href={link.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" aria-hidden="true" />{ui('link_open', 'Abrir el enlace')}<span className="sr-only"> ({link.label ?? link.id}, se abre en otra pestaña)</span></a> : null}
              {onSaved ? <button type="button" className="inline-flex min-h-11 items-center rounded-md border border-border px-4 text-sm font-semibold hover:bg-muted disabled:opacity-60"
                disabled={busy !== null} onClick={() => void renew(link)}>{busy === link.id ? ui('link_renewing', 'Guardando…') : ui('link_renew', 'Sigue funcionando: mostrarlo seis meses más')}</button> : null}
            </div>
          </li>)}</ul>
        </div> : null}
        {data.stale_count ? <details className="rounded-lg border border-border p-3">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold">{ui('stale_title', 'Temas sin cambios hace más de seis meses')} ({data.stale_count})</summary>
          <p className="text-sm text-muted-foreground">{ui('stale_help', 'Puede que sigan vigentes. Conviene leerlos de nuevo para confirmar que nada cambió.')}</p>
          <ul className="mt-2 grid gap-2">{data.stale.map((topic) => <li key={topic.id} className="flex flex-wrap items-center gap-2">
            {onOpenTopic ? <button type="button" className={chip} aria-label={ui('open_topic', 'Abrir «{title}»').replace('{title}', topic.title)}
              onClick={(event) => onOpenTopic(topic.id, event.currentTarget)}>{topic.title}</button> : <span className="text-sm font-medium">{topic.title}</span>}
            <span className="text-sm text-muted-foreground">{ui('stale_since', 'Sin cambios desde el {date}').replace('{date}', topic.date)}</span>
          </li>)}
          {data.stale_count > data.stale.length ? <li className="text-sm text-muted-foreground">{ui('more', 'Y {n} más.').replace('{n}', String(data.stale_count - data.stale.length))}</li> : null}</ul>
        </details> : null}
        {data.accepted.length ? <details className="rounded-lg border border-border p-3">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold">{data.accepted.length === 1 ? ui('accepted_title_one', '1 punto marcado como correcto')
            : ui('accepted_title_many', '{n} puntos marcados como correctos').replace('{n}', String(data.accepted.length))}</summary>
          <ul className="mt-2 grid gap-3">{data.accepted.map((item) => card(item, true))}</ul>
        </details> : null}
      </>}
      <p role="status" className="text-sm font-medium">{status}</p>
    </div>}
  </section>;
}
