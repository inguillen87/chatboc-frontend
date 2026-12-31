import { describe, expect, it } from 'vitest';
import { asksForAppointments, bookingText, calendarFile, parseMonth, parseAgendas, parseBooking, parseCounts, parseDays, parseDeskDay, parsePublicAgendas, turnosPath, turnosProblem, turnosWords } from './municipalTurnos';

const AGENDA = { id: 'licencia-de-conducir', name: 'Licencia de conducir', place: 'Av. Ejemplo 123', note: '', days: [0, 1, 2, 3, 4], start: '08:00', end: '12:00', every: 30, capacity: 2, ahead: 14 };
const BOOKING = { code: 'K7M2QP', agenda: 'Licencia de conducir', date: '2026-12-31', label: 'jueves 31 de diciembre', time: '08:30', place: 'Av. Ejemplo 123, oficina 2', note: 'Traé tu documento; y una foto.' };

describe('appointments contract', () => {
  it('asks for an appointment only when the whole short message is that request', () => {
    for (const text of ['turno', 'TURNOS', '¿Quiero sacar un turno?', 'necesito un turno', ' Sacar turno ']) expect(asksForAppointments(text)).toBe(true);
    for (const text of ['turno para la licencia', 'perdí mi turno de ayer', 'farmacia de turno', 'hola', '', 'turno '.repeat(12)]) expect(asksForAppointments(text)).toBe(false);
    expect(turnosPath('municipio demo')).toBe('/t/municipio%20demo/turnos');
  });

  it('accepts only the shapes it knows how to show', () => {
    expect(parsePublicAgendas({ agendas: [AGENDA] })).toEqual([{ id: AGENDA.id, name: AGENDA.name, place: AGENDA.place, note: '' }]);
    expect(parseAgendas({ agendas: [AGENDA], closed: ['2027-01-01'] })).toEqual({ agendas: [AGENDA], closed: ['2027-01-01'] });
    expect(parseAgendas({ agendas: [] })).toEqual({ agendas: [], closed: [] });
    for (const bad of [null, {}, { agendas: [{ ...AGENDA, name: '' }] }, { agendas: [{ ...AGENDA, start: '8' }] }, { agendas: [{ ...AGENDA, days: [9] }] }, { agendas: [AGENDA], closed: ['mañana'] }])
      expect(() => parseAgendas(bad)).toThrow();
    const days = { days: [{ date: '2026-12-31', label: 'jueves 31 de diciembre', slots: [{ time: '08:00', free: 2 }] }] };
    expect(parseDays(days)).toEqual(days.days);
    expect(parseDays({ days: [] })).toEqual([]);
    for (const bad of [null, { days: [{ date: '31/12', label: 'x', slots: [{ time: '08:00', free: 1 }] }] }, { days: [{ date: '2026-12-31', label: 'x', slots: [] }] },
      { days: [{ date: '2026-12-31', label: 'x', slots: [{ time: '08:00', free: 0 }] }] }]) expect(() => parseDays(bad)).toThrow();
    expect(parseBooking({ booking: BOOKING })).toEqual(BOOKING);
    for (const bad of [null, {}, { booking: { ...BOOKING, code: 'k7' } }, { booking: { ...BOOKING, time: 'pronto' } }]) expect(() => parseBooking(bad)).toThrow();
    expect(parseCounts({ counts: { a: [{ date: '2026-12-31', label: 'jueves 31 de diciembre', count: 3 }], rota: 'x' } })).toEqual({ a: [{ date: '2026-12-31', label: 'jueves 31 de diciembre', count: 3 }] });
    expect(parseCounts(null)).toEqual({});
    expect(parseMonth({ month: { booked: 3, whatsapp: 1, cancelled: 0 } })).toEqual({ booked: 3, whatsapp: 1, cancelled: 0 });
    expect(parseMonth({ month: { booked: '3' } })).toBeNull();
    expect(parseMonth({})).toBeNull();
    const desk = { label: 'jueves 31 de diciembre', bookings: [{ id: 4, time: '08:30', name: 'Ana Ejemplo', document_end: '222', code: 'K7M2QP' }] };
    expect(parseDeskDay(desk)).toEqual(desk);
    expect(() => parseDeskDay({ label: 'x', bookings: [{ id: 4, time: '08:30', name: 'Ana Ejemplo', document_end: '30111222', code: 'K7M2QP' }] })).toThrow();
  });

  it('uses the server words over its own and explains a refusal in them', () => {
    const ui = turnosWords({ title: 'Pedir turno', slot_taken: 'Ese horario ya no está.', roto: 7 });
    expect(ui.title).toBe('Pedir turno');
    expect(ui.confirm).toBe('Confirmar turno');
    expect(ui.roto).toBeUndefined();
    expect(turnosProblem(ui, { body: { reason_code: 'appointments_slot_taken' } })).toBe('Ese horario ya no está.');
    expect(turnosProblem(ui, { body: { reason_code: 'appointments_already_booked' } })).toContain('Ya tenés un turno');
    expect(turnosProblem(ui, new Error('sin red'))).toBe(ui.unavailable);
    expect(turnosProblem(ui, null)).toBe(ui.unavailable);
  });

  it('writes the booking in one line to send by message', () => {
    expect(bookingText(BOOKING, turnosWords(null))).toBe('Turno confirmado: Licencia de conducir. Jueves 31 de diciembre, a las 08:30. Av. Ejemplo 123, oficina 2. Traé tu documento; y una foto. Tu código: K7M2QP.');
    expect(bookingText({ ...BOOKING, place: '', note: '' }, turnosWords(null))).toBe('Turno confirmado: Licencia de conducir. Jueves 31 de diciembre, a las 08:30. Tu código: K7M2QP.');
  });

  it('writes a calendar file with the hour in UTC and the text escaped', () => {
    const file = calendarFile(BOOKING, 'Municipio de Ejemplo');
    expect(file.split('\r\n')).toEqual(expect.arrayContaining(['BEGIN:VCALENDAR', 'DTSTART:20261231T113000Z', 'DTEND:20261231T120000Z', 'SUMMARY:Turno: Licencia de conducir',
      'LOCATION:Av. Ejemplo 123\\, oficina 2', 'DESCRIPTION:Municipio de Ejemplo. Código K7M2QP. Traé tu documento\\; y una foto.', 'END:VCALENDAR']));
    // A late hour crosses midnight in UTC and the date follows it.
    expect(calendarFile({ ...BOOKING, time: '22:30' }, '')).toContain('DTSTART:20270101T013000Z');
  });
});
