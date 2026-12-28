import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import KnowledgeAnswerEditor, { noteSource } from './KnowledgeAnswerEditor';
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

  it('takes back a link and a citation, and files the note of the team as the source', async () => {
    const cited = { ...node, links: [{ id: 'other-registry', label: 'Registro de otro organismo', url: 'https://www.example.org/registro', review_after: '2099-01-01T00:00:00Z' }],
      sources: [{ id: 'old', title: 'Página de otro organismo', sha256: 'b'.repeat(64), page_count: 1 }, { id: 'own', title: 'Requisitos', sha256: 'c'.repeat(64), page_count: 1 }] } as unknown as KnowledgeNode;
    const fresh = { ...workspace, revision: 'c'.repeat(64) };
    reviseWorkspace.mockResolvedValueOnce(fresh);
    const onSaved = vi.fn();
    render(<KnowledgeAnswerEditor workspace={workspace} node={cited} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Corregir' }));
    expect(screen.getByText('example.org')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Quitar «Registro de otro organismo»/));
    fireEvent.click(screen.getByLabelText('Dejar de citar «Página de otro organismo»'));
    fireEvent.change(screen.getByLabelText('Indicación del equipo'), { target: { value: 'El registro es provincial.' } });
    fireEvent.change(screen.getByLabelText('Nombre de la fuente'), { target: { value: 'Indicación del equipo de Salud' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar la corrección' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(fresh));
    const sent = reviseWorkspace.mock.calls[0][1];
    const [id] = Object.keys(sent.sources);
    expect(id).toMatch(/^indicacion-equipo-\d{8}-[0-9a-f]{6}$/);
    expect(sent.sources[id]).toMatchObject({ title: 'Indicación del equipo de Salud', format: 'text', page_count: 1, byte_size: 26,
      document_visibility: 'private', source_authority: 'user_supplied_note' });
    expect(sent.sources[id].sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(sent.nodes.validity).toEqual({ unlink: ['other-registry'], uncite: ['old'], cite: [{ source_id: id, page: 1, quote: 'El registro es provincial.' }] });
  });

  it('does not let an answer lose its last source unless the note of the team takes its place', () => {
    const cited = { ...node, sources: [{ id: 'own', title: 'Requisitos', sha256: 'c'.repeat(64), page_count: 1 }] } as unknown as KnowledgeNode;
    render(<KnowledgeAnswerEditor workspace={workspace} node={cited} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Corregir' }));
    fireEvent.click(screen.getByLabelText('Dejar de citar «Requisitos»'));
    expect(screen.getByRole('status')).toHaveTextContent('se quedaría sin fuentes');
    expect(screen.getByRole('button', { name: 'Guardar la corrección' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Indicación del equipo'), { target: { value: 'Nueva indicación.' } });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('button', { name: 'Guardar la corrección' })).toBeEnabled();
  });

  it('names the note by its day and its own fingerprint', async () => {
    const filed = await noteSource('Indicación', 'abc', new Date(2026, 11, 24));
    expect(filed.id).toBe('indicacion-equipo-20261224-ba7816');
    expect(filed.source.sha256).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(filed.source.byte_size).toBe(3);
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
