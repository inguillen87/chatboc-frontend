import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CalendarCheck, CalendarPlus, Check, Copy, MapPin, MessageCircle } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { bookingText, calendarFile, parseBooking, parseDays, turnosEndpoint, turnosProblem, turnosRequest, type Booking, type PublicAgenda, type SlotDay, type TurnosUi } from './municipalTurnos';

const FIELD = 'mt-1 h-12 w-full rounded-md border border-slate-500 bg-background px-3 text-base text-foreground dark:border-slate-400';
const PRIMARY = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-primary px-6 text-base font-semibold text-primary-foreground disabled:opacity-60';
const QUIET = 'inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-500 px-4 text-sm font-semibold dark:border-slate-400';

/** One choice of a group, as a large target. The native radio keeps the arrow keys and what a screen reader says. */
function Choice({ name, value, chosen, onChoose, children }: { name: string; value: string; chosen: boolean; onChoose: () => void; children: ReactNode }) {
  return <label className="cursor-pointer">
    <input type="radio" name={name} value={value} checked={chosen} onChange={onChoose} className="peer sr-only" />
    <span className={`flex min-h-12 items-center gap-2 rounded-md border px-4 py-2 text-base peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring ${
      chosen ? 'border-primary bg-primary font-semibold text-primary-foreground' : 'border-slate-500 bg-background text-foreground dark:border-slate-400'}`}>
      {chosen ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}{children}</span>
  </label>;
}

/** Where the free hours come from and where a booking goes. The demo passes its own, which stores nothing. */
export type TurnosBackend = {
  slots: (agendaId: string) => Promise<SlotDay[]>;
  book: (command: { agenda: string; date: string; time: string; name: string; document: string }) => Promise<Booking>;
};

/**
 * A person books an appointment: what for, which day, which hour, and who they are. Each step appears when the one
 * before is answered, and a quiet status line tells a screen reader what just appeared, without moving the focus
 * while the person is still choosing with the arrow keys.
 */
