import { useEffect, useId, useState } from 'react';
import { FileText, Printer } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { knowledgeEndpoint, type KnowledgeWorkspace } from './institutionalAssistantContract';

import {H3,H4,H5} from './niveles';
type Row = { title: string | null; count: number };
export type MonthlyReport = {
  organization: string; month: string; month_label: string; title?: string; period?: { from: string; to: string } | null; partial: boolean; generated: string; months: Array<{ value: string; label: string }>; summary: string[];
  activity: { total: number; visits: number; questions: number; by_channel: { web_reader: number; whatsapp: number }; previous_total: number; by_day: Array<{ date: string; count: number }> };
  answers: { answered: number; uncovered: number; interpreted: number; resolution: number | null; previous_resolution: number | null };
  top_topics: Row[]; missing_topics: Row[]; feedback: { helpful: number; unhelpful: number; reasons?: Array<{ label: string; count: number }> };
  changes: { corrections: number; topics_corrected: number; links_renewed: number; versions_loaded: number; publications: number };
  work: string[]; content: { topics: number; sources: number; pending_review: number | null }; ui: Record<string, string> };

const text = (value: unknown, limit = 400): value is string => typeof value === 'string' && value.length > 0 && value.length <= limit;
const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const counts = (value: unknown, keys: string[]) => Boolean(value) && typeof value === 'object' && keys.every((key) => count((value as Record<string, unknown>)[key]));
const percent = (value: unknown) => value === null || (count(value) && (value as number) <= 100);
const rows = (value: unknown, limit: number): value is Row[] => Array.isArray(value) && value.length <= limit
  && value.every((item) => item && ((item as Row).title === null || text((item as Row).title, 250)) && count((item as Row).count));

/** Accept only the report of this exact organization, in the shape the panel knows how to show. */
export function parseMonthlyReport(value: unknown, workspace: KnowledgeWorkspace): MonthlyReport {
  const data = value as Record<string, unknown> | null;
  const tenant = data?.tenant as { id?: unknown; slug?: unknown } | undefined;
  const activity = data?.activity as MonthlyReport['activity'] | undefined;
  const answers = data?.answers as MonthlyReport['answers'] | undefined;
  const content = data?.content as MonthlyReport['content'] | undefined;
  if (!data || data.contract_version !== 'chatboc.institutional_report.v1' || tenant?.id !== workspace.tenant.id || tenant?.slug !== workspace.tenant.slug
    || !text(data.organization, 120) || !/^20\d\d-(0[1-9]|1[0-2])$/.test(String(data.month)) || !text(data.month_label, 40) || typeof data.partial !== 'boolean' || !text(data.generated, 40)
    || !Array.isArray(data.months) || data.months.length < 1 || data.months.length > 12 || !data.months.every((item) => item && /^20\d\d-(0[1-9]|1[0-2])$/.test(String((item as { value: unknown }).value)) && text((item as { label: unknown }).label, 40))
    || !Array.isArray(data.summary) || data.summary.length > 8 || !data.summary.every((line) => text(line, 400))
    || !Array.isArray(data.work) || data.work.length > 6 || !data.work.every((line) => text(line, 200))
    || !activity || !counts(activity, ['total', 'visits', 'questions', 'previous_total']) || !counts(activity.by_channel, ['web_reader', 'whatsapp'])
    || !Array.isArray(activity.by_day) || activity.by_day.length > 31 || !activity.by_day.every((day) => day && /^20\d\d-\d\d-\d\d$/.test(String(day.date)) && count(day.count))
    || !answers || !counts(answers, ['answered', 'uncovered', 'interpreted']) || !percent(answers.resolution) || !percent(answers.previous_resolution)
    || !rows(data.top_topics, 12) || !rows(data.missing_topics, 12) || !counts(data.feedback, ['helpful', 'unhelpful'])
    || !counts(data.changes, ['corrections', 'topics_corrected', 'links_renewed', 'versions_loaded', 'publications'])
    || !content || !counts(content, ['topics', 'sources']) || !(content.pending_review === null || count(content.pending_review))
    || !data.ui || typeof data.ui !== 'object') throw new Error('report_invalid');
  const ui = Object.fromEntries(Object.entries(data.ui as Record<string, unknown>).filter((entry): entry is [string, string] => text(entry[1], 300)));
  const day = (value: unknown) => /^20\d\d-\d\d-\d\d$/.test(String(value));
  const span = data.period as { from?: unknown; to?: unknown } | null | undefined;
  if ((data.title !== undefined && !text(data.title, 120)) || (span != null && (!day(span.from) || !day(span.to)))) throw new Error('report_invalid');
  const feedback = data.feedback as MonthlyReport['feedback'];
  const reasons = Array.isArray(feedback.reasons) ? feedback.reasons.filter((item) => item && text(item.label, 80) && count(item.count)).slice(0, 6) : [];
  return { ...(data as unknown as MonthlyReport), feedback: { helpful: feedback.helpful, unhelpful: feedback.unhelpful, reasons }, ui };
}

