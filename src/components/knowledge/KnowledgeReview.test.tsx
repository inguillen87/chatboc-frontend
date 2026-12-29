import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import KnowledgeReview, { parseReview } from './KnowledgeReview';
import type { KnowledgeWorkspace } from './institutionalAssistantContract';

const apiFetch = vi.fn();
vi.mock('@/utils/api', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));
const reviseWorkspace = vi.fn();
vi.mock('./institutionalAssistantContract', async (original) => ({ ...(await original<typeof import('./institutionalAssistantContract')>()),
  reviseWorkspace: (...args: unknown[]) => reviseWorkspace(...args) }));

const workspace = { tenant: { id: 7, slug: 'demo', name: 'Demo' }, revision: 'a'.repeat(64), visibility: 'public', can_edit: true, ui: {}, knowledge: null } as unknown as KnowledgeWorkspace;
const ui = { title: 'Revisión del contenido', show: 'Ver la revisión', hide: 'Cerrar', badge_one: '1 punto para revisar', badge_many: '{n} puntos para revisar',
  badge_none: 'Sin puntos para revisar', checked: 'Se revisaron {topics} temas y {links} enlaces.', all_good: 'No se encontraron datos que se contradigan ni enlaces por vencer.',
  kind_phone_area: 'El mismo número figura con dos características distintas', kind_hours: 'El mismo contacto figura con horarios distintos',
  accept: 'Está bien así', restore: 'Volver a avisar', accepted_done: 'Listo. No se vuelve a avisar mientras esos datos no cambien.',
  accept_failed: 'No se pudo guardar. Probá de nuevo.', accepted_title_one: '1 punto marcado como correcto', open_topic: 'Abrir «{title}»',
  link_expired: 'Dejó de mostrarse el {date}', link_renewed: 'Listo. El enlace se muestra seis meses más.', link_soon_many: 'Deja de mostrarse en {n} días, el {date}', more: 'Y {n} más.',
  stale_title: 'Temas sin cambios hace más de seis meses', stale_since: 'Sin cambios desde el {date}', empty: 'No hay contenido cargado para revisar.',
  unavailable: 'No se pudo hacer la revisión. Probá de nuevo en un momento.' };
// Every datum is invented.
const phone = { id: 'a'.repeat(24), kind: 'phone_area', about: null, values: [
  { value: '2964-555010', topics: [{ id: 'sedes', title: 'Sedes' }, { id: 'turnos', title: 'Turnos' }], more_topics: 2 },
  { value: '2901-555010', topics: [{ id: 'transporte', title: 'Transporte' }], more_topics: 0 }] };
const hours = { id: 'b'.repeat(24), kind: 'hours', about: '2901-555020', values: [
  { value: '8 a 16 h', topics: [{ id: 'sedes', title: 'Sedes' }], more_topics: 0 }, { value: '08:00 a 15:00', topics: [{ id: 'cud', title: 'Certificado' }], more_topics: 0 }] };
const reply = (extra: Record<string, unknown> = {}) => ({ contract_version: 'chatboc.institutional_review.v1', tenant: { id: 7, slug: 'demo' }, revision: 'r',
  checked: { topics: 12, links: 4 }, findings: [phone, hours], accepted: [], stale: [], stale_count: 0, pending: 3, ui,
  links: [{ id: 'guia', label: 'Guía de trámites', url: 'https://ejemplo.gob.ar/guia', state: 'expired', days: -3, date: '26 de diciembre de 2026', review_after: 'x',
    topics: [{ id: 'sedes', title: 'Sedes' }], more_topics: 0 }], ...extra });

