import { apiFetch } from '@/utils/api';
import { knowledgeEndpoint } from './institutionalAssistantContract';

/** What anybody may know about an agenda: what it is for, where, what to bring. */
export type PublicAgenda = { id: string; name: string; place: string; note: string };
/** An agenda as the team edits it. `days` are weekdays, Monday 0 to Sunday 6. */
export type Agenda = { id?: string; name: string; place: string; note: string; days: number[]; start: string; end: string; every: number; capacity: number; ahead: number };
export type SlotDay = { date: string; label: string; slots: { time: string; free: number }[] };
export type Booking = { code: string; agenda: string; date: string; label: string; time: string; place: string; note: string };
export type DayCount = { date: string; label: string; count: number };
export type DeskBooking = { id: number; time: string; name: string; document_end: string; code: string };
export type TurnosUi = Record<string, string>;

/** Fallback words, used only when the server sends none. The server's words win (white label). */
const WORDS: TurnosUi = {
  title: 'Sacar un turno', choose_agenda: '¿Para qué es el turno?', choose_day: 'Elegí el día', choose_time: 'Elegí el horario', your_data: 'Tus datos',
  name: 'Nombre y apellido', document: 'Número de documento', confirm: 'Confirmar turno',
  privacy: 'Guardamos tu nombre y los últimos tres números de tu documento para reconocerte cuando llegues. Se borran 30 días después del turno.',
  booked: 'Turno confirmado', code: 'Tu código', keep_code: 'Anotalo o sacale una foto: lo vas a mostrar cuando llegues y sirve para cancelar.',
  no_slots: 'No hay turnos disponibles en los próximos días.', empty: 'Todavía no hay turnos para sacar por acá.',
  cancel_title: 'Cancelar un turno', cancel: 'Cancelar turno', cancelled: 'Turno cancelado. El horario quedó libre para otra persona.',
  slot_taken: 'Ese horario se acaba de ocupar. Elegí otro.', already_booked: 'Ya tenés un turno para esto. Para cambiarlo, cancelá el anterior con tu código.',
  invalid_name: 'Escribí tu nombre y apellido, solo con letras.', invalid_document: 'El documento lleva solo números, entre 6 y 10.',
  booking_unknown: 'No encontramos un turno con ese código y ese documento.', unavailable: 'No pudimos guardar el turno en este momento. Probá de nuevo en unos minutos.',
  agenda_has_bookings: 'Todavía hay personas con turno para eso. Cancelá esos turnos antes de quitarlo.',
  staff_cancel_note: 'Al cancelar desde acá no se le avisa a la persona: no guardamos su teléfono.',
  add_calendar: 'Agregar a mi calendario', copy_code: 'Copiar el código', code_copied: 'Código copiado.', searching: 'Buscando turnos…',
  slots_failed: 'No pudimos leer los turnos disponibles.', retry: 'Reintentar', saving: 'Guardando…', cancelling: 'Cancelando…', at: 'a las',
  share_whatsapp: 'Enviar por WhatsApp',
};
const REASONS: Record<string, string> = {
  appointments_slot_taken: 'slot_taken', appointments_slot_unknown: 'slot_taken', appointments_already_booked: 'already_booked', appointments_invalid_name: 'invalid_name',
  appointments_invalid_document: 'invalid_document', appointments_booking_unknown: 'booking_unknown', appointments_agenda_has_bookings: 'agenda_has_bookings',
};
const ASKS = new Set(['turno', 'turnos', 'sacar turno', 'sacar un turno', 'quiero un turno', 'quiero turno', 'pedir turno', 'pedir un turno', 'necesito un turno',
  'necesito turno', 'quiero sacar un turno', 'quiero sacar turno', 'reservar turno', 'reservar un turno']);

const str = (value: unknown, limit: number, empty = false): value is string => typeof value === 'string' && value.length <= limit && (empty || value.length > 0);
const whole = (value: unknown, low: number, high: number): value is number => Number.isInteger(value) && (value as number) >= low && (value as number) <= high;
const clock = (value: unknown): value is string => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const day = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** The server's words over the fallbacks; anything that is not a short text is ignored. */
export function turnosWords(ui: unknown): TurnosUi {
  const words = { ...WORDS };
  if (ui && typeof ui === 'object') for (const [key, value] of Object.entries(ui as Record<string, unknown>)) if (str(value, 300)) words[key] = value;
  return words;
}

