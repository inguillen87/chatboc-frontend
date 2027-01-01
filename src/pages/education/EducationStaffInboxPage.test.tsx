import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiFetch } from '@/utils/api';
import EducationStaffInboxPage from './EducationStaffInboxPage';

vi.mock('@/context/TenantContext', () => ({ useTenant: () => ({ currentSlug: 'escuela-ejemplo', tenant: { nombre: 'Escuela Ejemplo', slug: 'escuela-ejemplo' } }) }));
vi.mock('@/hooks/useUser', () => ({ useUser: () => ({ user: { id: 9, name: 'Sofía' } }) }));
vi.mock('@/components/LazyMapLibreMap', () => ({ default: () => <div data-testid="mapa" /> }));

const caso = (id: number, asunto: string, extra: Record<string, unknown> = {}, ticket: Record<string, unknown> = {}) => ({
  school_case_id: id, case_type: 'documentacion', taxonomy_label: 'Documentación', sensitivity_level: 'normal', channel: 'whatsapp', course_label: '4º B', created_at: '2027-01-01T10:00:00Z',
  last_message_at: '2027-01-01T10:00:00Z', waiting_school_reply: true, ...extra,
  ticket: { type: 'pyme', id: id + 100, nro_ticket: 3000 + id, estado: 'nuevo', next_states: ['en_proceso', 'cerrado'], asunto, pregunta: 'Necesito el certificado.', asignado_a_id: null, ...ticket },
});
const pedidos: Array<{ ruta: string; metodo: string; cuerpo: unknown }> = [];
let casos: ReturnType<typeof caso>[], escuelas = 1;

const abrir = (ruta = '/t/escuela-ejemplo/educacion/staff/inbox') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[ruta]}><EducationStaffInboxPage /></MemoryRouter></QueryClientProvider>);

describe('the school office at work', () => {
  beforeEach(() => {
    pedidos.length = 0; escuelas = 1;
    casos = [caso(1, 'Certificado de alumno regular'), caso(2, 'Algo del recreo', { case_type: 'convivencia', taxonomy_label: 'Convivencia' }), caso(3, 'Reunión', { waiting_school_reply: false })];
    vi.mocked(apiFetch).mockImplementation(async (ruta: string, opciones: { method?: string; body?: unknown } = {}) => {
      pedidos.push({ ruta, metodo: opciones.method ?? 'GET', cuerpo: opciones.body });
      if (/\/cases\?/.test(ruta)) return { items: casos, count: casos.length };
      if (/\/cases\/\d+$/.test(ruta)) return { ...casos.find((c) => ruta.endsWith(`/${c.school_case_id}`))!, comments: [] };
      if (/operations\/summary/.test(ruta)) return { summary: { schools: escuelas } };
      // The greeting comes as a card, not as a sentence: drawing it whole is what used to break this screen.
      if (/whatsapp\/playbook/.test(ruta)) return { welcome: { assistant_label: 'Asistente', message: 'Hola, soy el asistente del colegio.', menu_action: 'menu' }, quick_menu: [{ id: 'm1', label: 'Documentación', category: 'documentacion', accepted_media: ['image'], requires_verification: true }] };
      if (/admin\/menu/.test(ruta)) return { taxonomy: [{ key: 'documentacion', label: 'Documentación', description: 'Certificados y constancias.' }], quick_menu: [] };
      if (/responder$/.test(ruta)) return { delivery: { delivery_results: { whatsapp: true } } };
      return {};
    });
  });
  afterEach(() => { cleanup(); vi.mocked(apiFetch).mockReset(); });

  it('opens with the figures, and each figure filters the list', async () => {
    abrir();
    const vistas = within(await screen.findByRole('group', { name: 'Qué pedidos ver' }));
    expect(vistas.getByRole('button', { name: /Abiertos\s*3/ })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(vistas.getByRole('button', { name: /Para cuidar\s*1/ }));
    expect(await screen.findByRole('button', { name: /Algo del recreo/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Certificado de alumno/ })).toBeNull();
  });

  it('answers through the channel that reaches the family, and keeps the text if it fails', async () => {
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: /Certificado de alumno/ }));
    const rapida = within(screen.getByRole('group', { name: 'Respuestas para empezar' })).getAllByRole('button')[0];
    fireEvent.click(rapida);
    expect(pedidos.some((p) => p.metodo === 'POST')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText('Respuesta enviada por WhatsApp.')).toBeInTheDocument();
    const envio = pedidos.find((p) => p.metodo === 'POST')!;
    expect(envio.ruta).toMatch(/\/tickets\/pyme\/101\/responder$/);
    expect(screen.getByRole('textbox', { name: 'Tu respuesta a la familia' })).toHaveValue('');

    vi.mocked(apiFetch).mockRejectedValueOnce(new Error(''));
    fireEvent.change(screen.getByRole('textbox', { name: 'Tu respuesta a la familia' }), { target: { value: 'Otra cosa' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled());
    expect(screen.getByRole('textbox', { name: 'Tu respuesta a la familia' })).toHaveValue('Otra cosa');
  });

  it('takes, marks and closes, saying who had it and what state it was in', async () => {
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: /Certificado de alumno/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Lo tomo yo' }));
    expect(await screen.findByText('Listo, este pedido es tuyo.')).toBeInTheDocument();
    expect(pedidos.find((p) => /\/assign$/.test(p.ruta))!.cuerpo).toEqual({ assignee_id: 9, expected_assignee_id: null });

    fireEvent.click(screen.getByRole('button', { name: /Marcar para cuidar/ }));
    fireEvent.change(within(screen.getByRole('alertdialog')).getByRole('textbox'), { target: { value: 'Motivo' } });
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Marcar para cuidar' }));
    expect(await screen.findByText(/La familia no ve esta marca/)).toBeInTheDocument();
    expect(pedidos.find((p) => /\/escalate$/.test(p.ruta))!.cuerpo).toEqual({ sensitivity_level: 'sensitive', reason: 'Motivo' });

    fireEvent.click(screen.getByRole('button', { name: /Cerrar pedido/ }));
    expect(pedidos.some((p) => /\/estado$/.test(p.ruta))).toBe(false);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cerrar pedido' }));
    expect(await screen.findByText('Pedido cerrado.')).toBeInTheDocument();
    expect(pedidos.find((p) => /\/estado$/.test(p.ruta))!.cuerpo).toEqual({ estado: 'cerrado', expected_estado: 'nuevo' });
  });

  it('shows what the families see and where each thing lands', async () => {
    abrir();
    fireEvent.click(await screen.findByRole('tab', { name: 'Qué ven las familias' }));
    expect(await screen.findByText('Hola, soy el asistente del colegio.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Llega a Documentación' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver los 2 pedidos abiertos' }));
    expect(await screen.findByRole('button', { name: /^Documentación\s*2/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('asks a new school for its name before anything else', async () => {
    casos = []; escuelas = 0; abrir();
    expect(await screen.findByRole('heading', { name: 'Primero, el nombre de tu escuela' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Nombre' })).toHaveValue('Escuela Ejemplo');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y empezar' }));
    await waitFor(() => expect(pedidos.find((p) => p.metodo === 'POST')).toMatchObject({ ruta: '/api/v1/education/schools', cuerpo: { name: 'Escuela Ejemplo', school_type: 'private' } }));
  });
});
