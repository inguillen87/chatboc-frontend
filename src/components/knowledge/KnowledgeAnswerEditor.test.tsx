import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import KnowledgeAnswerEditor from './KnowledgeAnswerEditor';
import type { KnowledgeNode, KnowledgeWorkspace } from './institutionalAssistantContract';

const reviseWorkspace = vi.fn();
vi.mock('./institutionalAssistantContract', async (original) => ({ ...(await original<object>()), reviseWorkspace: (...args: unknown[]) => reviseWorkspace(...args) }));

const workspace = { tenant: { id: 1, slug: 'demo', name: 'Demo' }, revision: 'a'.repeat(64), visibility: 'public', can_edit: true, ui: {},
  knowledge: { start: 'start', node_count: 2, version: 'demo-1.4.0', topics: [] } } as unknown as KnowledgeWorkspace;
const node = { id: 'validity', title: 'Vigencia', text: 'Texto anterior.', actions: [{ code: '9', label: 'Volver', target: 'start' }], sources: [], links: [] } as unknown as KnowledgeNode;

describe('correcting the wording of an answer', () => {
  beforeEach(() => reviseWorkspace.mockReset());

  it('sends only what changed, with the next version name', async () => {
    const fresh = { ...workspace, revision: 'b'.repeat(64) };
    reviseWorkspace.mockResolvedValueOnce(fresh);
    const onSaved = vi.fn();
    render(<KnowledgeAnswerEditor workspace={workspace} node={node} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Corregir' }));
    expect(screen.getByRole('button', { name: 'Guardar la corrección' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Texto de la respuesta'), { target: { value: 'La fecha está impresa en el certificado.' } });
    fireEvent.change(screen.getByLabelText('Texto de la opción 1'), { target: { value: 'Menú principal' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar la corrección' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(fresh));
    expect(reviseWorkspace).toHaveBeenCalledWith(workspace, { version: 'demo-1.4.1', nodes: { validity: {
      text: 'La fecha está impresa en el certificado.', actions: [{ code: '9', label: 'Menú principal', target: 'start' }] } } });
  });

  it('says what to check when the server refuses it', async () => {
    reviseWorkspace.mockRejectedValueOnce(new Error('knowledge_unreachable_nodes'));
    render(<KnowledgeAnswerEditor workspace={workspace} node={node} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Corregir' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quitar la opción 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar la corrección' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar');
  });
});