export function parsePublicAgendas(value: unknown): PublicAgenda[] {
  const agendas = (value as { agendas?: unknown } | null)?.agendas;
  if (!Array.isArray(agendas) || agendas.length > 12 || !agendas.every((agenda) => agenda && str(agenda.id, 30) && str(agenda.name, 60) && str(agenda.place, 120, true) && str(agenda.note, 200, true)))
    throw new Error('appointments_invalid');
  return agendas.map((agenda: PublicAgenda) => ({ id: agenda.id, name: agenda.name, place: agenda.place, note: agenda.note }));
}

export function parseAgendas(value: unknown): { agendas: Agenda[]; closed: string[] } {
  const body = value as { agendas?: unknown; closed?: unknown } | null;
  const closed = body?.closed ?? [];
  parsePublicAgendas(body);
  if (!Array.isArray(closed) || closed.length > 80 || !closed.every(day) || !(body!.agendas as Agenda[]).every((agenda) => Array.isArray(agenda.days) && agenda.days.every((d) => whole(d, 0, 6))
    && clock(agenda.start) && clock(agenda.end) && whole(agenda.every, 5, 240) && whole(agenda.capacity, 1, 20) && whole(agenda.ahead, 1, 60))) throw new Error('appointments_invalid');
  return { closed: [...closed], agendas: (body!.agendas as Agenda[]).map((agenda) => ({ id: agenda.id, name: agenda.name, place: agenda.place, note: agenda.note,
    days: [...agenda.days], start: agenda.start, end: agenda.end, every: agenda.every, capacity: agenda.capacity, ahead: agenda.ahead })) };
}

export function parseDays(value: unknown): SlotDay[] {
  const days = (value as { days?: unknown } | null)?.days;
  if (!Array.isArray(days) || days.length > 62 || !days.every((item) => item && day(item.date) && str(item.label, 60) && Array.isArray(item.slots) && item.slots.length > 0 && item.slots.length <= 96
    && item.slots.every((slot: { time?: unknown; free?: unknown }) => slot && clock(slot.time) && whole(slot.free, 1, 20)))) throw new Error('appointments_invalid');
  return days.map((item: SlotDay) => ({ date: item.date, label: item.label, slots: item.slots.map((slot) => ({ time: slot.time, free: slot.free })) }));
}

export function parseBooking(value: unknown): Booking {
  const booking = (value as { booking?: Booking } | null)?.booking;
  if (!booking || !str(booking.code, 8) || !/^[A-Z0-9]+$/.test(booking.code) || !str(booking.agenda, 60) || !day(booking.date) || !str(booking.label, 60) || !clock(booking.time)
    || !str(booking.place, 120, true) || !str(booking.note, 200, true)) throw new Error('appointments_invalid');
  return { code: booking.code, agenda: booking.agenda, date: booking.date, label: booking.label, time: booking.time, place: booking.place, note: booking.note };
}

export function parseCounts(value: unknown): Record<string, DayCount[]> {
  const counts = (value as { counts?: unknown } | null)?.counts;
  const result: Record<string, DayCount[]> = {};
  if (!counts || typeof counts !== 'object') return result;
  for (const [agenda, days] of Object.entries(counts as Record<string, unknown>)) {
    if (Array.isArray(days) && days.every((item) => item && day(item.date) && str(item.label, 60) && whole(item.count, 1, 100000)))
      result[agenda] = days.map((item: DayCount) => ({ date: item.date, label: item.label, count: item.count }));
  }
  return result;
}

/** This month's count for the panel; null when the server sent none or it is not three whole numbers. */
export function parseMonth(value: unknown): { booked: number; whatsapp: number; cancelled: number } | null {
  const month = (value as { month?: { booked?: unknown; whatsapp?: unknown; cancelled?: unknown } } | null)?.month;
  return month && whole(month.booked, 0, 1e6) && whole(month.whatsapp, 0, 1e6) && whole(month.cancelled, 0, 1e6)
    ? { booked: month.booked, whatsapp: month.whatsapp, cancelled: month.cancelled } : null;
}

