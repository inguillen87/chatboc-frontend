import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import KnowledgeHistory, { parseKnowledgeHistory } from './KnowledgeHistory';
import type { KnowledgeWorkspace } from './institutionalAssistantContract';

const apiFetch = vi.fn();
vi.mock('@/utils/api', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

const workspace = { tenant: { id: 7, slug: 'demo', name: 'Demo' }, revision: 'a'.repeat(64), visibility: 'public', can_edit: true, ui: {}, knowledge: null } as unknown as KnowledgeWorkspace;
const ui = { title: 'Historial de cambios', intro: 'Qué se cambió y cuándo.', empty: 'Todavía no hay cambios registrados.', current: 'Versión vigente',
  topics_one: '1 tema', topics_many: '{n} temas', more: 'y {n} más', removed: 'tema que ya no está', by: 'por {name}', show: 'Ver los temas', failed: 'No se pudo cargar el historial.' };
const reply = (entries: unknown[]) => ({ contract_version: 'chatboc.institutional_history.v1', tenant: { id: 7, slug: 'demo' }, entries, ui });
const revise = { at: '2026-12-28T03:48:00-03:00', operation: 'revise', label: 'Se corrigieron respuestas', version: 'demo-1.26.0', topic_count: 3,
  topics: [{ id: 'validity', title: 'Vigencia y avisos' }, { id: 'gone', title: null }], current: true, by: 'Ana' };

describe('the history of changes of the knowledge base', () => {
  beforeEach(() => apiFetch.mockReset());

  it('asks only when opened and shows each change with its topics', async () => {
    apiFetch.mockResolvedValueOnce(reply([revise, { at: '2026-12-01T10:00:00-03:00', operation: 'publish', label: 'Se publicó', version: null, topic_count: 0, topics: [], current: false, by: null }]));
    render(<KnowledgeHistory workspace={workspace} />);
    expect(apiFetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ver el historial' }));
    expect(await screen.findByText('Se corrigieron respuestas')).toBeInTheDocument();
    expect(apiFetch.mock.calls[0][0]).toBe('/api/admin/tenants/demo/institutional-assistant/history');
    expect(screen.getByText('demo-1.26.0')).toBeInTheDocument();
    expect(screen.getByText('Versión vigente')).toBeInTheDocument();
    expect(screen.getByText(/por Ana · 3 temas/)).toBeInTheDocument();
    expect(screen.getByText('Vigencia y avisos')).toBeInTheDocument();
    expect(screen.getByText(/tema que ya no está/)).toBeInTheDocument();
    expect(screen.getByText('y 1 más')).toBeInTheDocument();
    expect(screen.getByText('Se publicó')).toBeInTheDocument();
  });

  it('says so when there is nothing yet, and when it cannot be read', async () => {
    apiFetch.mockResolvedValueOnce(reply([]));
    const { unmount } = render(<KnowledgeHistory workspace={workspace} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver el historial' }));
    expect(await screen.findByText('Todavía no hay cambios registrados.')).toBeInTheDocument();
    unmount();
    apiFetch.mockRejectedValueOnce(new Error('offline'));
    render(<KnowledgeHistory workspace={workspace} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver el historial' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar el historial.');
  });

  it('refuses the history of another organization or an unknown shape', () => {
    expect(() => parseKnowledgeHistory({ ...reply([revise]), tenant: { id: 8, slug: 'otra' } }, workspace)).toThrow();
    expect(() => parseKnowledgeHistory(reply([{ ...revise, by: 'x'.repeat(41) }]), workspace)).toThrow();
    expect(() => parseKnowledgeHistory({ ...reply([]), ui: { ...ui, title: '' } }, workspace)).toThrow();
    expect(parseKnowledgeHistory(reply([revise]), workspace).entries[0].topics).toHaveLength(2);
  });
});
