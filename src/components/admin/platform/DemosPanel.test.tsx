import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => vi.fn());
vi.mock('@/utils/api', () => ({ apiFetch: api, ApiError: class extends Error { body: unknown; } }));
import DemosPanel, { hace, paraLlamar, urlDe, type EnlaceDemo } from './DemosPanel';
import SeguimientoDemo, { MARCA_AUTOR } from '@/pages/demos/SeguimientoDemo';

const enlace: EnlaceDemo = { id: 5, codigo: 'abcd2345', sector: 'comercios', datos: { nombre: 'Tienda Demo', rubro: 'ropa' }, cliente: 'Laura', creado: '2026-12-23T00:00:00Z', aperturas: 3, pruebas: 1, contactos: 0, ultima_apertura: '2026-12-23T00:00:00Z' };
beforeEach(() => { api.mockReset(); localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); window.history.replaceState(null, '', '/'); });

describe('demo links panel', () => {
  it('creates a link and shows it ready to send', async () => {
    api.mockImplementation(async (_ruta: string, init?: { method?: string }) => init?.method ? { enlace } : { enlaces: [] });
    render(<DemosPanel />);
    await screen.findByText('Todavía no creaste ninguno.');
    fireEvent.click(screen.getByRole('button', { name: 'Comercio' }));
    fireEvent.change(screen.getByLabelText('Nombre del comercio'), { target: { value: 'Tienda Demo' } });
    fireEvent.change(screen.getByLabelText('Rubro'), { target: { value: 'ropa' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear enlace' }));
    const mandar = await screen.findByRole('link', { name: 'Mandar el enlace de Tienda Demo por WhatsApp' });
    expect(decodeURIComponent(mandar.getAttribute('href')!)).toContain('https://www.chatboc.ar/comercios/probar?nombre=Tienda+Demo&rubro=ropa&d=abcd2345');
    expect(api.mock.calls[1][1]).toMatchObject({ method: 'POST', body: { sector: 'comercios', datos: { nombre: 'Tienda Demo', rubro: 'ropa' } } });
    expect(localStorage.getItem(MARCA_AUTOR)).toBe('1');
  });
  it('says who to call and when, in words', () => {
    const ahora = Date.parse('2026-12-23T05:00:00Z');
    expect([hace(null), hace(enlace.ultima_apertura, ahora), paraLlamar(enlace, ahora), paraLlamar(enlace, ahora + 9 * 86400000), paraLlamar({ ...enlace, pruebas: 0 }, ahora), paraLlamar({ ...enlace, contactos: 1 }, ahora + 9 * 86400000)])
      .toEqual(['Todavía no lo abrieron', 'Lo abrieron hace 5 horas', true, false, false, true]);
    expect(urlDe(enlace)).not.toContain('Laura');
  });
});

describe('counting on the public page', () => {
  const montar = () => render(<><SeguimientoDemo /><div data-demo-telefono><button type="button">Pedir</button></div></>);
  it('adds one per action and visit, and says so', async () => {
    api.mockResolvedValue({}); window.history.replaceState(null, '', '/comercios/probar?nombre=X&d=abcd2345'); montar();
    fireEvent.click(screen.getByRole('button', { name: 'Pedir' })); fireEvent.click(screen.getByRole('button', { name: 'Pedir' }));
    await waitFor(() => expect(api.mock.calls.map(([ruta]) => ruta)).toEqual(['/api/public/demo-enlaces/abcd2345/abrir', '/api/public/demo-enlaces/abcd2345/probar']));
    expect(api.mock.calls[0][1]).toMatchObject({ skipAuth: true, omitCredentials: true, body: {} });
    expect(screen.getByText(/No registra quién sos/)).toBeInTheDocument();
  });
  it('counts nothing without a code, with a strange one, or for who made the link', () => {
    for (const query of ['', '?d=../admin', '?d=ABCD2345']) { window.history.replaceState(null, '', `/comercios/probar${query}`); montar().unmount(); }
    localStorage.setItem(MARCA_AUTOR, '1'); window.history.replaceState(null, '', '/comercios/probar?d=abcd2345'); montar();
    expect(api).not.toHaveBeenCalled();
  });
});