export function parseDeskDay(value: unknown): { label: string; bookings: DeskBooking[] } {
  const body = value as { label?: unknown; bookings?: unknown } | null;
  if (!body || !str(body.label, 60) || !Array.isArray(body.bookings) || !body.bookings.every((row) => row && whole(row.id, 1, Number.MAX_SAFE_INTEGER) && clock(row.time) && str(row.name, 80)
    && str(row.document_end, 3) && str(row.code, 8))) throw new Error('appointments_invalid');
  return { label: body.label, bookings: body.bookings.map((row: DeskBooking) => ({ id: row.id, time: row.time, name: row.name, document_end: row.document_end, code: row.code })) };
}

export const turnosEndpoint = (tenantSlug: string, mode: 'admin' | 'public') => knowledgeEndpoint(tenantSlug, mode).replace(/\/institutional-assistant$/, '/appointments');
export const turnosRequest = (tenantSlug: string) => ({ tenantSlug, singleAttempt: true, omitEntityToken: true, omitChatSessionId: true });
/** The public page where a person books. */
export const turnosPath = (tenantSlug: string) => `/t/${encodeURIComponent(tenantSlug)}/turnos`;

/** True when a short message is, whole, a request for an appointment. The same rule the server applies on WhatsApp. */
export function asksForAppointments(question: string): boolean {
  if (question.length > 40) return false;
  return ASKS.has(question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim());
}

/** The agendas this organization offers, or none when it offers none or they cannot be read. Never throws. */
export async function readAppointments(tenantSlug: string): Promise<{ agendas: PublicAgenda[]; ui: TurnosUi }> {
  try {
    const body = await apiFetch(turnosEndpoint(tenantSlug, 'public'), turnosRequest(tenantSlug));
    return { agendas: parsePublicAgendas(body), ui: turnosWords((body as { ui?: unknown }).ui) };
  } catch { return { agendas: [], ui: turnosWords(null) }; }
}

/** Why a request was refused, in the organization's words; the general message for anything unexpected. */
export function turnosProblem(ui: TurnosUi, error: unknown): string {
  const code = (error as { body?: { reason_code?: unknown } } | null)?.body?.reason_code;
  const reason = typeof code === 'string' ? REASONS[code] : undefined;
  return ui[reason ?? 'unavailable'] ?? WORDS.unavailable;
}

/** The booking in one line, for the person to send to themselves or to whoever goes with them. */
export function bookingText(booking: Booking, ui: TurnosUi): string {
  return [`${ui.booked}: ${booking.agenda}.`, `${booking.label.charAt(0).toUpperCase()}${booking.label.slice(1)}, ${ui.at} ${booking.time}.`, booking.place ? `${booking.place}.` : '',
    booking.note, `${ui.code}: ${booking.code}.`].filter(Boolean).join(' ');
}

/** A calendar file for the booking. Argentina keeps UTC−3 all year, so the hour is written in UTC and every calendar shows it right. */
export function calendarFile(booking: Booking, organization: string): string {
  const [year, month, dayOfMonth] = booking.date.split('-').map(Number);
  const [hour, minute] = booking.time.split(':').map(Number);
  const start = new Date(Date.UTC(year, month - 1, dayOfMonth, hour + 3, minute));
  const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const text = (value: string) => value.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Chatboc//Turnos//ES', 'BEGIN:VEVENT', `UID:${booking.code}-${booking.date}@turnos.chatboc.ar`, `DTSTAMP:${stamp(start)}`,
    `DTSTART:${stamp(start)}`, `DTEND:${stamp(new Date(start.getTime() + 30 * 60000))}`, `SUMMARY:${text(`Turno: ${booking.agenda}`)}`,
    ...(booking.place ? [`LOCATION:${text(booking.place)}`] : []),
    `DESCRIPTION:${text([organization, `Código ${booking.code}`, booking.note].filter(Boolean).join('. '))}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
