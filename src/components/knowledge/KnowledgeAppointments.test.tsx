import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import KnowledgeAppointments, { agendaProblem, deskDocument, slotsPerDay } from './KnowledgeAppointments';
import type { KnowledgeWorkspace } from './institutionalAssistantContract';
import type { Agenda } from './municipalTurnos';

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('@/utils/api', () => ({ apiFetch }));

const workspace = { tenant: { id: 7, slug: 'municipio-demo' } } as unknown as KnowledgeWorkspace;
const open = () => { const card = screen.getByTestId('appointments') as HTMLDetailsElement; card.open = true; fireEvent(card, new Event('toggle')); };
const LICENCIA: Agenda = { id: 'licencia-de-conducir', name: 'Licencia de conducir', place: 'Av. Ejemplo 123', note: '', days: [0, 1, 2, 3, 4], start: '08:00', end: '12:00', every: 30, capacity: 2, ahead: 14 };

beforeEach(() => apiFetch.mockReset());
afterEach(cleanup);

describe('KnowledgeAppointments', () => {
  it('asks nothing until it is opened, then loads, validates in words and saves the agendas', async () => {
    apiFetch.mockResolvedValueOnce({ agendas: [], closed: [], counts: {} });
    render(<KnowledgeAppointments workspace={workspace} />);
    expect(apiFetch).not.toHaveBeenCalled();
    open();
    expect(await screen.findByText('Todavía no cargaste ningún tipo de turno.')).toBeInTheDocument();
    expect(apiFetch.mock.calls[0][0]).toBe('/api/admin/tenants/municipio-demo/appointments');
    fireEvent.click(screen.getByRole('button', { name: 'Agregar tipo de turno' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Falta para qué es el turno.');
    expect(apiFetch).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText('Para qué es el turno'), { target: { value: ' Licencia de conducir ' } });
    fireEvent.change(screen.getByLabelText('Dónde se atiende'), { target: { value: 'Av. Ejemplo 123' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'sábado' }));
    fireEvent.change(screen.getByLabelText('Personas por horario'), { target: { value: '2' } });
    expect(screen.getByText('Abre 16 turnos por día de atención.')).toBeInTheDocument();
    apiFetch.mockResolvedValueOnce({ agendas: [{ ...LICENCIA, days: [0, 1, 2, 3, 4, 5] }], closed: [], counts: {} });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(screen.getByText('Guardado. Ya se pueden sacar turnos.')).toBeInTheDocument());
    const [url, options] = apiFetch.mock.calls[1];
    expect(url).toBe('/api/admin/tenants/municipio-demo/appointments');
    expect(options).toMatchObject({ method: 'PUT', headers: { 'X-Chatboc-Knowledge': '1' },
      body: { agendas: [{ name: 'Licencia de conducir', place: 'Av. Ejemplo 123', note: '', days: [0, 1, 2, 3, 4, 5], start: '08:00', end: '12:00', every: 30, capacity: 2, ahead: 14 }], closed: [] } });
    // A new agenda carries no id: the server names it. Once saved, the public page is offered to share.
    expect(options.body.agendas[0]).not.toHaveProperty('id');
    expect(screen.getByRole('link', { name: /\/t\/municipio-demo\/turnos$/ })).toBeInTheDocument();
    expect(screen.getByText('Nadie sacó turno para los próximos días.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Quitar el tipo de turno 1, Licencia de conducir' })).toBeInTheDocument();
  });

  it('keeps the id of a saved agenda, and shows the desk who comes and lets it cancel after asking', async () => {
    apiFetch.mockResolvedValueOnce({ agendas: [LICENCIA], closed: ['2027-01-01'], month: { booked: 12, whatsapp: 7, cancelled: 1 }, counts: { 'licencia-de-conducir': [{ date: '2026-12-31', label: 'jueves 31 de diciembre', count: 2 }] } });
    render(<KnowledgeAppointments workspace={workspace} />); open();
    expect(await screen.findByDisplayValue('Licencia de conducir')).toBeInTheDocument();
    expect(screen.getByTestId('appointments-month')).toHaveTextContent('Este mes: 12 turnos pedidos, 7 desde WhatsApp, 1 cancelado.');
    expect(screen.getByLabelText('Día 1')).toHaveValue('2027-01-01');
    apiFetch.mockResolvedValueOnce({ label: 'jueves 31 de diciembre', bookings: [{ id: 4, time: '08:30', name: 'Ana Ejemplo', document_end: '222', code: 'K7M2QP' },
      { id: 5, time: '09:00', name: 'Bruno Ejemplo', document_end: '333', code: 'R4T8WX' }] });
    fireEvent.click(screen.getByRole('button', { name: 'jueves 31 de diciembre: 2 turnos' }));
    const desk = await screen.findByTestId('appointments-desk');
    expect(apiFetch.mock.calls[1][0]).toBe('/api/admin/tenants/municipio-demo/appointments/day?agenda=licencia-de-conducir&date=2026-12-31');
    expect(within(desk).getByText('Ana Ejemplo')).toBeInTheDocument();
    expect(within(desk).getAllByRole('listitem')).toHaveLength(2);
    expect(within(desk).getByText('K7M2QP')).toBeInTheDocument();
    expect(within(desk).getByRole('button', { name: 'Imprimir la lista' })).toBeInTheDocument();
    fireEvent.click(within(desk).getByRole('button', { name: 'Cancelar el turno de Ana Ejemplo' }));
    // Nothing is cancelled on the first press: it asks, and says the person is not told.
    expect(apiFetch).toHaveBeenCalledTimes(2);
    expect(within(desk).getByRole('group', { name: 'Cancelar el turno de Ana Ejemplo' })).toHaveTextContent('no se le avisa a la persona');
    apiFetch.mockResolvedValueOnce({ cancelled: true });
    fireEvent.click(within(desk).getByRole('button', { name: 'Sí, cancelar' }));
    await waitFor(() => expect(within(desk).queryByText('Ana Ejemplo')).not.toBeInTheDocument());
    expect(apiFetch.mock.calls[2]).toEqual(['/api/admin/tenants/municipio-demo/appointments/4/cancel', expect.objectContaining({ method: 'POST', headers: { 'X-Chatboc-Knowledge': '1' } })]);
    expect(screen.getByRole('button', { name: 'jueves 31 de diciembre: 1 turno' })).toBeInTheDocument();
    // Saving again sends the id back, so the people already booked keep their agenda.
    apiFetch.mockResolvedValueOnce({ agendas: [LICENCIA], closed: ['2027-01-01'], counts: {} });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(4));
    expect(apiFetch.mock.calls[3][1].body).toMatchObject({ agendas: [{ id: 'licencia-de-conducir' }], closed: ['2027-01-01'] });
  });

  it('explains why an agenda with people booked cannot be removed, and keeps what was typed when saving fails', async () => {
    apiFetch.mockResolvedValueOnce({ agendas: [LICENCIA], closed: [], counts: {} });
    render(<KnowledgeAppointments workspace={workspace} />); open();
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar el tipo de turno 1, Licencia de conducir' }));
    apiFetch.mockRejectedValueOnce({ body: { reason_code: 'appointments_agenda_has_bookings' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Todavía hay personas con turno');
    fireEvent.click(screen.getByRole('button', { name: 'Agregar tipo de turno' }));
    fireEvent.change(screen.getByLabelText('Para qué es el turno'), { target: { value: 'Castraciones' } });
    apiFetch.mockRejectedValueOnce(new Error('sin red'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Lo que escribiste sigue acá.');
    expect(screen.getByDisplayValue('Castraciones')).toBeInTheDocument();
  });

  it('shows the staff at the desk who comes, without the fields that only an administrator changes', async () => {
    apiFetch.mockResolvedValueOnce({ agendas: [LICENCIA], closed: [], can_edit: false, counts: { 'licencia-de-conducir': [{ date: '2026-12-31', label: 'jueves 31 de diciembre', count: 1 }] } });
    render(<KnowledgeAppointments tenantSlug="municipio-demo" standalone />);
    const summary = await screen.findByTestId('appointments-summary');
    expect(within(summary).getByText('Licencia de conducir')).toBeInTheDocument();
    expect(within(summary).getByText('lunes, martes, miércoles, jueves, viernes, de 08:00 a 12:00. Av. Ejemplo 123')).toBeInTheDocument();
    expect(screen.getByText(/Los tipos de turno y los horarios los cambia quien administra la organización\./)).toBeInTheDocument();
    for (const name of ['Guardar', 'Agregar tipo de turno', 'Agregar día sin atención']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Para qué es el turno')).not.toBeInTheDocument();
    // What the desk needs is there: the public page and who comes.
    expect(screen.getByRole('link', { name: /\/t\/municipio-demo\/turnos$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'jueves 31 de diciembre: 1 turno' })).toBeInTheDocument();
  });

  it('builds a printable list of the day with a box to tick who came, escaping what people typed', () => {
    const page = deskDocument('Licencia de conducir', 'jueves 31 de diciembre', [{ id: 4, time: '08:30', name: 'Ana <b>Ejemplo</b>', document_end: '222', code: 'K7M2QP' }]);
    expect(page).toContain('<h1>Licencia de conducir</h1>');
    expect(page).toContain('Jueves 31 de diciembre · 1 turno');
    expect(page).toContain('<td>Ana &lt;b&gt;Ejemplo&lt;/b&gt;</td>');
    expect(page).toContain('<th scope="col">Vino</th>');
    expect(page).not.toContain('<b>Ejemplo</b>');
  });

  it('names each problem of an agenda', () => {
    const twice = [LICENCIA, { ...LICENCIA, id: undefined, name: ' LICENCIA DE CONDUCIR ' }];
    expect(agendaProblem(twice[0], twice)).toBe('Hay dos con el mismo nombre.');
    expect(agendaProblem({ ...LICENCIA, name: ' ' }, [])).toBe('Falta para qué es el turno.');
    expect(agendaProblem({ ...LICENCIA, days: [] }, [LICENCIA])).toBe('Elegí al menos un día de atención.');
    expect(agendaProblem({ ...LICENCIA, start: '' }, [LICENCIA])).toBe('Completá desde y hasta qué hora se atiende.');
    expect(agendaProblem({ ...LICENCIA, end: '08:10' }, [LICENCIA])).toBe('El horario de cierre tiene que ser posterior al de apertura.');
    expect(agendaProblem({ ...LICENCIA, start: '00:00', end: '23:50', every: 10 }, [LICENCIA])).toBe('Son demasiados horarios en un día: achicá la franja o espaciá los turnos.');
    expect(agendaProblem({ ...LICENCIA, capacity: 0 }, [LICENCIA])).toBe('Las personas por horario van de 1 a 20.');
    expect(agendaProblem({ ...LICENCIA, ahead: 90 }, [LICENCIA])).toBe('La anticipación va de 1 a 60 días.');
    expect(agendaProblem(LICENCIA, [LICENCIA])).toBeNull();
    expect(slotsPerDay(LICENCIA)).toBe(16);
  });
});
