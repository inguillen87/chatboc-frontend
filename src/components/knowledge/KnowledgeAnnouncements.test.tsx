import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import KnowledgeAnnouncements, { noticeProblems, parseAnnouncements } from './KnowledgeAnnouncements';
import type { KnowledgeWorkspace } from './institutionalAssistantContract';

const apiFetch = vi.fn();
vi.mock('@/utils/api', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

const workspace = { tenant: { id: 7, slug: 'demo', name: 'Demo' }, revision: 'a'.repeat(64), visibility: 'public', can_edit: true, ui: {}, knowledge: null } as unknown as KnowledgeWorkspace;
const ui = { title: 'Avisos por WhatsApp', intro: 'Para avisar un cambio.', audience_none: 'Todavía nadie pidió avisos.', audience_one: '1 persona pidió recibir avisos.',
  audience_many: '{n} personas pidieron recibir avisos.', signup_on: 'Se anotan escribiendo ALTA.', signup_off: 'La invitación a anotarse todavía no está activada en el WhatsApp del organismo.',
  write: 'Escribí el aviso', write_help: 'Un solo párrafo de hasta {max} caracteres.', preview: 'Así lo recibe la persona', counter: '{n} de {max}', too_long: 'El aviso supera los {max} caracteres.',
  line_breaks: 'El aviso tiene que ir en un solo párrafo.', spaces: 'Hay muchos espacios seguidos.', template_title: 'Plantilla para pedirle a Meta', template_help: 'Meta aprueba este texto una sola vez.',
  category_note: 'Categoría propuesta: marketing.', copy: 'Copiar el texto de la plantilla', copied: 'Texto copiado.', send: 'Enviar el aviso',
  sending_blocked: 'El envío se activa cuando la plantilla esté aprobada en la cuenta de WhatsApp del organismo.', show: 'Ver avisos', hide: 'Cerrar', unavailable: 'No se pudo consultar el estado de los avisos.' };
const reply = (extra: Record<string, unknown> = {}) => ({ contract_version: 'chatboc.institutional_announcements.v1', tenant: { id: 7, slug: 'demo' }, organization: 'Demo',
  audience: 12, signup_offered: true, sending: { available: false, blocked: 'template_not_approved' }, limits: { notice: 60 },
  template: { name: 'aviso_del_organismo', language: 'es_AR', category: 'MARKETING', body: '{{1}} te avisa:\n\n{{2}}\n\nRecibís este mensaje porque pediste avisos por WhatsApp.',
    footer: 'Para dejar de recibirlos, respondé BAJA.', quick_reply: 'BAJA', example: ['Demo', 'El lunes la oficina atiende de 9 a 13.'] }, ui, ...extra });

describe('notices by WhatsApp in the panel', () => {
  beforeEach(() => apiFetch.mockReset());
  afterEach(cleanup);

  it('says how many people asked, previews the notice as it arrives and keeps sending off', async () => {
    apiFetch.mockResolvedValueOnce(reply());
    render(<KnowledgeAnnouncements workspace={workspace} />);
    expect(apiFetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ver avisos' }));
    expect(await screen.findByText('12 personas pidieron recibir avisos.')).toBeInTheDocument();
    expect(apiFetch.mock.calls[0][0]).toBe('/api/admin/tenants/demo/institutional-assistant/announcements');
    const preview = screen.getByRole('group', { name: 'Así lo recibe la persona' });
    expect(preview).toHaveTextContent('Demo te avisa: El lunes la oficina atiende de 9 a 13. Recibís este mensaje porque pediste avisos por WhatsApp.');
    fireEvent.change(screen.getByLabelText('Escribí el aviso'), { target: { value: 'Mañana no hay atención.' } });
    expect(preview).toHaveTextContent('Demo te avisa: Mañana no hay atención.');
    expect(within(preview).getByText('Para dejar de recibirlos, respondé BAJA.')).toBeInTheDocument();
    expect(screen.getByText('23 de 60')).toBeInTheDocument();
    const send = screen.getByRole('button', { name: 'Enviar el aviso' });
    expect(send).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(send);
    expect(apiFetch).toHaveBeenCalledTimes(1);                          // nothing is ever sent from here
    expect(screen.getByText(/El envío se activa cuando la plantilla esté aprobada/)).toBeInTheDocument();
  });

  it('explains what a notice cannot carry, as it is written', async () => {
    apiFetch.mockResolvedValueOnce(reply({ audience: 1, signup_offered: false }));
    render(<KnowledgeAnnouncements workspace={workspace} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver avisos' }));
    expect(await screen.findByText('1 persona pidió recibir avisos.')).toBeInTheDocument();
    expect(screen.getByText(/todavía no está activada/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Escribí el aviso'), { target: { value: `${'x'.repeat(61)}\nOtra línea` } });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('El aviso supera los 60 caracteres.');
    expect(alert).toHaveTextContent('El aviso tiene que ir en un solo párrafo.');
    expect(screen.getByLabelText('Escribí el aviso')).toHaveAttribute('aria-invalid', 'true');
  });

  it('applies the same rules as the server and refuses another organization', () => {
    expect(noticeProblems('El lunes la oficina atiende de 9 a 13.', 550)).toEqual([]);
    expect(noticeProblems(`${'x'.repeat(551)}\nOtra${' '.repeat(5)}.`, 550)).toEqual(['too_long', 'line_breaks', 'spaces']);
    expect(() => parseAnnouncements({ ...reply(), tenant: { id: 8, slug: 'otra' } }, workspace)).toThrow();
    expect(() => parseAnnouncements(reply({ audience: -1 }), workspace)).toThrow();
    expect(() => parseAnnouncements(reply({ template: { ...reply().template, body: 'Sin variables' } }), workspace)).toThrow();
  });
});
