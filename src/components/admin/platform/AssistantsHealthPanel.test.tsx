import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AssistantsHealthPanel, { parseFleetHealth } from './AssistantsHealthPanel';

const apiFetch = vi.fn();
vi.mock('@/utils/api', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

const ui = { title: 'Salud de los asistentes', summary_ok: 'Sin alertas', summary_one: '1 con alertas', summary_many: '{n} con alertas', state_public: 'Publicado',
  state_private: 'Sin publicar', state_inactive: 'Organización desactivada', level_high: 'Atender ahora', level_medium: 'Para revisar', level_ok: 'Todo en orden',
  open_panel: 'Abrir su panel', never: 'Sin registro', refresh: 'Actualizar', empty: 'Todavía no hay asistentes institucionales cargados.',
  unavailable: 'No se pudo consultar la salud de los asistentes.', ai: 'IA en 30 días', ai_none: 'Todavía sin consumo medido.', ai_calls_one: '1 llamada al modelo',
  ai_calls_many: '{n} llamadas al modelo', ai_tokens: '{input} tokens de entrada y {output} de salida', ai_cost: 'Costo estimado: USD {usd}', ai_unpriced: 'Sin precio cargado para estimar el costo.' };
// Every organization is invented.
const urgent = { slug: 'organismo-urgente', name: 'Organismo Urgente', active: true, visibility: 'public', version: 'demo-2.1', topics: 94, activity: 120, unanswered: 5, resolution: 70,
  changed: '20 de diciembre de 2026', pending_review: 6, level: 'high', alerts: [{ level: 'high', text: '3 enlaces dejaron de mostrarse porque pasó su fecha de revisión.' }, { level: 'medium', text: '5 preguntas sin respuesta esta semana.' }] };
const measured = { days: 30, calls: 400, input_tokens: 600000, output_tokens: 20000, models: ['modelo-demo'], cost_usd: 1.36 };
const healthy = { slug: 'organismo-sano', name: 'Organismo Sano', active: true, visibility: 'public', version: 'demo-1.0', topics: 12, activity: 40, unanswered: 0, resolution: null,
  changed: null, pending_review: 0, level: 'ok', alerts: [] };
const off = { ...healthy, slug: 'organismo-baja', name: 'Organismo de Baja', active: false, visibility: 'private' };
const reply = (items: unknown[], withAlerts = 1) => ({ contract_version: 'chatboc.institutional_fleet.v1', generated: '29 de diciembre de 2026', with_alerts: withAlerts, items, ui });
const show = () => render(<MemoryRouter><AssistantsHealthPanel /></MemoryRouter>);

describe('the health of every assistant, for the platform operator', () => {
  beforeEach(() => apiFetch.mockReset());
  afterEach(cleanup);

  it('shows each assistant with its figures, its alerts and a way into its panel', async () => {
    apiFetch.mockResolvedValueOnce(reply([urgent, healthy, off]));
    show();
    expect(await screen.findByText('Organismo Urgente')).toBeInTheDocument();
    expect(apiFetch.mock.calls[0][0]).toBe('/api/admin/institutional-assistants/health');
    expect(screen.getByText(/1 con alertas\./)).toBeInTheDocument();
    expect(screen.getByText('Atender ahora')).toBeInTheDocument();
    expect(screen.getByText('3 enlaces dejaron de mostrarse porque pasó su fecha de revisión.')).toBeInTheDocument();
    expect(screen.getByText('70 %')).toBeInTheDocument();
    expect(screen.getAllByText('Todo en orden')).toHaveLength(2);
    expect(screen.getAllByText('Sin registro')).toHaveLength(2);
    expect(screen.getByText(/Organización desactivada/)).toBeInTheDocument();
    expect(screen.queryByText(/IA en 30 días/)).not.toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: /Abrir su panel/ });
    // A switched-off organization has no panel to open.
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/admin/knowledge?tenant=organismo-urgente', '/admin/knowledge?tenant=organismo-sano']);
  });

  it('shows what the models consumed, and a cost only when there is a price to estimate it', async () => {
    apiFetch.mockResolvedValueOnce(reply([{ ...urgent, ai: measured }, { ...healthy, ai: { ...measured, calls: 1, cost_usd: null } }, { ...off, ai: { ...measured, calls: 0, models: [] } }]));
    show();
    expect(await screen.findByText(/400 llamadas al modelo · 600\.000 tokens de entrada y 20\.000 de salida \(modelo-demo\)\. Costo estimado: USD 1,36/)).toBeInTheDocument();
    expect(screen.getByText(/1 llamada al modelo .* Sin precio cargado para estimar el costo\./)).toBeInTheDocument();
    expect(screen.getByText('Todavía sin consumo medido.')).toBeInTheDocument();
    expect(() => parseFleetHealth(reply([{ ...urgent, ai: { ...measured, cost_usd: -3 } }]))).toThrow();
  });

  it('keeps a cost of thousandths of a dollar visible instead of rounding it to zero', async () => {
    apiFetch.mockResolvedValueOnce(reply([{ ...healthy, ai: { ...measured, calls: 1, cost_usd: 0.0011 } }]));
    show();
    expect(await screen.findByText(/Costo estimado: USD 0,0011/)).toBeInTheDocument();
  });

  it('refreshes on request, and says when there is nothing or it cannot be read', async () => {
    apiFetch.mockResolvedValueOnce(reply([], 0));
    show();
    expect(await screen.findByText('Todavía no hay asistentes institucionales cargados.')).toBeInTheDocument();
    apiFetch.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo consultar la salud de los asistentes.');
    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(2));
  });

  it('refuses an unknown shape', () => {
    expect(parseFleetHealth(reply([urgent])).items).toHaveLength(1);
    expect(() => parseFleetHealth({ ...reply([urgent]), contract_version: 'otra' })).toThrow();
    expect(() => parseFleetHealth(reply([{ ...urgent, slug: 'Con Espacios' }]))).toThrow();
    expect(() => parseFleetHealth(reply([{ ...urgent, level: 'rojo' }]))).toThrow();
    expect(() => parseFleetHealth(reply([{ ...urgent, alerts: [{ level: 'high', text: '' }] }]))).toThrow();
  });
});