export default function TurnosBooking({ tenantSlug, organization, agendas, ui, backend, headingLevel = 2, demoNote, via }: {
  tenantSlug: string; organization: string; agendas: PublicAgenda[]; ui: TurnosUi; backend?: TurnosBackend; headingLevel?: 2 | 3; demoNote?: string;
  /** Set when the person arrived from a link handed on WhatsApp: the organization counts it. Nothing about the person. */
  via?: 'wa';
}) {
  const id = useId();
  const Heading = `h${headingLevel}` as 'h2' | 'h3';
  const [agendaId, setAgendaId] = useState(agendas.length === 1 ? agendas[0].id : '');
  const [days, setDays] = useState<SlotDay[] | null>(null);
  const [daysState, setDaysState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [name, setName] = useState('');
  const [document, setDocument] = useState('');
  const [state, setState] = useState<'idle' | 'sending'>('idle');
  const [problem, setProblem] = useState('');
  const [said, setSaid] = useState('');
  const [booked, setBooked] = useState<Booking | null>(null);
  const [copied, setCopied] = useState(false);
  const [round, setRound] = useState(0);
  const done = useRef<HTMLHeadingElement>(null);
  const agenda = agendas.find((item) => item.id === agendaId) ?? null;
  const chosenDay = days?.find((item) => item.date === date) ?? null;

  useEffect(() => {
    if (!agendaId) return undefined;
    let current = true;
    setDays(null); setDate(''); setTime(''); setDaysState('loading');
    (backend ? backend.slots(agendaId) : apiFetch(`${turnosEndpoint(tenantSlug, 'public')}/slots?agenda=${encodeURIComponent(agendaId)}`, turnosRequest(tenantSlug)).then(parseDays)).then((found) => {
      if (!current) return;
      setDays(found); setDaysState('idle');
      setSaid(found.length ? `${ui.choose_day}. ${found.length === 1 ? 'Hay 1 día con turnos.' : `Hay ${found.length} días con turnos.`}` : ui.no_slots);
    }).catch(() => { if (current) setDaysState('failed'); });
    return () => { current = false; };
  }, [agendaId, round, tenantSlug, ui.choose_day, ui.no_slots]); // eslint-disable-line react-hooks/exhaustive-deps -- the backend is fixed for the life of the form
  useEffect(() => { if (booked) done.current?.focus(); }, [booked]);

  const chooseDay = (item: SlotDay) => {
    setDate(item.date); setTime(''); setProblem('');
    setSaid(`${ui.choose_time}. ${item.slots.length === 1 ? 'Hay 1 horario' : `Hay ${item.slots.length} horarios`} el ${item.label}.`);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!agenda || !date || !time || state === 'sending') return;
    setState('sending'); setProblem('');
    try {
      const command = { agenda: agenda.id, date, time, name: name.trim(), document: document.trim() };
      setBooked(backend ? await backend.book(command) : parseBooking(await apiFetch(turnosEndpoint(tenantSlug, 'public'), { ...turnosRequest(tenantSlug), method: 'POST', body: via ? { ...command, via } : command })));
    } catch (error) {
      setProblem(turnosProblem(ui, error));
      // The hour may be gone: read the free hours again so the person chooses among what is left.
      setRound((now) => now + 1);
    } finally { setState('idle'); }
  };
  const download = () => {
    if (!booked) return;
    const url = URL.createObjectURL(new Blob([calendarFile(booked, organization)], { type: 'text/calendar' }));
    const link = window.document.createElement('a');
    link.href = url; link.download = `turno-${booked.date}.ics`; link.click();
    URL.revokeObjectURL(url);
  };
  const copy = async () => {
    if (!booked) return;
    try { await navigator.clipboard.writeText(booked.code); setCopied(true); } catch { setCopied(false); }
  };

  if (booked) return <section aria-labelledby={`${id}-done`} className="rounded-xl border border-border bg-card p-5 sm:p-6" data-testid="turno-confirmado">
    <Heading id={`${id}-done`} ref={done} tabIndex={-1} className="flex scroll-mt-28 items-center gap-2 text-2xl font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
      <CalendarCheck className="h-6 w-6 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />{ui.booked}</Heading>
    <p className="mt-3 text-lg"><strong>{booked.agenda}</strong></p>
    <p className="mt-1 text-lg first-letter:uppercase">{booked.label}, {ui.at} {booked.time}.</p>
    {booked.place ? <div className="mt-1 flex items-start gap-2 text-base"><MapPin className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" /><p>{booked.place}</p></div> : null}
    {booked.note ? <p className="mt-2 text-base">{booked.note}</p> : null}
    <div className="mt-5 rounded-lg border-2 border-dashed border-slate-500 p-4 dark:border-slate-400">
      <p className="text-sm font-semibold">{ui.code}</p>
      <p className="mt-1 font-mono text-4xl font-bold tracking-[0.2em]" aria-hidden="true">{booked.code}</p>
      {/* Read letter by letter: a screen reader would otherwise try to pronounce the code as a word. */}
      <p className="sr-only">{booked.code.split('').join(', ')}.</p>
      <p className="mt-2 text-sm">{ui.keep_code}</p>
    </div>
    {demoNote ? <p className="mt-4 rounded-md bg-muted p-3 text-sm">{demoNote}</p> : <>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className={QUIET} onClick={download}><CalendarPlus className="h-4 w-4" aria-hidden="true" />{ui.add_calendar}</button>
        <button type="button" className={QUIET} onClick={() => void copy()}><Copy className="h-4 w-4" aria-hidden="true" />{ui.copy_code}</button>
        {/* The person chooses the chat: their own, or the relative who will take them. Nothing is sent by us. */}
        <a className={QUIET} href={`https://wa.me/?text=${encodeURIComponent(bookingText(booked, ui))}`} target="_blank" rel="noopener noreferrer">
          <MessageCircle className="h-4 w-4" aria-hidden="true" />{ui.share_whatsapp}<span className="sr-only"> (se abre en otra pestaña)</span></a>
      </div>
      <p role="status" className="mt-2 min-h-5 text-sm">{copied ? ui.code_copied : ''}</p>
    </>}
  </section>;

  return <section aria-labelledby={`${id}-title`} data-testid="turnos-booking">
    <Heading id={`${id}-title`} className="text-2xl font-semibold">{ui.title}</Heading>
    <form className="mt-4 grid gap-6" onSubmit={(event) => void submit(event)} noValidate>
      <fieldset>
        <legend className="text-lg font-semibold">1. {ui.choose_agenda}</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">{agendas.map((item) => <Choice key={item.id} name={`${id}-agenda`} value={item.id} chosen={item.id === agendaId}
          onChoose={() => { setAgendaId(item.id); setProblem(''); }}>{item.name}</Choice>)}</div>
        {agenda && (agenda.place || agenda.note) ? <div className="mt-3 rounded-md bg-muted p-3 text-base">
          {agenda.place ? <div className="flex items-start gap-2"><MapPin className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" /><p>{agenda.place}</p></div> : null}
          {agenda.note ? <p className={agenda.place ? 'mt-1' : ''}>{agenda.note}</p> : null}</div> : null}
      </fieldset>
      {daysState === 'loading' ? <p role="status" className="text-base">{ui.searching}</p> : null}
      {daysState === 'failed' ? <div role="alert" className="text-base"><p>{ui.slots_failed}</p>
        <button type="button" className={`mt-2 ${QUIET}`} onClick={() => setRound((now) => now + 1)}>{ui.retry}</button></div> : null}
      {days && !days.length ? <p className="rounded-md bg-muted p-3 text-base">{ui.no_slots}</p> : null}
      {days?.length ? <fieldset>
        <legend className="text-lg font-semibold">2. {ui.choose_day}</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{days.map((item) => <Choice key={item.date} name={`${id}-day`} value={item.date} chosen={item.date === date}
          onChoose={() => chooseDay(item)}><span className="first-letter:uppercase">{item.label}</span></Choice>)}</div>
      </fieldset> : null}
      {chosenDay ? <fieldset>
        <legend className="text-lg font-semibold">3. {ui.choose_time}</legend>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">{chosenDay.slots.map((slot) => <Choice key={slot.time} name={`${id}-time`} value={slot.time} chosen={slot.time === time}
          onChoose={() => { setTime(slot.time); setProblem(''); setSaid(`${ui.your_data}.`); }}>{slot.time}</Choice>)}</div>
      </fieldset> : null}
      {chosenDay && time ? <fieldset>
        <legend className="text-lg font-semibold">4. {ui.your_data}</legend>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <label className="text-base" htmlFor={`${id}-name`}>{ui.name}<input id={`${id}-name`} className={FIELD} value={name} maxLength={80} autoComplete="name" required
            onChange={(event) => setName(event.target.value)} /></label>
          <label className="text-base" htmlFor={`${id}-doc`}>{ui.document}<input id={`${id}-doc`} className={FIELD} value={document} maxLength={14} inputMode="numeric" autoComplete="off" required
            aria-describedby={`${id}-privacy`} onChange={(event) => setDocument(event.target.value)} /></label>
        </div>
        <p id={`${id}-privacy`} className="mt-3 text-sm text-muted-foreground">{ui.privacy}</p>
        <p className="mt-4 rounded-md bg-muted p-3 text-base"><strong>{agenda?.name}</strong>: <span>{chosenDay.label}</span>, {ui.at} {time}.</p>
        <button type="submit" disabled={state === 'sending' || !name.trim() || !document.trim()} className={`mt-4 ${PRIMARY}`}>{state === 'sending' ? ui.saving : ui.confirm}</button>
      </fieldset> : null}
      {problem ? <p role="alert" className="rounded-md border border-red-700 p-3 text-base font-medium text-red-800 dark:border-red-300 dark:text-red-200">{problem}</p> : null}
      <p role="status" className="sr-only">{said}</p>
    </form>
  </section>;
}