export type ReportChoice = { month: string } | { from: string; to: string } | null;
export async function loadMonthlyReport(workspace: KnowledgeWorkspace, choice: ReportChoice, signal?: AbortSignal) {
  const query = !choice ? '' : 'month' in choice ? `?month=${choice.month}` : `?from=${choice.from}&to=${choice.to}`;
  return parseMonthlyReport(await apiFetch(`${knowledgeEndpoint(workspace.tenant.slug, 'admin')}/report${query}`, {
    tenantSlug: workspace.tenant.slug, method: 'GET', cache: 'no-store', singleAttempt: true, omitEntityToken: true, omitChatSessionId: true,
    isWidgetRequest: false, persistTenantSlug: false, ...(signal ? { signal } : {}) }), workspace);
}

const n = (value: number) => value.toLocaleString('es-AR');
const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] as string));
const label = (data: MonthlyReport, key: string, fallback: string) => data.ui[key] ?? fallback;
const heading = (data: MonthlyReport) => data.title ?? label(data, 'heading', 'Informe de {month}').replace('{month}', data.month_label);
const dayNumber = (date: string) => Number(date.slice(8, 10));

/** The report as a page of its own, to print or save as a PDF: plain black on white, no screen furniture. */
export function reportDocument(data: MonthlyReport): string {
  const t = (key: string, fallback: string) => escape(label(data, key, fallback));
  const list = (items: Row[]) => items.length ? `<table><tbody>${items.map((item) => `<tr><td>${escape(item.title ?? label(data, 'retired_topic', 'Tema de una versión anterior'))}</td><td class="num">${n(item.count)}</td></tr>`).join('')}</tbody></table>` : '';
  const work = data.work;
  const tile = (value: string, name: string, note = '') => `<div class="tile"><p class="value">${value}</p><p>${name}</p>${note ? `<p class="note">${note}</p>` : ''}</div>`;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escape(`${heading(data)} · ${data.organization}`)}</title>
