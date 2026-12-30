import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import InstitutionalZoneCalendar, { parseZoneCalendar, readZoneCalendar, zoneAnswer, zoneLines, zoneQuestion, type Zone } from './InstitutionalZoneCalendar';

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('@/utils/api', () => ({ apiFetch }));

const ZONES: Zone[] = [
  { name: 'Centro', lines: [{ service: 'Recolección de residuos', when: 'lunes, miércoles y viernes, de noche' }, { service: 'Poda', when: 'primera semana de agosto' }] },
  { name: 'Barrio Norte', lines: [{ service: 'Recolección de residuos', when: 'martes, jueves y sábados, de mañana' }] },
];

beforeEach(() => apiFetch.mockReset());
afterEach(cleanup);

describe('InstitutionalZoneCalendar', () => {
  it('finds the zone and what was asked with the same rule the server applies on WhatsApp', () => {
    const found = (question: string) => { const answer = zoneAnswer(ZONES, question); return answer?.zone ? [answer.zone.name, zoneLines(answer.zone, answer.topic).map((line) => line.service)] : answer; };
    expect(found('recolección Centro')).toEqual(['Centro', ['Recolección de residuos']]);
    expect(found('¿Poda en el centro?')).toEqual(['Centro', ['Poda']]);
    expect(found('basura barrio norte')).toEqual(['Barrio Norte', ['Recolección de residuos']]);
    expect(found('recolección en Norte')).toEqual(['Barrio Norte', ['Recolección de residuos']]);
    // Asked about something the zone has no line for: everything the zone has, rather than nothing.
    expect(found('poda Barrio Norte')).toEqual(['Barrio Norte', ['Recolección de residuos']]);
    expect(found('mi cuadra Centro')).toEqual(['Centro', ['Recolección de residuos', 'Poda']]);
    expect(zoneAnswer(ZONES, 'recolección')).toEqual({ topic: 'recoleccion', zone: null });
    for (const question of ['no pasó la recolección en Centro', 'recolección Villa Desconocida', 'hola', '', 'Centro', `recolección ${'x'.repeat(90)}`]) expect(zoneAnswer(ZONES, question)).toBeNull();
    expect(zoneAnswer([], 'recolección Centro')).toBeNull();
    expect(zoneQuestion('hay un bache en mi cuadra')).toBeNull();
  });

  it('shows the zone that was asked, takes the focus and lets the person see another zone', () => {
    const cerrar = vi.fn();
    render(<InstitutionalZoneCalendar zones={ZONES} topic="recoleccion" zone={ZONES[0]} onClose={cerrar} />);
    expect(screen.getByRole('heading', { name: 'Zona Centro' })).toHaveFocus();
    expect(screen.getByText('lunes, miércoles y viernes, de noche.', { exact: false })).toBeInTheDocument();
    expect(screen.queryByText('Poda:')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver otra zona' }));
    expect(screen.getByRole('heading', { name: '¿De qué zona?' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Barrio Norte' }));
    expect(screen.getByRole('heading', { name: 'Zona Barrio Norte' })).toHaveFocus();
    expect(within(screen.getByTestId('zone-calendar-answer')).getByText('martes, jueves y sábados, de mañana.', { exact: false })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar y seguir consultando' }));
    expect(cerrar).toHaveBeenCalledOnce();
  });

  it('offers the zones as buttons when the question names none', () => {
    render(<InstitutionalZoneCalendar zones={ZONES} topic="poda" zone={null} onClose={vi.fn()} />);
    expect(screen.getByRole('heading', { name: '¿De qué zona?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Centro' }));
    expect(screen.getByText('Poda:')).toBeInTheDocument();
    expect(screen.queryByText('Recolección de residuos:')).not.toBeInTheDocument();
  });

  it('reads the public calendar of this organization and treats any failure as «none loaded»', async () => {
    apiFetch.mockResolvedValueOnce({ zones: ZONES });
    expect(await readZoneCalendar('municipio-demo')).toEqual(ZONES);
    expect(apiFetch.mock.calls[0][0]).toBe('/api/public/tenants/municipio-demo/zone-calendar');
    apiFetch.mockRejectedValueOnce(new Error('sin red'));
    expect(await readZoneCalendar('municipio-demo')).toEqual([]);
    apiFetch.mockResolvedValueOnce({ zones: [{ name: 'Centro', lines: [] }] });
    expect(await readZoneCalendar('municipio-demo')).toEqual([]);
    expect(() => parseZoneCalendar({ zones: 'roto' })).toThrow();
  });
});
