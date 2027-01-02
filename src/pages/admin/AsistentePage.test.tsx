import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AsistentePage } from './AsistentePage';

const api = vi.hoisted(() => ({ leerAsistente: vi.fn(), guardarAsistente: vi.fn(), probarAsistente: vi.fn() }));
const sesion = vi.hoisted(() => ({ user: { id: 1, rol: 'admin', tenant_slug: 'tienda' } as Record<string, unknown> }));
vi.mock('@/api/asistente', () => api);
vi.mock('@/context/TenantContext', () => ({ useTenant: () => ({ currentSlug: null }) }));
vi.mock('@/hooks/useUser', () => ({ useUser: () => ({ user: sesion.user, loading: false, hasVerifiedSession: true, organizationProfileVerified: true }) }));

const vacia = { name: null, tone: null, length: null, notes: null };
const datos = {
  contract_version: 'assistant.voice.v1', organization: 'Almacén Ejemplo', can_edit: true, name_fixed: false, fixed_answers: false,
  settings: { ...vacia, name: 'Lumi' },
  tones: [{ id: 'cercano', label: 'Cercano', help: 'De vos.', example: 'Dale, lo vemos juntos.' }, { id: 'formal', label: 'Formal', help: 'De usted.', example: 'Con gusto lo asisto.' }],
  lengths: [{ id: 'breve', label: 'Breve', help: 'Una o dos oraciones.' }],
  note_ideas: ['Ofrecé ver el catálogo.'], limits: { name: 60, notes: 1500, question: 300 },
};
const show = (url = '/admin/asistente') => render(<MemoryRouter initialEntries={[url]}><QueryClientProvider client={new QueryClient()}><Routes><Route path="/admin/asistente" element={<AsistentePage />} /><Route path="/403" element={<p>Sin acceso</p>} /></Routes></QueryClientProvider></MemoryRouter>);

describe('how the assistant speaks', () => {
  beforeEach(() => { Object.values(api).forEach((f) => f.mockReset()); api.leerAsistente.mockResolvedValue(datos); });
  afterEach(cleanup);

  it('shows the tone before asking anything and saves only what changed on screen', async () => {
    api.guardarAsistente.mockImplementation(async (_slug: string, settings: object) => ({ ...datos, settings }));
    show();
    expect(await screen.findByLabelText('Nombre')).toHaveValue('Lumi');
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: /Formal/ }));
    expect(screen.getByText('Con gusto lo asisto.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ofrecé ver el catálogo.' }));
    expect(screen.getByLabelText('Indicaciones propias')).toHaveValue('Ofrecé ver el catálogo.');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Guardado. Ya responde así.')).toBeInTheDocument();
    expect(api.guardarAsistente).toHaveBeenCalledWith('tienda', { name: 'Lumi', tone: 'formal', length: null, notes: 'Ofrecé ver el catálogo.' });

    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(await screen.findByText('Volvió a como estaba.')).toBeInTheDocument();
    expect(api.guardarAsistente).toHaveBeenLastCalledWith('tienda', datos.settings);
    expect(screen.getByLabelText('Indicaciones propias')).toHaveValue('');
  });

  it('answers a question with the unsaved changes and compares it with what is saved', async () => {
    api.probarAsistente.mockResolvedValueOnce({ answer: 'Con gusto.', reason_code: null }).mockResolvedValueOnce({ answer: 'Dale.', reason_code: null });
    show();
    fireEvent.click(await screen.findByRole('radio', { name: /Formal/ }));
    fireEvent.change(screen.getByLabelText('Pregunta de prueba'), { target: { value: '¿Abren hoy?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar la pregunta' }));
    expect(await screen.findByText('Con gusto.')).toBeInTheDocument();
    expect(api.probarAsistente).toHaveBeenLastCalledWith('tienda', { ...datos.settings, tone: 'formal' }, '¿Abren hoy?');
    fireEvent.click(screen.getByRole('button', { name: 'Comparar con lo guardado' }));
    expect(await screen.findByText('Dale.')).toBeInTheDocument();
    expect(api.probarAsistente).toHaveBeenLastCalledWith('tienda', datos.settings, '¿Abren hoy?');
    expect(api.guardarAsistente).not.toHaveBeenCalled();
  });

  it('keeps what was written when it cannot be saved or answered', async () => {
    api.guardarAsistente.mockImplementation(() => new Promise((_, reject) => setTimeout(() => reject(new Error('caída')), 0)));
    api.probarAsistente.mockResolvedValue({ answer: null, reason_code: 'model_unavailable' });
    show();
    fireEvent.change(await screen.findByLabelText('Nombre'), { target: { value: 'Nora' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText(/No se pudo guardar/)).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre')).toHaveValue('Nora');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: '¿Qué necesito para empezar?' }));
    expect(await screen.findByText(/no pudo responder la prueba/)).toBeInTheDocument();
  });

  it('says when tone does not apply and never opens another organization', async () => {
    api.leerAsistente.mockResolvedValue({ ...datos, fixed_answers: true, name_fixed: true });
    const { unmount } = show();
    expect(await screen.findByText(/tal como están escritos/)).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre')).toBeDisabled();
    unmount(); api.leerAsistente.mockClear();
    show('/admin/asistente?tenant_slug=otra');
    expect(screen.getByText('Sin acceso')).toBeInTheDocument();
    expect(api.leerAsistente).not.toHaveBeenCalled();
  });
});
