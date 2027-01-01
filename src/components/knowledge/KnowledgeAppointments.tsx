import { useEffect, useId, useState, type ReactNode } from 'react';
import { ChevronDown, CalendarCheck, Copy, Plus, Printer, Trash2 } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import type { KnowledgeWorkspace } from './institutionalAssistantContract';
import {H3,H4} from './niveles';
import { parseAgendas, parseCounts, parseDeskDay, parseMonth, turnosEndpoint, turnosPath, turnosProblem, turnosRequest, turnosWords,
  type Agenda, type DayCount, type DeskBooking, type TurnosUi } from './municipalTurnos';

const MAX_AGENDAS = 12;
const MAX_CLOSED = 80;
const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const EVERY = [10, 15, 20, 30, 45, 60];
const BLANK: Agenda = { name: '', place: '', note: '', days: [0, 1, 2, 3, 4], start: '08:00', end: '12:00', every: 30, capacity: 1, ahead: 14 };
const minutes = (value: string) => { const match = /^(\d\d):(\d\d)$/.exec(value); return match ? Number(match[1]) * 60 + Number(match[2]) : NaN; };
const plain = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

/** Why an agenda cannot be saved yet, in words; null when it can. */
export function agendaProblem(agenda: Agenda, all: Agenda[]): string | null {
  if (!agenda.name.trim()) return 'Falta para qué es el turno.';
  if (all.filter((other) => plain(other.name) === plain(agenda.name)).length > 1) return 'Hay dos con el mismo nombre.';
  if (!agenda.days.length) return 'Elegí al menos un día de atención.';
  const [start, end] = [minutes(agenda.start), minutes(agenda.end)];
  if (Number.isNaN(start) || Number.isNaN(end)) return 'Completá desde y hasta qué hora se atiende.';
  if (end - start < agenda.every) return 'El horario de cierre tiene que ser posterior al de apertura.';
  if ((end - start) / agenda.every > 96) return 'Son demasiados horarios en un día: achicá la franja o espaciá los turnos.';
  if (!Number.isInteger(agenda.capacity) || agenda.capacity < 1 || agenda.capacity > 20) return 'Las personas por horario van de 1 a 20.';
  if (!Number.isInteger(agenda.ahead) || agenda.ahead < 1 || agenda.ahead > 60) return 'La anticipación va de 1 a 60 días.';
  return null;
}

const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] as string));

/** The day's list as a page of its own, to print for the counter: black on white, with a box to tick who came. */
export function deskDocument(agenda: string, label: string, bookings: DeskBooking[]): string {
  const day = `${label.charAt(0).toUpperCase()}${label.slice(1)}`;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escape(`${agenda} · ${day}`)}</title>