<style>@page{margin:18mm}body{font:12pt/1.5 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;color:#000;margin:0}h1{font-size:20pt;margin:0}h2{font-size:13pt;margin:18pt 0 4pt;border-bottom:1px solid #000;padding-bottom:2pt}
p{margin:0 0 4pt}.meta{color:#333}.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:8pt;margin-top:6pt}.tile{border:1px solid #666;border-radius:4pt;padding:6pt}.value{font-size:18pt;font-weight:700}
.note{font-size:9pt;color:#333}table{border-collapse:collapse;width:100%}td{padding:3pt 0;border-bottom:1px solid #bbb}.num{text-align:right;font-variant-numeric:tabular-nums;width:20%}section{break-inside:avoid}</style></head><body>
<h1>${escape(heading(data))}</h1>
<p class="meta">${escape(data.organization)} · ${escape(label(data, 'generated', 'Generado el {date}.').replace('{date}', data.generated))}${data.partial ? ` ${t('partial', 'Mes en curso: datos hasta hoy.')}` : ''}</p>
<section><h2>${t('summary', 'En pocas palabras')}</h2>${data.summary.map((line) => `<p>${escape(line)}</p>`).join('')}</section>
<section><h2>${t('activity', 'Uso del asistente')}</h2><div class="tiles">
${tile(n(data.activity.total), t('activity_total', 'Consultas en total'), data.partial ? '' : escape(label(data, 'previous', 'Mes anterior: {n}').replace('{n}', n(data.activity.previous_total))))}
${tile(n(data.activity.by_channel.web_reader), t('channel_web', 'Por la web'))}${tile(n(data.activity.by_channel.whatsapp), t('channel_whatsapp', 'Por WhatsApp'))}
${tile(data.answers.resolution === null ? '—' : `${data.answers.resolution} %`, t('resolution', 'Preguntas resueltas con el contenido publicado'))}</div></section>
${data.top_topics.length ? `<section><h2>${t('top_topics', 'Lo más consultado')}</h2>${list(data.top_topics)}</section>` : ''}
${data.missing_topics.length ? `<section><h2>${t('missing_topics', 'Dónde faltó información')}</h2>${list(data.missing_topics)}</section>` : ''}
<section><h2>${t('feedback', 'Opinión de la gente')}</h2>${data.feedback.helpful + data.feedback.unhelpful ? `<p>${t('helpful', 'Dijeron que les sirvió')}: ${n(data.feedback.helpful)} · ${t('unhelpful', 'Dijeron que no les sirvió')}: ${n(data.feedback.unhelpful)}</p>${data.feedback.reasons?.length ? `<p>${t('reasons', 'Por qué no sirvió')}: ${data.feedback.reasons.map((item) => `${escape(item.label)} ${n(item.count)}`).join(' · ')}</p>` : ''}` : `<p>${t('no_feedback', 'Nadie dejó su opinión este mes.')}</p>`}</section>
<section><h2>${t('changes', 'Trabajo del equipo sobre el contenido')}</h2>${work.length ? work.map((line) => `<p>${escape(line)}</p>`).join('') : `<p>${t('changes_none', 'No hubo cambios en el contenido este mes.')}</p>`}</section>
<section><h2>${t('content', 'Estado del contenido hoy')}</h2><p>${t('content_topics', 'Temas publicados')}: ${n(data.content.topics)} · ${t('content_sources', 'Documentos y fuentes')}: ${n(data.content.sources)}${data.content.pending_review === null ? '' : ` · ${t('content_pending', 'Puntos para revisar')}: ${n(data.content.pending_review)}`}</p></section>
<p class="note" style="margin-top:14pt">${t('privacy', 'Este informe solo cuenta consultas. No guarda ni muestra lo que escribió cada persona.')}</p></body></html>`;
}

/** Print the report alone, from a frame of its own, so nothing of the panel comes along. */
function printReport(data: MonthlyReport) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  frame.srcdoc = reportDocument(data);
  frame.onload = () => {
    const view = frame.contentWindow;
    if (!view) return;
    view.onafterprint = () => frame.remove();
    view.focus();
    view.print();
  };
  document.body.appendChild(frame);
}

/**
 * The month of the assistant on one page, for the organization's file or a meeting: how much it was
 * used, what people looked for, where information was missing and what the team corrected. Counts
 * only. Opened on request; the page prints on its own.
 */
export default function KnowledgeMonthlyReport({ workspace }: { workspace: KnowledgeWorkspace }) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<ReportChoice>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [data, setData] = useState<MonthlyReport | null>(null);
  const [failed, setFailed] = useState(false);
  const id = useId();

  useEffect(() => {
    if (!open) return undefined;
    const control = new AbortController();
    setFailed(false);
    loadMonthlyReport(workspace, choice, control.signal).then(setData).catch(() => { if (!control.signal.aborted) setFailed(true); });
    return () => control.abort();
  }, [open, choice, workspace]);
  const applyPeriod = () => {
    const days = from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1 : 0;
    if (!from || !to || days < 1 || days > 62) { setInvalid(true); return; }
    setInvalid(false); setChoice({ from, to });
  };

  const ui = (key: string, fallback: string) => data?.ui[key] ?? fallback;
  const peak = data ? data.activity.by_day.reduce((best, day) => (day.count > best.count ? day : best), { date: '', count: 0 }) : { date: '', count: 0 };
  const work = data?.work ?? [];
  const tile = (value: string, name: string, note?: string) => <div className="rounded-lg border border-border bg-muted/40 p-3">
    <p className="text-2xl font-semibold tabular-nums">{value}</p><p className="text-sm">{name}</p>{note ? <p className="text-xs text-muted-foreground">{note}</p> : null}</div>;
  const ranking = (items: Row[]) => {
    const top = Math.max(1, ...items.map((item) => item.count));
    return <ol className="mt-2 grid gap-2">{items.map((item, index) => <li key={`${item.title}:${index}`} className="grid gap-1">
      <span className="flex items-baseline justify-between gap-3 text-sm"><span className="[overflow-wrap:anywhere]">{item.title ?? ui('retired_topic', 'Tema de una versión anterior')}</span><span className="font-semibold tabular-nums">{n(item.count)}</span></span>
      <span className="block h-1.5 rounded-full bg-muted" aria-hidden="true"><span className="block h-1.5 rounded-full bg-foreground/70" style={{ width: `${Math.max(2, Math.round(item.count * 100 / top))}%` }} /></span>
    </li>)}</ol>;
  };

  return <section className="mt-4 rounded-xl border border-border bg-card p-4" aria-labelledby={`${id}-title`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <H3 id={`${id}-title`} className="text-base font-semibold">{ui('title', 'Informe mensual')}</H3>
        <p className="text-sm text-muted-foreground">{ui('intro', 'El mes del asistente en una página: cuánta gente lo usó, qué buscó, qué quedó sin respuesta y qué corrigió el equipo.')}</p>
      </div>
      <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-4 text-sm font-semibold hover:bg-muted" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <FileText className="h-4 w-4" aria-hidden="true" />{open ? ui('hide', 'Cerrar') : ui('show', 'Ver el informe')}</button>
    </div>
    {open && <div className="mt-4 grid gap-5">
      {failed ? <p role="alert" className="text-sm text-destructive">{ui('unavailable', 'No se pudo armar el informe. Probá de nuevo en un momento.')}</p>
        : !data ? <p className="text-sm text-muted-foreground">Armando el informe…</p> : <>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm font-medium" htmlFor={`${id}-month`}>{ui('month', 'Mes')}
            <select id={`${id}-month`} className="min-h-11 rounded-md border border-border bg-background px-3 text-sm" value={data.period ? '' : data.month}
              onChange={(event) => { if (event.target.value) { setInvalid(false); setChoice({ month: event.target.value }); } }}>
              {data.period ? <option value="">{ui('period_chosen', 'Período elegido')}</option> : null}
              {data.months.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
          <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90" onClick={() => printReport(data)}>
            <Printer className="h-4 w-4" aria-hidden="true" />{ui('print', 'Imprimir o guardar en PDF')}</button>
        </div>
        <details className="rounded-lg border border-border p-3">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold">{ui('period_title', 'Otro período')}</summary>
          <p className="text-sm text-muted-foreground">{ui('period_help', 'Para que el informe coincida con el período de una factura.')}</p>
          <div className="mt-2 flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-sm font-medium" htmlFor={`${id}-from`}>{ui('period_from', 'Desde')}
              <input id={`${id}-from`} type="date" className="min-h-11 rounded-md border border-border bg-background px-3 text-sm" value={from} aria-invalid={invalid} onChange={(event) => setFrom(event.target.value)} /></label>
            <label className="grid gap-1 text-sm font-medium" htmlFor={`${id}-to`}>{ui('period_to', 'Hasta')}
              <input id={`${id}-to`} type="date" className="min-h-11 rounded-md border border-border bg-background px-3 text-sm" value={to} aria-invalid={invalid} onChange={(event) => setTo(event.target.value)} /></label>
            <button type="button" className="inline-flex min-h-11 items-center rounded-md border border-border px-4 text-sm font-semibold hover:bg-muted" onClick={applyPeriod}>{ui('period_apply', 'Ver ese período')}</button>
          </div>
          {invalid ? <p role="alert" className="mt-2 text-sm text-destructive">{ui('period_invalid', 'Elegí dos fechas, la primera anterior a la segunda, con 62 días como máximo entre ambas.')}</p> : null}
        </details>
        <div>
          <H4 className="text-lg font-semibold">{heading(data)}</H4>
          <p className="text-sm text-muted-foreground">{data.organization} · {ui('generated', 'Generado el {date}.').replace('{date}', data.generated)}{data.partial ? ` ${ui('partial', 'Mes en curso: datos hasta hoy.')}` : ''}</p>
        </div>
        <div>
          <H5 className="text-sm font-semibold">{ui('summary', 'En pocas palabras')}</H5>
          <div className="mt-1 grid gap-1 text-base">{data.summary.map((line) => <p key={line}>{line}</p>)}</div>
        </div>
        <div>
          <H5 className="text-sm font-semibold">{ui('activity', 'Uso del asistente')}</H5>
          <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {tile(n(data.activity.total), ui('activity_total', 'Consultas en total'), data.partial ? undefined : ui('previous', 'Mes anterior: {n}').replace('{n}', n(data.activity.previous_total)))}
            {tile(n(data.activity.by_channel.web_reader), ui('channel_web', 'Por la web'))}
            {tile(n(data.activity.by_channel.whatsapp), ui('channel_whatsapp', 'Por WhatsApp'))}
            {tile(data.answers.resolution === null ? '—' : `${data.answers.resolution} %`, ui('resolution', 'Preguntas resueltas con el contenido publicado'),
              data.answers.interpreted ? `${n(data.answers.answered)} / ${n(data.answers.interpreted)}` : undefined)}
          </div>
          {data.activity.total > 0 && data.activity.by_day.length > 0 ? <figure className="mt-4">
            <figcaption className="text-sm font-medium">{ui('by_day', 'Consultas por día')}</figcaption>
            {/* One series, one colour: each bar is a day of the month, its height the consultations of that day. */}
            <div className="mt-2 flex h-28 items-end gap-[2px] border-b border-border" role="img"
              aria-label={`${ui('by_day', 'Consultas por día')}. ${peak.count ? ui('peak', 'Día con más consultas: {day}, con {n}.').replace('{day}', String(dayNumber(peak.date))).replace('{n}', n(peak.count)) : ''}`}>
              {data.activity.by_day.map((day) => <span key={day.date} className="flex-1 rounded-t bg-foreground/70 hover:bg-foreground" title={ui('day_value', 'Día {day}: {n}').replace('{day}', String(dayNumber(day.date))).replace('{n}', n(day.count))}
                style={{ height: `${peak.count ? Math.max(day.count ? 3 : 0, Math.round(day.count * 100 / peak.count)) : 0}%` }} />)}
            </div>
            <div className="mt-1 flex justify-between text-xs text-muted-foreground" aria-hidden="true"><span>1</span><span>{dayNumber(data.activity.by_day[data.activity.by_day.length - 1].date)}</span></div>
            <details className="mt-1">
              <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium underline underline-offset-4">{ui('by_day_table', 'Ver los números de cada día')}</summary>
              <table className="mt-1 w-full max-w-xs text-sm"><thead><tr><th className="text-left font-medium">{ui('day', 'Día')}</th><th className="text-right font-medium">{ui('count', 'Consultas')}</th></tr></thead>
                <tbody>{data.activity.by_day.map((day) => <tr key={day.date} className="border-t border-border"><td>{dayNumber(day.date)}</td><td className="text-right tabular-nums">{n(day.count)}</td></tr>)}</tbody></table>
            </details>
          </figure> : null}
        </div>
        {data.activity.total === 0 ? null : <div className="grid gap-5 md:grid-cols-2">
          {data.top_topics.length ? <div><H5 className="text-sm font-semibold">{ui('top_topics', 'Lo más consultado')}</H5>{ranking(data.top_topics)}</div> : null}
          {data.missing_topics.length ? <div><H5 className="text-sm font-semibold">{ui('missing_topics', 'Dónde faltó información')}</H5>{ranking(data.missing_topics)}</div> : null}
        </div>}
        <div className="grid gap-5 md:grid-cols-3">
          <div><H5 className="text-sm font-semibold">{ui('feedback', 'Opinión de la gente')}</H5>
            {data.feedback.helpful + data.feedback.unhelpful ? <ul className="mt-1 text-sm"><li>{ui('helpful', 'Dijeron que les sirvió')}: <strong className="tabular-nums">{n(data.feedback.helpful)}</strong></li>
              <li>{ui('unhelpful', 'Dijeron que no les sirvió')}: <strong className="tabular-nums">{n(data.feedback.unhelpful)}</strong></li>
              {data.feedback.reasons?.length ? <li>{ui('reasons', 'Por qué no sirvió')}: {data.feedback.reasons.map((item) => `${item.label} ${n(item.count)}`).join(' · ')}</li> : null}</ul>
              : <p className="mt-1 text-sm text-muted-foreground">{ui('no_feedback', 'Nadie dejó su opinión este mes.')}</p>}</div>
          <div><H5 className="text-sm font-semibold">{ui('changes', 'Trabajo del equipo sobre el contenido')}</H5>
            {work.length ? <ul className="mt-1 text-sm">{work.map((line) => <li key={line}>{line}</li>)}</ul> : <p className="mt-1 text-sm text-muted-foreground">{ui('changes_none', 'No hubo cambios en el contenido este mes.')}</p>}</div>
          <div><H5 className="text-sm font-semibold">{ui('content', 'Estado del contenido hoy')}</H5>
            <ul className="mt-1 text-sm"><li>{ui('content_topics', 'Temas publicados')}: <strong className="tabular-nums">{n(data.content.topics)}</strong></li>
              <li>{ui('content_sources', 'Documentos y fuentes')}: <strong className="tabular-nums">{n(data.content.sources)}</strong></li>
              {data.content.pending_review === null ? null : <li>{ui('content_pending', 'Puntos para revisar')}: <strong className="tabular-nums">{n(data.content.pending_review)}</strong></li>}</ul></div>
        </div>
        <p className="text-sm text-muted-foreground">{ui('privacy', 'Este informe solo cuenta consultas. No guarda ni muestra lo que escribió cada persona.')}</p>
      </>}
    </div>}
  </section>;
}