/** A person cancels with the code they were given and their document. The slot goes back to everybody. */
export function TurnosCancel({ tenantSlug, ui, onCancelled }: { tenantSlug: string; ui: TurnosUi; onCancelled?: () => void }) {
  const id = useId();
  const [code, setCode] = useState('');
  const [document, setDocument] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [problem, setProblem] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (state === 'sending') return;
    setState('sending'); setProblem('');
    try {
      await apiFetch(`${turnosEndpoint(tenantSlug, 'public')}/cancel`, { ...turnosRequest(tenantSlug), method: 'POST', body: { code: code.trim(), document: document.trim() } });
      setState('done'); setCode(''); setDocument(''); onCancelled?.();
    } catch (error) { setProblem(turnosProblem(ui, error)); setState('idle'); }
  };
  return <details className="rounded-xl border border-border bg-card p-4" data-testid="turnos-cancel">
    <summary className="flex min-h-11 cursor-pointer items-center text-base font-semibold">{ui.cancel_title}</summary>
    <form className="mt-3 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={(event) => void submit(event)} noValidate>
      <label className="text-base" htmlFor={`${id}-code`}>{ui.code}<input id={`${id}-code`} className={`${FIELD} font-mono uppercase tracking-widest`} value={code} maxLength={8} autoComplete="off"
        autoCapitalize="characters" required onChange={(event) => { setCode(event.target.value); setState('idle'); }} /></label>
      <label className="text-base" htmlFor={`${id}-cdoc`}>{ui.document}<input id={`${id}-cdoc`} className={FIELD} value={document} maxLength={14} inputMode="numeric" autoComplete="off" required
        onChange={(event) => { setDocument(event.target.value); setState('idle'); }} /></label>
      <button type="submit" disabled={state === 'sending' || !code.trim() || !document.trim()} className={QUIET}>{state === 'sending' ? ui.cancelling : ui.cancel}</button>
    </form>
    {problem ? <p role="alert" className="mt-3 text-base font-medium text-red-800 dark:text-red-200">{problem}</p> : null}
    <p role="status" className="mt-2 min-h-5 text-base">{state === 'done' ? ui.cancelled : ''}</p>
  </details>;
}