<style>@page{margin:16mm}body{font:12pt/1.4 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;color:#000;margin:0}h1{font-size:18pt;margin:0}p{margin:2pt 0 10pt}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:6pt 4pt;border-bottom:1px solid #888}th{border-bottom:2px solid #000}.box{width:14pt;height:14pt;border:1.5px solid #000;display:inline-block}
.mono{font-family:ui-monospace,Menlo,Consolas,monospace}tr{break-inside:avoid}</style></head><body>
<h1>${escape(agenda)}</h1><p>${escape(day)} · ${bookings.length} ${bookings.length === 1 ? 'turno' : 'turnos'}</p>
<table><thead><tr><th scope="col">Hora</th><th scope="col">Nombre</th><th scope="col">Documento termina en</th><th scope="col">Código</th><th scope="col">Vino</th></tr></thead>
<tbody>${bookings.map((row) => `<tr><td>${escape(row.time)}</td><td>${escape(row.name)}</td><td>${escape(row.document_end)}</td><td class="mono">${escape(row.code)}</td><td><span class="box"></span></td></tr>`).join('')}</tbody></table>
</body></html>`;
}

/** Print the list alone, from a frame of its own, so nothing of the panel comes along. */
function printDesk(html: string) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  frame.srcdoc = html;
  frame.onload = () => {
    const view = frame.contentWindow;
    if (!view) return;
    view.onafterprint = () => frame.remove();
    view.focus();
    view.print();
  };
  document.body.appendChild(frame);
}

/** How many appointments a day of this agenda offers, to show the team what they are opening. */
export const slotsPerDay = (agenda: Agenda) => Math.max(0, Math.floor((minutes(agenda.end) - minutes(agenda.start)) / agenda.every)) * agenda.capacity || 0;

/**
 * Appointments an organization offers. The team says what for, where and when; people book alone
 * on the public page, which the assistant links when somebody writes «turno» on the web or on WhatsApp. The desk
 * sees who comes each day. Nothing is offered by default: every agenda is the organization's.
 */
export default function KnowledgeAppointments({ workspace, tenantSlug, standalone = false }: { workspace?: KnowledgeWorkspace; tenantSlug?: string; standalone?: boolean }) {
  const id = useId();
  // In the knowledge panel it is one folded card among others; on its own page it is the page, open from the start.
  const slug = tenantSlug ?? workspace?.tenant.slug ?? '';
  const [agendas, setAgendas] = useState<Agenda[] | null>(null);
  const [closed, setClosed] = useState<string[]>([]);
  const [counts, setCounts] = useState<Record<string, DayCount[]>>({});
  const [ui, setUi] = useState<TurnosUi>(turnosWords(null));
  const [state, setState] = useState<'idle' | 'loading' | 'failed' | 'saving' | 'saved' | 'rejected'>('idle');
  const [refusal, setRefusal] = useState('');
  const [desk, setDesk] = useState<{ agenda: string; date: string; label: string; bookings: DeskBooking[] } | null>(null);
  const [deskState, setDeskState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const [asking, setAsking] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  // Staff at the desk see who comes; the kinds of appointment are the administrators' to change.
  const [canEdit, setCanEdit] = useState(true);
  const [month, setMonth] = useState<{ booked: number; whatsapp: number; cancelled: number } | null>(null);

  const take = (body: unknown) => {
    const parsed = parseAgendas(body);
    setAgendas(parsed.agendas); setClosed(parsed.closed); setCounts(parseCounts(body)); setUi(turnosWords((body as { ui?: unknown }).ui));
    setCanEdit((body as { can_edit?: unknown } | null)?.can_edit !== false);
    setMonth(parseMonth(body));
  };
  const load = async () => {
    setState('loading');
    try { take(await apiFetch(turnosEndpoint(slug, 'admin'), turnosRequest(slug))); setState('idle'); } catch { setState('failed'); }
  };
  useEffect(() => { if (standalone && slug) void load(); }, [standalone, slug]); // eslint-disable-line react-hooks/exhaustive-deps -- read once per organization
  const edit = (change: (now: Agenda[]) => Agenda[]) => { setAgendas((now) => change(now ?? [])); setState('idle'); setRefusal(''); };
  const editAgenda = (index: number, change: Partial<Agenda>) => edit((now) => now.map((agenda, i) => (i === index ? { ...agenda, ...change } : agenda)));
  const problems = (agendas ?? []).map((agenda) => agendaProblem(agenda, agendas ?? []));
  const save = async () => {
    if (!agendas || problems.some(Boolean)) { setState('rejected'); return; }
    setState('saving'); setRefusal('');
    try {
      const body = { agendas: agendas.map((agenda) => ({ ...(agenda.id ? { id: agenda.id } : {}), name: agenda.name.trim(), place: agenda.place.trim(), note: agenda.note.trim(),
        days: [...agenda.days].sort(), start: agenda.start, end: agenda.end, every: agenda.every, capacity: agenda.capacity, ahead: agenda.ahead })), closed: closed.filter(Boolean) };
      take(await apiFetch(turnosEndpoint(slug, 'admin'), { ...turnosRequest(slug), method: 'PUT', headers: { 'X-Chatboc-Knowledge': '1' }, body }));
      setState('saved');
    } catch (error) {
      const text = turnosProblem(ui, error);
      if (text === ui.agenda_has_bookings) { setRefusal(text); setState('idle'); } else setState('failed');
    }
  };
  const openDay = async (agenda: string, date: string) => {
    setDeskState('loading'); setAsking(null);
    try {
      const day = parseDeskDay(await apiFetch(`${turnosEndpoint(slug, 'admin')}/day?agenda=${encodeURIComponent(agenda)}&date=${encodeURIComponent(date)}`, turnosRequest(slug)));
      setDesk({ agenda, date, ...day }); setDeskState('idle');
    } catch { setDeskState('failed'); }
  };
  const cancel = async (booking: DeskBooking) => {
    if (!desk) return;
    setDeskState('loading');
    try {
      await apiFetch(`${turnosEndpoint(slug, 'admin')}/${booking.id}/cancel`, { ...turnosRequest(slug), method: 'POST', headers: { 'X-Chatboc-Knowledge': '1' } });
      setDesk({ ...desk, bookings: desk.bookings.filter((row) => row.id !== booking.id) });
      setCounts((now) => ({ ...now, [desk.agenda]: (now[desk.agenda] ?? []).map((day) => (day.date === desk.date ? { ...day, count: day.count - 1 } : day)).filter((day) => day.count > 0) }));
      setAsking(null); setDeskState('idle');
    } catch { setDeskState('failed'); }
  };
  const link = `${typeof window === 'undefined' ? '' : window.location.origin}${turnosPath(slug)}`;
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); } };

  const field = 'mt-1 h-11 w-full rounded-md border border-slate-500 bg-background px-3 text-base text-foreground dark:border-slate-400';
  const quiet = 'inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm font-semibold disabled:opacity-60';
  const saved = (agendas ?? []).filter((agenda) => agenda.id);
  const frame = (content: ReactNode) => standalone
    ? <div className="rounded-xl border border-border bg-card p-4 sm:p-6" data-testid="appointments">{content}</div>
    : <details className="mt-4 rounded-xl border border-border bg-card p-4" onToggle={(event) => { if ((event.target as HTMLDetailsElement).open && agendas === null && state !== 'loading') void load(); }} data-testid="appointments">
      <summary className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg text-base font-semibold"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary" aria-hidden="true"><CalendarCheck className="h-5 w-5" /></span>
      <span className="min-w-0"><span className="block">Turnos</span>{' '}<span className="knowledge-tool-hint block text-sm font-normal text-muted-foreground">Cada persona elige día y hora sola.</span></span><ChevronDown className="knowledge-tool-arrow ml-auto h-5 w-5 shrink-0" aria-hidden="true" /></summary>{content}</details>;
  return frame(<>
    <p className={`${standalone ? '' : 'mt-2 '}text-sm text-muted-foreground`}>{canEdit ? 'Cargá para qué se puede sacar turno (un trámite, un servicio, una entrevista), dónde y en qué horarios. Cada persona elige día y hora sola, desde una página pública; cuando alguien escribe «turno» en la web o por WhatsApp, el asistente le pasa el enlace. De cada persona se guarda el nombre y los últimos tres números del documento.'
      : 'Acá ves quién viene cada día y podés cancelar un turno. Los tipos de turno y los horarios los cambia quien administra la organización.'}</p>
    {state === 'loading' ? <p role="status" className="mt-3 text-sm">Leyendo los turnos…</p> : null}
    {state === 'failed' ? <div role="alert" className="mt-3 text-sm"><p>No se pudo leer o guardar. Lo que escribiste sigue acá.</p>
      {agendas === null ? <button type="button" className={`mt-2 ${quiet}`} onClick={() => void load()}>Reintentar</button> : null}</div> : null}
    {agendas && !canEdit ? (agendas.length ? <ul className="mt-3 grid gap-2" data-testid="appointments-summary">{agendas.map((agenda) => <li key={agenda.id ?? agenda.name} className="rounded-md border border-border p-3 text-sm">
      <p className="text-base font-medium">{agenda.name}</p>
      <p className="text-muted-foreground">{agenda.days.map((day) => WEEKDAYS[day]).join(', ')}, de {agenda.start} a {agenda.end}{agenda.place ? `. ${agenda.place}` : ''}</p></li>)}</ul>
      : <p className="mt-3 text-sm">Todavía no hay turnos para ofrecer.</p>) : null}
    {agendas ? <>
      {canEdit ? <>
      {agendas.length ? <ol className="mt-3 grid gap-4">{agendas.map((agenda, index) => <li key={index} className="rounded-md border border-border p-3">
        <fieldset><legend className="text-sm font-semibold">Tipo de turno {index + 1}</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <label className="text-sm" htmlFor={`${id}-n-${index}`}>Para qué es el turno<input id={`${id}-n-${index}`} className={field} value={agenda.name} maxLength={60}
              placeholder="Por ejemplo: Licencia de conducir" onChange={(event) => editAgenda(index, { name: event.target.value })} /></label>
            <label className="text-sm" htmlFor={`${id}-p-${index}`}>Dónde se atiende<input id={`${id}-p-${index}`} className={field} value={agenda.place} maxLength={120}
              placeholder="Dirección y oficina" onChange={(event) => editAgenda(index, { place: event.target.value })} /></label>
          </div>
          <label className="mt-3 block text-sm" htmlFor={`${id}-t-${index}`}>Qué tiene que traer la persona (opcional)<input id={`${id}-t-${index}`} className={field} value={agenda.note} maxLength={200}
            placeholder="Por ejemplo: documento y una foto carnet" onChange={(event) => editAgenda(index, { note: event.target.value })} /></label>
          <fieldset className="mt-3"><legend className="text-sm">Días de atención</legend>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">{WEEKDAYS.map((weekday, day) => <label key={weekday} className="inline-flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" className="h-5 w-5" checked={agenda.days.includes(day)}
                onChange={(event) => editAgenda(index, { days: event.target.checked ? [...agenda.days, day].sort() : agenda.days.filter((other) => other !== day) })} />{weekday}</label>)}</div>
          </fieldset>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <label className="text-sm" htmlFor={`${id}-s-${index}`}>Desde<input id={`${id}-s-${index}`} type="time" step={300} className={field} value={agenda.start}
              onChange={(event) => editAgenda(index, { start: event.target.value })} /></label>
            <label className="text-sm" htmlFor={`${id}-e-${index}`}>Hasta<input id={`${id}-e-${index}`} type="time" step={300} className={field} value={agenda.end}
              onChange={(event) => editAgenda(index, { end: event.target.value })} /></label>
            <label className="text-sm" htmlFor={`${id}-v-${index}`}>Un turno cada<select id={`${id}-v-${index}`} className={field} value={agenda.every}
              onChange={(event) => editAgenda(index, { every: Number(event.target.value) })}>{[...new Set([...EVERY, agenda.every])].sort((a, b) => a - b).map((value) => <option key={value} value={value}>{value} minutos</option>)}</select></label>
            <label className="text-sm" htmlFor={`${id}-c-${index}`}>Personas por horario<input id={`${id}-c-${index}`} type="number" min={1} max={20} className={field} value={agenda.capacity}
              onChange={(event) => editAgenda(index, { capacity: Number(event.target.value) })} /></label>
            <label className="text-sm sm:col-span-2" htmlFor={`${id}-a-${index}`}>Con cuántos días de anticipación se puede pedir<input id={`${id}-a-${index}`} type="number" min={1} max={60} className={field} value={agenda.ahead}
              onChange={(event) => editAgenda(index, { ahead: Number(event.target.value) })} /></label>
          </div>
          {!problems[index] ? <p className="mt-2 text-sm text-muted-foreground">Abre {slotsPerDay(agenda)} {slotsPerDay(agenda) === 1 ? 'turno' : 'turnos'} por día de atención.</p> : null}
          {state === 'rejected' && problems[index] ? <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">{problems[index]}</p> : null}
          <button type="button" className={`mt-3 ${quiet}`} onClick={() => edit((now) => now.filter((_, i) => i !== index))}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />Quitar<span className="sr-only"> el tipo de turno {index + 1}{agenda.name ? `, ${agenda.name}` : ''}</span></button>
        </fieldset></li>)}</ol> : <p className="mt-3 text-sm">Todavía no cargaste ningún tipo de turno.</p>}
      <fieldset className="mt-4"><legend className="text-sm font-semibold">Días sin atención (feriados, asuetos)</legend>
        {closed.length ? <ul className="mt-2 grid gap-2">{closed.map((day, index) => <li key={index} className="flex flex-wrap items-end gap-3">
          <label className="text-sm" htmlFor={`${id}-x-${index}`}>Día {index + 1}<input id={`${id}-x-${index}`} type="date" className={field} value={day}
            onChange={(event) => { setClosed((now) => now.map((other, i) => (i === index ? event.target.value : other))); setState('idle'); }} /></label>
          <button type="button" className={quiet} onClick={() => { setClosed((now) => now.filter((_, i) => i !== index)); setState('idle'); }}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />Quitar<span className="sr-only"> el día {index + 1}</span></button></li>)}</ul> : null}
        <button type="button" disabled={closed.length >= MAX_CLOSED} className={`mt-2 ${quiet}`} onClick={() => { setClosed((now) => [...now, '']); setState('idle'); }}>
          <Plus className="h-4 w-4" aria-hidden="true" />Agregar día sin atención</button>
      </fieldset>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" disabled={agendas.length >= MAX_AGENDAS} className={quiet} onClick={() => edit((now) => [...now, { ...BLANK }])}>
          <Plus className="h-4 w-4" aria-hidden="true" />Agregar tipo de turno</button>
        <button type="button" disabled={state === 'saving'} className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60" onClick={() => void save()}>{state === 'saving' ? 'Guardando…' : 'Guardar'}</button>
      </div>
      {refusal ? <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">{refusal}</p> : null}
      <p role="status" className="mt-2 min-h-5 text-sm">{state === 'saved' ? (agendas.length ? 'Guardado. Ya se pueden sacar turnos.' : 'Guardado. Ya no se ofrecen turnos.') : ''}</p>
      </> : null}
      {saved.length ? <div className="mt-2 rounded-md bg-muted p-3 text-sm"><p className="font-semibold">Página para sacar turno</p>
        <p className="break-all"><a className="inline-flex min-h-11 items-center underline" href={link} target="_blank" rel="noreferrer">{link}</a></p>
        <button type="button" className={`mt-2 ${quiet}`} onClick={() => void copy()}><Copy className="h-4 w-4" aria-hidden="true" />Copiar el enlace</button>
        <p role="status" className="mt-1 min-h-5">{copied ? 'Enlace copiado.' : ''}</p></div> : null}
      {saved.length ? <section className="mt-4" aria-labelledby={`${id}-desk`}><H3 id={`${id}-desk`} className="text-sm font-semibold">Quién viene</H3>
        {month && month.booked ? <p className="mt-1 text-sm text-muted-foreground" data-testid="appointments-month">Este mes: {month.booked} {month.booked === 1 ? 'turno pedido' : 'turnos pedidos'}
          {month.whatsapp ? `, ${month.whatsapp} desde WhatsApp` : ''}{month.cancelled ? `, ${month.cancelled} ${month.cancelled === 1 ? 'cancelado' : 'cancelados'}` : ''}.</p> : null}
        {saved.every((agenda) => !(counts[agenda.id ?? ''] ?? []).length) ? <p className="mt-1 text-sm">Nadie sacó turno para los próximos días.</p>
          : saved.map((agenda) => (counts[agenda.id ?? ''] ?? []).length ? <div key={agenda.id} className="mt-2"><p className="text-sm">{agenda.name}</p>
            <ul className="mt-1 flex flex-wrap gap-2">{counts[agenda.id ?? ''].map((day) => <li key={day.date}>
              <button type="button" className={`${quiet} aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground`} aria-pressed={desk?.agenda === agenda.id && desk?.date === day.date} onClick={() => void openDay(agenda.id ?? '', day.date)}>
                {day.label}: {day.count} {day.count === 1 ? 'turno' : 'turnos'}</button></li>)}</ul></div> : null)}
        {deskState === 'loading' ? <p role="status" className="mt-2 text-sm">Leyendo…</p> : null}
        {deskState === 'failed' ? <p role="alert" className="mt-2 text-sm">No se pudo leer o cancelar. Probá de nuevo.</p> : null}
        {desk ? <div className="mt-3" data-testid="appointments-desk">
          <div className="flex flex-wrap items-center justify-between gap-2"><H4 className="text-sm font-semibold first-letter:uppercase">{desk.label}</H4>
            {desk.bookings.length ? <button type="button" className={quiet} onClick={() => printDesk(deskDocument((agendas ?? []).find((agenda) => agenda.id === desk.agenda)?.name ?? '', desk.label, desk.bookings))}>
              <Printer className="h-4 w-4" aria-hidden="true" />Imprimir la lista</button> : null}</div>
          {desk.bookings.length ? <ol className="mt-1 divide-y divide-border border-y border-border">{desk.bookings.map((row) => <li key={row.id} className="grid gap-2 py-3 text-sm sm:grid-cols-[4rem_1fr_auto] sm:items-start">
            <span className="text-base font-semibold">{row.time}</span>
            <div><p className="text-base font-medium">{row.name}</p>
              <p className="text-muted-foreground">Documento termina en {row.document_end} · Código <span className="font-mono text-foreground">{row.code}</span></p></div>
            {asking === row.id ? <div role="group" aria-label={`Cancelar el turno de ${row.name}`} className="sm:max-w-xs"><p>{ui.staff_cancel_note}</p>
              <div className="mt-2 flex flex-wrap gap-2"><button type="button" className={quiet} onClick={() => void cancel(row)}>Sí, cancelar</button>
                <button type="button" className={quiet} onClick={() => setAsking(null)}>No</button></div></div>
              : <button type="button" className={`${quiet} justify-self-start`} onClick={() => setAsking(row.id)}>Cancelar<span className="sr-only"> el turno de {row.name}</span></button>}
          </li>)}</ol> : <p className="mt-1 text-sm">No queda nadie con turno ese día.</p>}</div> : null}
      </section> : null}
    </> : null}
  </>);
}
