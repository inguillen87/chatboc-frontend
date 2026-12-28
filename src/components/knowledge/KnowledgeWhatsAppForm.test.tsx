import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import KnowledgeWhatsAppForm, { parseWhatsAppFormStatus } from './KnowledgeWhatsAppForm';
import type { KnowledgeWorkspace } from './institutionalAssistantContract';

const apiFetch = vi.fn();
vi.mock('@/utils/api', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

const workspace = { tenant: { id: 7, slug: 'demo', name: 'Demo' }, revision: 'a'.repeat(64), visibility: 'public', can_edit: true, ui: {}, knowledge: null } as unknown as KnowledgeWorkspace;
const ui = { title: 'Formulario de WhatsApp «Encontrá tu trámite»', intro: 'Un formulario dentro de WhatsApp.', asks_city: 'Pregunta la ciudad', asks_topic: 'Pregunta el tema',
  account: 'Cuenta de WhatsApp terminada en {tail}', state_published: 'Publicado y al día', state_outdated: 'Publicado, pero los temas cambiaron', state_failed: 'El último intento no se completó',
  state_none: 'Todavía no se publicó en esta cuenta', publish: 'Publicar en WhatsApp', publish_again: 'Publicar la versión nueva', confirm: 'Publicar un formulario en Meta no se puede deshacer. ¿Publicarlo en esta cuenta?',
  published_now: 'Listo: el formulario quedó publicado y el menú de WhatsApp ya lo usa.', no_accounts: 'Esta organización todavía no tiene un número de WhatsApp conectado con su cuenta de Meta.',
  blocked_permission: 'Falta el permiso del servidor para administrar formularios en esa cuenta de Meta.', blocked_not_published: 'Primero publicá la base de conocimiento.',
  failed: 'Meta no aceptó la publicación. No cambió nada en WhatsApp.', failed_detail: 'Meta respondió: {detail}', unavailable: 'No se pudo consultar el estado del formulario.' };
const account = (overrides: Record<string, unknown> = {}) => ({ ref: 'a'.repeat(16), tail: '2345', state: 'none', published_at: null, can_publish: true, blocked: null, problem: null, ...overrides });
const reply = (accounts: unknown[], extra: Record<string, unknown> = {}) => ({ contract_version: 'chatboc.institutional_flow_publication.v1', tenant: { id: 7, slug: 'demo' },
  form: { cities: ['Ushuaia', 'Río Grande'], topics: ['Certificados: CUD y CMO 🪪', 'Pensión RUPE 💳'] }, accounts, ui, ...extra });

describe('the WhatsApp form published from the panel', () => {
  beforeEach(() => apiFetch.mockReset());
  afterEach(cleanup);

  it('shows the form as people will see it and publishes only after a second yes', async () => {
    apiFetch.mockResolvedValueOnce(reply([account()])).mockResolvedValueOnce({ published: true })
      .mockResolvedValueOnce(reply([account({ state: 'published', can_publish: false, published_at: '2026-12-28T23:30:00+00:00' })]));
    render(<KnowledgeWhatsAppForm workspace={workspace} />);
    expect(apiFetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ver el formulario' }));
    const preview = await screen.findByRole('group', { name: 'Así se ve en WhatsApp' });
    expect(within(preview).getByText('Río Grande')).toBeInTheDocument();
    expect(within(preview).getByText('Certificados: CUD y CMO 🪪')).toBeInTheDocument();
    expect(screen.getByText('Cuenta de WhatsApp terminada en 2345')).toBeInTheDocument();
    expect(screen.getByText('Todavía no se publicó en esta cuenta')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Publicar en WhatsApp' }));
    expect(apiFetch).toHaveBeenCalledTimes(1);                         // nothing is sent on the first click
    expect(screen.getByText(/no se puede deshacer/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sí, publicar' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Listo: el formulario quedó publicado');
    expect(apiFetch.mock.calls[1][0]).toBe('/api/admin/tenants/demo/institutional-assistant/whatsapp-flow/publish');
    expect(apiFetch.mock.calls[1][1]).toMatchObject({ method: 'POST', headers: { 'X-Chatboc-Knowledge': '1' }, body: { account: 'a'.repeat(16) } });
    await waitFor(() => expect(screen.getByText(/Publicado y al día/)).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Publicar en WhatsApp' })).toBeNull();
  });

  it('cancels without sending, and says so when Meta refuses', async () => {
    apiFetch.mockResolvedValueOnce(reply([account({ state: 'outdated' })])).mockRejectedValueOnce(new Error('consult_flow_meta_refused'))
      .mockResolvedValueOnce(reply([account({ state: 'failed', problem: 'Título demasiado largo' })]));
    render(<KnowledgeWhatsAppForm workspace={workspace} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver el formulario' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Publicar la versión nueva' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(apiFetch).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Publicar la versión nueva' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, publicar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Meta no aceptó la publicación');
    expect(await screen.findByText('Meta respondió: Título demasiado largo')).toBeInTheDocument();
  });

  it('explains why it cannot be published yet', async () => {
    apiFetch.mockResolvedValueOnce(reply([account({ can_publish: false, blocked: 'permission' })]));
    const { unmount } = render(<KnowledgeWhatsAppForm workspace={workspace} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver el formulario' }));
    expect(await screen.findByText(/Falta el permiso del servidor/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publicar en WhatsApp' })).toBeNull();
    unmount();
    apiFetch.mockResolvedValueOnce(reply([], { blocked: 'no_accounts' }));
    render(<KnowledgeWhatsAppForm workspace={workspace} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver el formulario' }));
    expect(await screen.findByText(/todavía no tiene un número de WhatsApp conectado/)).toBeInTheDocument();
  });

  it('refuses the form of another organization, a whole account number or an unknown shape', () => {
    expect(() => parseWhatsAppFormStatus({ ...reply([account()]), tenant: { id: 8, slug: 'otra' } }, workspace)).toThrow();
    expect(() => parseWhatsAppFormStatus(reply([account({ tail: '123456789012345' })]), workspace)).toThrow();
    expect(() => parseWhatsAppFormStatus(reply([account({ state: 'sent' })]), workspace)).toThrow();
    expect(parseWhatsAppFormStatus(reply([], { form: null, blocked: 'not_published' }), workspace).blocked).toBe('not_published');
  });
});
