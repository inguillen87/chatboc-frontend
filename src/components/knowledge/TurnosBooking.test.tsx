import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TurnosBooking, { TurnosCancel } from './TurnosBooking';
import { turnosWords } from './municipalTurnos';

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('@/utils/api', () => ({ apiFetch }));

const ui = turnosWords(null);
const LICENCIA = { id: 'licencia-de-conducir', name: 'Licencia de conducir', place: 'Av. Ejemplo 123', note: 'Traé tu documento.' };
const CASTRACION = { id: 'castraciones', name: 'Castraciones', place: '', note: '' };
const DAYS = { days: [{ date: '2026-12-31', label: 'jueves 31 de diciembre', slots: [{ time: '08:00', free: 2 }, { time: '08:30', free: 1 }] },
  { date: '2027-01-04', label: 'lunes 4 de enero', slots: [{ time: '09:00', free: 1 }] }] };
const BOOKING = { code: 'K7M2QP', agenda: 'Licencia de conducir', date: '2026-12-31', label: 'jueves 31 de diciembre', time: '08:30', place: 'Av. Ejemplo 123', note: 'Traé tu documento.' };

beforeEach(() => apiFetch.mockReset());
afterEach(cleanup);

describe('TurnosBooking', () => {
  it('walks a person from the procedure to the confirmed appointment, one step at a time', async () => {
    apiFetch.mockResolvedValueOnce(DAYS);
    render(<TurnosBooking tenantSlug="municipio-demo" organization="Municipio de Ejemplo" agendas={[LICENCIA, CASTRACION]} ui={ui} />);
    // Nothing is asked until the person says what the appointment is for.
    expect(apiFetch).not.toHaveBeenCalled();
    expect(screen.queryByRole('group', { name: /Elegí el día/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Licencia de conducir' }));
    expect(await screen.findByRole('group', { name: '2. Elegí el día' })).toBeInTheDocument();
    expect(apiFetch.mock.calls[0][0]).toBe('/api/public/tenants/municipio-demo/appointments/slots?agenda=licencia-de-conducir');
    expect(screen.getByText('Av. Ejemplo 123')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Elegí el día. Hay 2 días con turnos.');
    fireEvent.click(screen.getByRole('radio', { name: 'jueves 31 de diciembre' }));
    expect(screen.getByRole('status')).toHaveTextContent('Elegí el horario. Hay 2 horarios el jueves 31 de diciembre.');
    expect(screen.queryByLabelText('Nombre y apellido')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: '08:30' }));
    const confirm = screen.getByRole('button', { name: 'Confirmar turno' });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Nombre y apellido'), { target: { value: ' Ana Ejemplo ' } });
    fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '30111222' } });
    expect(screen.getByLabelText('Número de documento')).toHaveAccessibleDescription(/últimos tres números/);
    apiFetch.mockResolvedValueOnce({ booking: BOOKING });
    fireEvent.click(confirm);
    const done = await screen.findByRole('heading', { name: 'Turno confirmado' });
    await waitFor(() => expect(done).toHaveFocus());
    expect(apiFetch.mock.calls[1][1]).toMatchObject({ method: 'POST', body: { agenda: 'licencia-de-conducir', date: '2026-12-31', time: '08:30', name: 'Ana Ejemplo', document: '30111222' } });
    expect(apiFetch.mock.calls[1][1].body).not.toHaveProperty('via');
    expect(screen.getByText('K7M2QP')).toBeInTheDocument();
    // The code is also there letter by letter, for a screen reader.
    expect(screen.getByText('K, 7, M, 2, Q, P.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agregar a mi calendario' })).toBeInTheDocument();
    // The person can send the appointment to any chat they choose; the link carries the text and no recipient.
    const share = screen.getByRole('link', { name: /Enviar por WhatsApp/ });
    expect(share).toHaveAttribute('href', expect.stringMatching(/^https:\/\/wa\.me\/\?text=Turno%20confirmado%3A%20Licencia%20de%20conducir\./));
    expect(decodeURIComponent(share.getAttribute('href') ?? '')).toContain('Tu código: K7M2QP.');
    expect(share).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('starts on the days when there is a single procedure, and reads the hours again when the chosen one was just taken', async () => {
    apiFetch.mockResolvedValueOnce(DAYS);
    render(<TurnosBooking tenantSlug="municipio-demo" organization="" agendas={[LICENCIA]} ui={ui} via="wa" />);
    fireEvent.click(await screen.findByRole('radio', { name: 'jueves 31 de diciembre' }));
    fireEvent.click(screen.getByRole('radio', { name: '08:30' }));
    fireEvent.change(screen.getByLabelText('Nombre y apellido'), { target: { value: 'Ana Ejemplo' } });
    fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '30111222' } });
    apiFetch.mockRejectedValueOnce({ body: { reason_code: 'appointments_slot_taken' } });
    apiFetch.mockResolvedValueOnce({ days: [DAYS.days[1]] });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar turno' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ese horario se acaba de ocupar. Elegí otro.');
    // Arriving from a link handed on WhatsApp travels with the booking, so the organization can count it.
    expect(apiFetch.mock.calls[1][1].body).toMatchObject({ via: 'wa', time: '08:30' });
    await waitFor(() => expect(screen.queryByRole('radio', { name: 'jueves 31 de diciembre' })).not.toBeInTheDocument());
    expect(screen.getByRole('radio', { name: 'lunes 4 de enero' })).toBeInTheDocument();
    // What the person typed is still there for the next try.
    fireEvent.click(screen.getByRole('radio', { name: 'lunes 4 de enero' }));
    fireEvent.click(screen.getByRole('radio', { name: '09:00' }));
    expect(screen.getByLabelText('Nombre y apellido')).toHaveValue('Ana Ejemplo');
  });

  it('says so when there are no free appointments, and lets the person retry a failed reading', async () => {
    apiFetch.mockRejectedValueOnce(new Error('sin red'));
    render(<TurnosBooking tenantSlug="municipio-demo" organization="" agendas={[LICENCIA]} ui={ui} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos leer los turnos disponibles.');
    apiFetch.mockResolvedValueOnce({ days: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('No hay turnos disponibles en los próximos días.', { selector: 'p:not(.sr-only)' })).toBeInTheDocument();
  });
});

