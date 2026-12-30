import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import KnowledgeHelpLines, { lineProblem, parseHelpLines } from './KnowledgeHelpLines';
import type { KnowledgeWorkspace } from './institutionalAssistantContract';

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('@/utils/api', () => ({ apiFetch }));

const workspace = { tenant: { id: 7, slug: 'municipio-demo' } } as unknown as KnowledgeWorkspace;
const open = () => { const card = screen.getByTestId('help-lines') as HTMLDetailsElement; card.open = true; fireEvent(card, new Event('toggle')); };

beforeEach(() => apiFetch.mockReset());
afterEach(cleanup);

describe('KnowledgeHelpLines', () => {
  it('asks nothing until it is opened, then loads, validates in words and saves the list', async () => {
    apiFetch.mockResolvedValueOnce({ lines: [] });
    render(<KnowledgeHelpLines workspace={workspace} />);
    expect(apiFetch).not.toHaveBeenCalled();
    open();
    expect(await screen.findByText('Todavía no hay teléfonos cargados.')).toBeInTheDocument();
    expect(apiFetch.mock.calls[0][0]).toBe('/api/public/tenants/municipio-demo/help-lines');
    fireEvent.click(screen.getByRole('button', { name: 'Agregar teléfono' }));
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Emergencias médicas' } });
    fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: 'llamar ya' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar teléfonos' }));
    expect(screen.getByRole('alert')).toHaveTextContent('El teléfono lleva solo números');
    expect(apiFetch).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: ' 107 ' } });
    fireEvent.change(screen.getByLabelText('Aclaración (opcional)'), { target: { value: 'gratis, las 24 horas' } });
    expect(screen.getByText(/107: Emergencias médicas \(gratis, las 24 horas\)\./)).toBeInTheDocument();
    apiFetch.mockResolvedValueOnce({ lines: [{ name: 'Emergencias médicas', phone: '107', note: 'gratis, las 24 horas' }] });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar teléfonos' }));
    await waitFor(() => expect(screen.getByText('Guardado. El asistente ya responde estos teléfonos.')).toBeInTheDocument());
    const [url, options] = apiFetch.mock.calls[1];
    expect(url).toBe('/api/admin/tenants/municipio-demo/help-lines');
    expect(options).toMatchObject({ method: 'PUT', headers: { 'X-Chatboc-Knowledge': '1' }, body: { lines: [{ name: 'Emergencias médicas', phone: '107', note: 'gratis, las 24 horas' }] } });
    // Each remove button says which phone it removes.
    expect(screen.getByRole('button', { name: 'Quitar el teléfono 1, Emergencias médicas' })).toBeInTheDocument();
  });

  it('keeps what was typed when saving fails, and refuses a list it does not understand', async () => {
    apiFetch.mockResolvedValueOnce({ lines: [{ name: 'Guardia urbana', phone: '0800 555 0100' }] });
    render(<KnowledgeHelpLines workspace={workspace} />); open();
    expect(await screen.findByDisplayValue('Guardia urbana')).toBeInTheDocument();
    apiFetch.mockRejectedValueOnce(new Error('sin red'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar teléfonos' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Lo que escribiste sigue acá.');
    expect(screen.getByDisplayValue('Guardia urbana')).toBeInTheDocument();
    expect(() => parseHelpLines({ lines: [{ name: 'Sin teléfono' }] })).toThrow();
    expect(() => parseHelpLines({ lines: 'x' })).toThrow();
    const twice = [{ name: 'A', phone: '107' }, { name: 'B', phone: '107' }];
    expect(lineProblem(twice[0], twice)).toBe('Ese teléfono está repetido.');
    expect(lineProblem({ name: ' ', phone: '107' }, [])).toBe('Falta el nombre.');
  });
});
