import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import KnowledgeZoneCalendar, { zoneProblem } from './KnowledgeZoneCalendar';
import type { KnowledgeWorkspace } from './institutionalAssistantContract';

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('@/utils/api', () => ({ apiFetch }));

const workspace = { tenant: { id: 7, slug: 'municipio-demo' } } as unknown as KnowledgeWorkspace;
const open = () => { const card = screen.getByTestId('zone-calendar') as HTMLDetailsElement; card.open = true; fireEvent(card, new Event('toggle')); };

beforeEach(() => apiFetch.mockReset());
afterEach(cleanup);

describe('KnowledgeZoneCalendar', () => {
  it('asks nothing until it is opened, then loads, validates in words and saves the zones', async () => {
    apiFetch.mockResolvedValueOnce({ zones: [] });
    render(<KnowledgeZoneCalendar workspace={workspace} />);
    expect(apiFetch).not.toHaveBeenCalled();
    open();
    expect(await screen.findByText('Todavía no hay zonas cargadas.')).toBeInTheDocument();
    expect(apiFetch.mock.calls[0][0]).toBe('/api/public/tenants/municipio-demo/zone-calendar');
    fireEvent.click(screen.getByRole('button', { name: 'Agregar zona' }));
    fireEvent.change(screen.getByLabelText('Nombre de la zona'), { target: { value: ' Centro ' } });
    fireEvent.change(screen.getByLabelText('Qué se hace'), { target: { value: 'Recolección de residuos' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar zonas' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Cada línea necesita qué se hace y cuándo.');
    expect(apiFetch).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText('Cuándo'), { target: { value: 'lunes y jueves, de noche' } });
    expect(screen.getByText('Así lo va a leer la persona que escriba «recolección Centro»')).toBeInTheDocument();
    expect(screen.getByText(/Zona Centro\.\s+Recolección de residuos: lunes y jueves, de noche\./)).toBeInTheDocument();
    const saved = [{ name: 'Centro', lines: [{ service: 'Recolección de residuos', when: 'lunes y jueves, de noche' }] }];
    apiFetch.mockResolvedValueOnce({ zones: saved });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar zonas' }));
    await waitFor(() => expect(screen.getByText('Guardado. El asistente ya responde estas zonas.')).toBeInTheDocument());
    const [url, options] = apiFetch.mock.calls[1];
    expect(url).toBe('/api/admin/tenants/municipio-demo/zone-calendar');
    expect(options).toMatchObject({ method: 'PUT', headers: { 'X-Chatboc-Knowledge': '1' }, body: { zones: saved } });
    // Every remove and add button says what it acts on.
    expect(screen.getByRole('button', { name: 'Quitar la línea 1 de la zona Centro' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agregar línea a la zona Centro' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Quitar zona 1, Centro' })).toBeInTheDocument();
  });

  it('adds and removes lines, keeps what was typed when saving fails and explains each problem', async () => {
    apiFetch.mockResolvedValueOnce({ zones: [{ name: 'Barrio Norte', lines: [{ service: 'Poda', when: 'agosto' }] }] });
    render(<KnowledgeZoneCalendar workspace={workspace} />); open();
    expect(await screen.findByDisplayValue('Barrio Norte')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Agregar línea a la zona Barrio Norte' }));
    expect(screen.getAllByLabelText('Qué se hace')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar la línea 2 de la zona Barrio Norte' }));
    expect(screen.getAllByLabelText('Qué se hace')).toHaveLength(1);
    apiFetch.mockRejectedValueOnce(new Error('sin red'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar zonas' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Lo que escribiste sigue acá.');
    expect(screen.getByDisplayValue('Barrio Norte')).toBeInTheDocument();
    const twice = [{ name: 'Centro', lines: [{ service: 'Poda', when: 'agosto' }] }, { name: ' CENTRO ', lines: [{ service: 'Poda', when: 'agosto' }] }];
    expect(zoneProblem(twice[0], twice)).toBe('Hay dos zonas con ese nombre.');
    expect(zoneProblem({ name: ' ', lines: [] }, [])).toBe('Falta el nombre de la zona.');
    expect(zoneProblem({ name: 'Sur', lines: [] }, [])).toBe('Agregá al menos una línea.');
  });
});