describe('the review of the knowledge base', () => {
  beforeEach(() => { apiFetch.mockReset(); reviseWorkspace.mockReset(); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('shows the count before it is opened and each difference with the topics where it is', async () => {
    apiFetch.mockResolvedValueOnce(reply());
    const openTopic = vi.fn();
    // The card asks as soon as it comes into view.
    vi.stubGlobal('IntersectionObserver', class { constructor(private seen: (entries: Array<{ isIntersecting: boolean }>) => void) {}
      observe() { this.seen([{ isIntersecting: true }]); } disconnect() {} });
    render(<KnowledgeReview workspace={workspace} onOpenTopic={openTopic} />);
    expect(await screen.findByText('3 puntos para revisar')).toBeInTheDocument();
    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(apiFetch.mock.calls[0][0]).toBe('/api/admin/tenants/demo/institutional-assistant/review');
    expect(screen.queryByText('Datos que no coinciden')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver la revisión' }));
    expect(screen.getByText('Se revisaron 12 temas y 4 enlaces.')).toBeInTheDocument();
    expect(screen.getByText('El mismo número figura con dos características distintas')).toBeInTheDocument();
    expect(screen.getByText('2964-555010')).toBeInTheDocument();
    expect(screen.getByText('2901-555010')).toBeInTheDocument();
    expect(screen.getByText('Y 2 más.')).toBeInTheDocument();
    expect(screen.getByText(/· 2901-555020/)).toBeInTheDocument();
    expect(screen.getByText('Guía de trámites')).toBeInTheDocument();
    expect(screen.getByText('Dejó de mostrarse el 26 de diciembre de 2026')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir «Transporte»' }));
    expect(openTopic).toHaveBeenCalledWith('transporte', expect.any(HTMLElement));
  });

  it('lets the team say a difference is right, and take that back', async () => {
    apiFetch.mockResolvedValueOnce(reply());
    render(<KnowledgeReview workspace={workspace} />);
    // Without a way to tell what is in view, nothing is asked until the card is opened.
    expect(apiFetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ver la revisión' }));
    await screen.findByText('3 puntos para revisar');
    apiFetch.mockResolvedValueOnce(reply({ findings: [hours], accepted: [phone], pending: 2 }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Está bien así' })[0]);
    expect(await screen.findByText('2 puntos para revisar')).toBeInTheDocument();
    const [url, options] = apiFetch.mock.calls[1];
    expect(url).toBe('/api/admin/tenants/demo/institutional-assistant/review/accept');
    expect(options).toMatchObject({ method: 'POST', headers: { 'X-Chatboc-Knowledge': '1' }, body: { finding: 'a'.repeat(24) } });
    expect(screen.getByRole('status')).toHaveTextContent('No se vuelve a avisar');
    expect(screen.getByText('1 punto marcado como correcto')).toBeInTheDocument();
    apiFetch.mockResolvedValueOnce(reply());
    fireEvent.click(screen.getByRole('button', { name: 'Volver a avisar' }));
    await waitFor(() => expect(apiFetch.mock.calls[2][0]).toBe('/api/admin/tenants/demo/institutional-assistant/review/restore'));
    apiFetch.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Está bien así' }))[0]);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('No se pudo guardar. Probá de nuevo.'));
  });

  it('lets the team open a link, confirm it still works and keep it on show', async () => {
    apiFetch.mockResolvedValueOnce(reply());
    const saved = vi.fn();
    render(<KnowledgeReview workspace={workspace} onSaved={saved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver la revisión' }));
    const open = await screen.findByRole('link', { name: /Abrir el enlace/ });
    expect(open).toHaveAttribute('href', 'https://ejemplo.gob.ar/guia');
    expect(open).toHaveAttribute('target', '_blank');
    const fresh = { ...workspace, revision: 'b'.repeat(64) };
    reviseWorkspace.mockResolvedValueOnce(fresh);
    fireEvent.click(screen.getByRole('button', { name: 'Sigue funcionando: mostrarlo seis meses más' }));
    await waitFor(() => expect(reviseWorkspace).toHaveBeenCalledWith(workspace, { renew_links: ['guia'] }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Listo. El enlace se muestra seis meses más.'));
    expect(saved).toHaveBeenCalledWith(fresh);
    expect(screen.queryByText('Guía de trámites')).not.toBeInTheDocument();
    expect(screen.getByText('2 puntos para revisar')).toBeInTheDocument();
  });

  it('says when everything agrees, when there is nothing loaded and when it cannot be read', async () => {
    apiFetch.mockResolvedValueOnce(reply({ findings: [], links: [], pending: 0, stale_count: 31, stale: [{ id: 'viejo', title: 'Pensiones', updated_at: '2026-05-01', days: 242, date: '1 de mayo de 2026' }] }));
    const first = render(<KnowledgeReview workspace={workspace} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver la revisión' }));
    expect(await screen.findByText('Sin puntos para revisar')).toBeInTheDocument();
    expect(screen.getByText(/No se encontraron datos que se contradigan/)).toBeInTheDocument();
    expect(screen.getByText('Temas sin cambios hace más de seis meses (31)')).toBeInTheDocument();
    expect(screen.getByText('Sin cambios desde el 1 de mayo de 2026')).toBeInTheDocument();
    expect(screen.getByText('Y 30 más.')).toBeInTheDocument();
    first.unmount();
    apiFetch.mockResolvedValueOnce(reply({ findings: [], links: [], pending: 0, checked: { topics: 0, links: 0 } }));
    const second = render(<KnowledgeReview workspace={workspace} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver la revisión' }));
    expect(await screen.findByText('No hay contenido cargado para revisar.')).toBeInTheDocument();
    second.unmount();
    apiFetch.mockRejectedValueOnce(new Error('offline'));
    render(<KnowledgeReview workspace={workspace} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver la revisión' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo hacer la revisión.');
  });

  it('refuses the review of another organization or an unknown shape', () => {
    expect(() => parseReview({ ...reply(), tenant: { id: 8, slug: 'otra' } }, workspace)).toThrow();
    expect(() => parseReview(reply({ findings: [{ ...phone, id: 'corto' }] }), workspace)).toThrow();
    expect(() => parseReview(reply({ pending: -1 }), workspace)).toThrow();
    expect(() => parseReview(reply({ links: [{ id: 'x', label: null, state: 'otro', days: 1, date: 'hoy', topics: [], more_topics: 0 }] }), workspace)).toThrow();
    expect(parseReview(reply(), workspace).findings).toHaveLength(2);
  });
});