describe('TurnosBooking with its own backend', () => {
  it('asks the given backend instead of the server, uses the heading level it is given and shows the demo note', async () => {
    const backend = { slots: vi.fn(async () => DAYS.days), book: vi.fn(async () => ({ ...BOOKING, code: 'EJEMPLO' })) };
    render(<TurnosBooking tenantSlug="demo" organization="" agendas={[LICENCIA]} ui={ui} backend={backend} headingLevel={3} demoNote="Demostración: no se guardó nada." />);
    expect(screen.getByRole('heading', { level: 3, name: 'Sacar un turno' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('radio', { name: 'jueves 31 de diciembre' }));
    fireEvent.click(screen.getByRole('radio', { name: '08:30' }));
    fireEvent.change(screen.getByLabelText('Nombre y apellido'), { target: { value: 'Ana Ejemplo' } });
    fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '30111222' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar turno' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Turno confirmado' })).toBeInTheDocument();
    expect(backend.book).toHaveBeenCalledWith({ agenda: 'licencia-de-conducir', date: '2026-12-31', time: '08:30', name: 'Ana Ejemplo', document: '30111222' });
    expect(apiFetch).not.toHaveBeenCalled();
    expect(screen.getByText('Demostración: no se guardó nada.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Agregar a mi calendario' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Enviar por WhatsApp/ })).not.toBeInTheDocument();
  });
});

describe('TurnosCancel', () => {
  it('cancels with the code and the document, and explains a refusal', async () => {
    const onCancelled = vi.fn();
    render(<TurnosCancel tenantSlug="municipio-demo" ui={ui} onCancelled={onCancelled} />);
    const button = screen.getByRole('button', { name: 'Cancelar turno' });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Tu código'), { target: { value: ' k7m2qp ' } });
    fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '30111999' } });
    apiFetch.mockRejectedValueOnce({ body: { reason_code: 'appointments_booking_unknown' } });
    fireEvent.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('No encontramos un turno con ese código y ese documento.');
    expect(onCancelled).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '30111222' } });
    apiFetch.mockResolvedValueOnce({ cancelled: true });
    fireEvent.click(button);
    expect(await screen.findByText('Turno cancelado. El horario quedó libre para otra persona.')).toBeInTheDocument();
    expect(onCancelled).toHaveBeenCalledTimes(1);
    expect(apiFetch.mock.calls[1]).toEqual(['/api/public/tenants/municipio-demo/appointments/cancel', expect.objectContaining({ method: 'POST', body: { code: 'k7m2qp', document: '30111222' } })]);
  });
});
