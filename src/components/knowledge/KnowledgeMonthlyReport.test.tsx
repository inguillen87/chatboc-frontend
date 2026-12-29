import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import KnowledgeMonthlyReport, { parseMonthlyReport, reportDocument } from './KnowledgeMonthlyReport';
import type { KnowledgeWorkspace } from './institutionalAssistantContract';

const apiFetch = vi.fn();
vi.mock('@/utils/api', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

const workspace = { tenant: { id: 7, slug: 'demo', name: 'Demo' }, revision: 'a'.repeat(64), visibility: 'public', can_edit: true, ui: {}, knowledge: null } as unknown as KnowledgeWorkspace;
const ui = { title: 'Informe mensual', show: 'Ver el informe', hide: 'Cerrar', month: 'Mes', print: 'Imprimir o guardar en PDF', heading: 'Informe de {month}',
  generated: 'Generado el {date}.', partial: 'Mes en curso: datos hasta hoy.', summary: 'En pocas palabras', activity_total: 'Consultas en total', previous: 'Mes anterior: {n}',
  channel_web: 'Por la web', channel_whatsapp: 'Por WhatsApp', resolution: 'Preguntas resueltas con el contenido publicado', by_day: 'Consultas por día',
  top_topics: 'Lo más consultado', missing_topics: 'Dónde faltó información', no_feedback: 'Nadie dejó su opinión este mes.', period_chosen: 'Período elegido', reasons: 'Por qué no sirvió', changes_none: 'No hubo cambios en el contenido este mes.',
  content_pending: 'Puntos para revisar', peak: 'Día con más consultas: {day}, con {n}.', unavailable: 'No se pudo armar el informe. Probá de nuevo en un momento.',
  privacy: 'Este informe solo cuenta consultas. No guarda ni muestra lo que escribió cada persona.' };
// Every figure is invented.
const reply = (extra: Record<string, unknown> = {}) => ({ contract_version: 'chatboc.institutional_report.v1', tenant: { id: 7, slug: 'demo' }, organization: 'Organismo <Demo>',
  month: '2026-11', month_label: 'noviembre de 2026', partial: false, generated: '29 de diciembre de 2026',
  months: [{ value: '2026-12', label: 'diciembre de 2026' }, { value: '2026-11', label: 'noviembre de 2026' }],
  summary: ['En noviembre de 2026 el asistente recibió 1.240 consultas: 1.000 por la web y 240 por WhatsApp.', 'Lo más consultado fue «Pase de transporte».'],
  activity: { total: 1240, visits: 900, questions: 340, by_channel: { web_reader: 1000, whatsapp: 240 }, previous_total: 980,
    by_day: [{ date: '2026-11-01', count: 10 }, { date: '2026-11-02', count: 80 }, { date: '2026-11-03', count: 0 }] },
  answers: { answered: 272, uncovered: 68, interpreted: 340, resolution: 80, previous_resolution: 74 },
  top_topics: [{ title: 'Pase de transporte', count: 310 }, { title: null, count: 12 }], missing_topics: [{ title: 'Turnos', count: 21 }],
  feedback: { helpful: 0, unhelpful: 0 }, changes: { corrections: 1, topics_corrected: 12, links_renewed: 3, versions_loaded: 0, publications: 0 },
  work: ['Se corrigieron 12 temas.', 'Se confirmó que 3 enlaces siguen funcionando.'], content: { topics: 94, sources: 31, pending_review: 5 }, truncated: false, ui, ...extra });

describe('the monthly report of the knowledge base', () => {
  beforeEach(() => apiFetch.mockReset());
  afterEach(cleanup);

  it('asks only when opened, shows the month in words and figures, and changes month', async () => {
    apiFetch.mockResolvedValueOnce(reply());
    render(<KnowledgeMonthlyReport workspace={workspace} />);
    expect(apiFetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ver el informe' }));
    expect(await screen.findByText('Informe de noviembre de 2026')).toBeInTheDocument();
    expect(apiFetch.mock.calls[0][0]).toBe('/api/admin/tenants/demo/institutional-assistant/report');
    expect(screen.getByText(/recibió 1\.240 consultas/)).toBeInTheDocument();
    expect(screen.getByText('1.240')).toBeInTheDocument();
    expect(screen.getByText('Mes anterior: 980')).toBeInTheDocument();
    expect(screen.getByText('80 %')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Día con más consultas: 2, con 80\./ })).toBeInTheDocument();
    expect(screen.getByText('Pase de transporte')).toBeInTheDocument();
    expect(screen.getByText('Turnos')).toBeInTheDocument();
    expect(screen.getByText('Se corrigieron 12 temas.')).toBeInTheDocument();
    expect(screen.getByText('Nadie dejó su opinión este mes.')).toBeInTheDocument();
    apiFetch.mockResolvedValueOnce(reply({ month: '2026-12', month_label: 'diciembre de 2026', partial: true }));
    fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '2026-12' } });
    await waitFor(() => expect(apiFetch.mock.calls[1][0]).toBe('/api/admin/tenants/demo/institutional-assistant/report?month=2026-12'));
    expect(await screen.findByText(/Mes en curso: datos hasta hoy\./)).toBeInTheDocument();
    // A running month is not compared with a whole one.
    expect(screen.queryByText('Mes anterior: 980')).not.toBeInTheDocument();
  });

  it('shows the exact period of an invoice when two dates are chosen', async () => {
    apiFetch.mockResolvedValueOnce(reply());
    render(<KnowledgeMonthlyReport workspace={workspace} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver el informe' }));
    await screen.findByText('Informe de noviembre de 2026');
    fireEvent.click(screen.getByRole('button', { name: 'Ver ese período' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Elegí dos fechas');
    expect(apiFetch).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-17' } });
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-16' } });
    apiFetch.mockResolvedValueOnce(reply({ title: 'Informe del 17 de noviembre al 16 de diciembre de 2026', period: { from: '2026-11-17', to: '2026-12-16' }, month: '2026-12' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver ese período' }));
    expect(await screen.findByText('Informe del 17 de noviembre al 16 de diciembre de 2026')).toBeInTheDocument();
    expect(apiFetch.mock.calls[1][0]).toBe('/api/admin/tenants/demo/institutional-assistant/report?from=2026-11-17&to=2026-12-16');
    expect(screen.getByRole('option', { name: 'Período elegido' })).toBeInTheDocument();
    expect(reportDocument(parseMonthlyReport(reply({ title: 'Informe del 17 de noviembre al 16 de diciembre de 2026', period: { from: '2026-11-17', to: '2026-12-16' } }), workspace)))
      .toContain('<h1>Informe del 17 de noviembre al 16 de diciembre de 2026</h1>');
    expect(() => parseMonthlyReport(reply({ period: { from: 'ayer', to: '2026-12-16' } }), workspace)).toThrow();
  });

  it('builds a page of its own to print, with every value escaped', () => {
    const page = reportDocument(parseMonthlyReport(reply(), workspace));
    expect(page).toContain('<h1>Informe de noviembre de 2026</h1>');
    expect(page).toContain('Organismo &lt;Demo&gt;');
    expect(page).not.toContain('<Demo>');
    expect(page).toContain('Se confirmó que 3 enlaces siguen funcionando.');
    expect(page).toContain('Puntos para revisar: 5');
    expect(page).toContain('Este informe solo cuenta consultas.');
    const withReasons = reportDocument(parseMonthlyReport(reply({ feedback: { helpful: 4, unhelpful: 3, reasons: [{ label: 'No la entendieron', count: 2 }, { label: 'x'.repeat(90), count: 1 }] } }), workspace));
    expect(withReasons).toContain('Por qué no sirvió: No la entendieron 2</p>');
  });

  it('says when it cannot be read and refuses another organization or an unknown shape', async () => {
    apiFetch.mockRejectedValueOnce(new Error('offline'));
    render(<KnowledgeMonthlyReport workspace={workspace} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver el informe' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo armar el informe.');
    expect(() => parseMonthlyReport({ ...reply(), tenant: { id: 8, slug: 'otra' } }, workspace)).toThrow();
    expect(() => parseMonthlyReport(reply({ month: 'diciembre' }), workspace)).toThrow();
    expect(() => parseMonthlyReport(reply({ answers: { answered: 1, uncovered: 0, interpreted: 1, resolution: 140, previous_resolution: null } }), workspace)).toThrow();
  });
});
