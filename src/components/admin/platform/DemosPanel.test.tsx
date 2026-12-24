import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => vi.fn());
vi.mock('@/utils/api', () => ({ apiFetch: api, ApiError: class extends Error { body: unknown; } }));
vi.mock('@/pages/gobiernos/demoCiudad', () => ({ buscarCiudades: vi.fn() }));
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
  it('shows who asked to be called and deletes their data when done', async () => {
    api.mockImplementation(async (ruta: string) => ruta.includes('demo-contactos') ? { id: 9 } : { enlaces: [], contactos: [{ id: 9, nombre: 'Laura', telefono: '2615550101', sector: 'colegios', demo: 'Escuela Demo', creado: new Date().toISOString() }],
      uso: { dias: 30, sectores: [{ sector: 'colegios', aperturas: 10, pruebas: 4, contactos: 1 }] } });
    render(<DemosPanel />);
    expect(await screen.findByRole('link', { name: 'Escribirle a Laura por WhatsApp' })).toHaveAttribute('href', expect.stringContaining('wa.me/5492615550101?'));
    expect(screen.getByText('Colegio: Escuela Demo')).toBeInTheDocument(); expect(screen.getByText('40 % de quienes la abren, la prueban')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ya contacté a Laura: borrar sus datos' }));
    await waitFor(() => expect(screen.queryByText('Laura')).toBeNull());
    expect(api.mock.calls.at(-1)![0]).toBe('/api/admin/demo-contactos/9/borrar');
  });
  it('says who to call and when, in words', () => {
    const ahora = Date.parse('2026-12-23T05:00:00Z');
    expect([hace(null), hace(enlace.ultima_apertura, ahora), paraLlamar(enlace, ahora), paraLlamar(enlace, ahora + 9 * 86400000), paraLlamar({ ...enlace, pruebas: 0 }, ahora), paraLlamar({ ...enlace, contactos: 1 }, ahora + 9 * 86400000)])
      .toEqual(['Todavía no lo abrieron', 'Lo abrieron hace 5 horas', true, false, false, true]);
    expect(urlDe(enlace)).not.toContain('Laura');
  });
});

describe('what happens under a demo', () => {
  const montar = () => render(<main><SeguimientoDemo /><div data-demo-telefono><button type="button">Pedir</button></div></main>);
  const rutas = () => api.mock.calls.map(([ruta]) => ruta);
  it('adds one per action and visit to the demo, and to the link when there is one', async () => {
    api.mockResolvedValue({}); window.history.replaceState(null, '', '/comercios/probar?nombre=X&d=abcd2345'); montar();
    fireEvent.click(screen.getByRole('button', { name: 'Pedir' })); fireEvent.click(screen.getByRole('button', { name: 'Pedir' }));
    await waitFor(() => expect(rutas()).toEqual(['/api/public/demo-uso/comercios/abrir', '/api/public/demo-enlaces/abcd2345/abrir', '/api/public/demo-uso/comercios/probar', '/api/public/demo-enlaces/abcd2345/probar']));
    expect(api.mock.calls[0][1]).toMatchObject({ skipAuth: true, omitCredentials: true, body: {} });
    expect(screen.getByText(/No registra quién sos/)).toBeInTheDocument();
  });
  it('takes a request to be called with only a name, a number and the demo', async () => {
    api.mockResolvedValue({}); window.history.replaceState(null, '', '/municipios/probar?ciudad=Jun%C3%ADn&provincia=Mendoza'); montar();
    expect(screen.queryByText(/No registra quién sos/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Tu nombre'), { target: { value: 'Laura' } }); fireEvent.change(screen.getByLabelText('Tu WhatsApp'), { target: { value: '261 555 0101' } });
    fireEvent.click(screen.getByRole('button', { name: 'Que me llamen' }));
    expect(await screen.findByRole('status')).toHaveTextContent('¡Listo! Te escribimos por WhatsApp.');
    expect(api.mock.calls.at(-1)).toEqual(['/api/public/demo-contactos', expect.objectContaining({ body: { nombre: 'Laura', telefono: '261 555 0101', sector: 'municipios', demo: 'Junín' } })]);
  });
  it('keeps what was typed and says why when it cannot be saved', async () => {
    api.mockImplementation(async (ruta: string) => { if (ruta.endsWith('demo-contactos')) throw Object.assign(new (await import('@/utils/api')).ApiError('x'), { body: { reason_code: 'demo_contacto_telefono' } }); return {}; });
    window.history.replaceState(null, '', '/colegios/probar'); montar();
    fireEvent.change(screen.getByLabelText('Tu nombre'), { target: { value: 'Laura' } }); fireEvent.change(screen.getByLabelText('Tu WhatsApp'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Que me llamen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('con el código de área'); expect(screen.getByLabelText('Tu nombre')).toHaveValue('Laura');
  });
  it('counts nothing for who makes the links, and ignores strange codes', () => {
    api.mockResolvedValue({}); window.history.replaceState(null, '', '/comercios/probar?d=../admin'); montar().unmount();
    expect(rutas()).toEqual(['/api/public/demo-uso/comercios/abrir']); api.mockClear(); sessionStorage.clear();
    localStorage.setItem(MARCA_AUTOR, '1'); window.history.replaceState(null, '', '/comercios/probar?d=abcd2345'); montar();
    expect(api).not.toHaveBeenCalled();
  });
});
