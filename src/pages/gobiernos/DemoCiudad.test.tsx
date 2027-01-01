import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/utils/api';
import DemoCiudad from './DemoCiudad';
import { arribosDeEjemplo, avanzar, buscarCiudades, elegirPuntos, esCalle, leerCiudades, reclamosDeEjemplo, sumarReclamo, type Punto } from './demoCiudad';

vi.mock('./MapaCiudad', () => ({ default: ({ reclamos }: { reclamos: unknown[] }) => <div data-testid="mapa">{reclamos.length}</div> }));
const localidad = (nombre: string, provincia: string, lat = -34.5, lon = -60.9) => ({ nombre, provincia: { nombre: provincia }, departamento: { nombre }, centroide: { lat, lon } });
const responder = (...localidades: unknown[]) => vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ localidades }) } as Response);
const buscar = (texto: string) => { fireEvent.change(screen.getByLabelText('¿Cuál es tu localidad?'), { target: { value: texto } }); fireEvent.click(screen.getByRole('button', { name: 'Buscar' })); };

describe('demo with the visitor’s own town', () => {
  beforeEach(() => { window.scrollTo = vi.fn(); window.history.replaceState(null, '', '/'); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('opens the right town from a shared link', async () => {
    responder(localidad('Junín', 'Buenos Aires'), localidad('Junín', 'Mendoza', -33.1, -68.4));
    window.history.replaceState(null, '', '/municipios/probar?ciudad=Jun%C3%ADn&provincia=Mendoza');
    render(<DemoCiudad />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Junín' })).toBeInTheDocument(); expect(screen.getByText(/^Mendoza\. Reclamos/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar de ciudad' })); expect(window.location.search).toBe('');
  });

  it('lets them choose between towns with the same name', async () => {
    const red = responder(localidad('Junín', 'Buenos Aires'), localidad('Junín', 'Mendoza', -33.1, -68.4));
    render(<DemoCiudad />); buscar('junin');
    fireEvent.click(await screen.findByRole('button', { name: /Junín\s*Mendoza/ }));
    expect(screen.getByRole('heading', { level: 1, name: 'Junín' })).toHaveFocus();
    expect(String(red.mock.calls[0][0])).toMatch(/^https:\/\/apis\.datos\.gob\.ar\/georef\/api\/localidades\?nombre=junin&/);
    expect(screen.getByRole('link', { name: /Escribinos/ })).toHaveAttribute('href', expect.stringContaining(encodeURIComponent('Junín, Mendoza')));
  });

  it('opens an example with one tap, even when the public list also brings towns with similar names', async () => {
    responder(localidad('Rafael Calzada', 'Buenos Aires'), localidad('Rafaela', 'Santa Fe', -31.2, -61.5), localidad('San Rafael', 'Mendoza', -34.6, -68.3));
    render(<DemoCiudad />);
    fireEvent.click(screen.getByRole('button', { name: 'Rafaela' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Rafaela' })).toBeInTheDocument();
    expect(window.location.search).toContain('provincia=Santa+Fe');
  });

  it('takes a claim from the phone to the crew and its news back to the phone', async () => {
    responder(localidad('Ushuaia', 'Tierra del Fuego, Antártida e Islas del Atlántico Sur'));
    render(<DemoCiudad />); buscar('Ushuaia');
    await waitFor(() => expect(screen.getByTestId('mapa')).toHaveTextContent('9'));
    expect(screen.getByText(/^Tierra del Fuego\. Reclamos de ejemplo/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Bache' }));
    expect(screen.getByTestId('mapa')).toHaveTextContent('10');
    fireEvent.click(screen.getByRole('button', { name: 'Mandar cuadrilla, reclamo 10' }));
    fireEvent.click(screen.getByRole('button', { name: 'Marcar resuelto, reclamo 10' }));
    const log = within(screen.getByRole('log'));
    expect(log.getByText(/cuadrilla de Obras va en camino/)).toBeInTheDocument(); expect(log.getByText(/Reclamo 10: ¡resuelto!/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /reclamo 10$/ })).toBeNull();
  });

  it('answers when the bus comes, closer each time they ask', async () => {
    responder(localidad('Ushuaia', 'Tierra del Fuego, Antártida e Islas del Atlántico Sur'));
    render(<DemoCiudad />); buscar('Ushuaia');
    await waitFor(() => expect(screen.getByTestId('mapa')).toHaveTextContent('9'));
    const preguntar = screen.getByRole('button', { name: '¿Cuándo pasa el colectivo?' });
    fireEvent.click(preguntar);
    const log = within(screen.getByRole('log'));
    expect(log.getByText(/Parada 1234, Plaza principal\.\s+Línea 110 a Centro: llega en 3 minutos\.\s+Línea 45 a Terminal: llega en 9 minutos\.\s+Línea 62 a Hospital: llega en 16 minutos\.\s+Horarios de ejemplo\./)).toBeInTheDocument();
    fireEvent.click(preguntar);
    expect(log.getByText(/Línea 110 a Centro: llega en 1 minuto\./)).toBeInTheDocument();
    // A question, not a claim: the map keeps its nine.
    expect(screen.getByTestId('mapa')).toHaveTextContent('9');
    expect(arribosDeEjemplo(2)).toMatch(/^Parada 1234, Plaza principal\.\nLínea 45 a Terminal: llega en 5 minutos\.\nLínea 62 a Hospital: llega en 12 minutos\.\nLínea 110 a Centro: llega en 19 minutos\./);
    expect(arribosDeEjemplo(8)).toContain('Línea 62 a Hospital: está llegando.');
  });

  it('answers «ayuda» with example phones that are labelled as examples', async () => {
    responder(localidad('Ushuaia', 'Tierra del Fuego, Antártida e Islas del Atlántico Sur'));
    render(<DemoCiudad />); buscar('Ushuaia');
    await waitFor(() => expect(screen.getByTestId('mapa')).toHaveTextContent('9'));
    fireEvent.click(screen.getByRole('button', { name: 'Ayuda' }));
    const log = within(screen.getByRole('log'));
    expect(log.getByText(/Teléfonos de ayuda\.\s+000 0001: Emergencias médicas \(gratis, las 24 horas\)\./)).toBeInTheDocument();
    expect(log.getByText(/Teléfonos de ejemplo: cada municipio carga los suyos\./)).toBeInTheDocument();
    // No real emergency number is shown in a demo.
    expect(screen.getByRole('log').textContent).not.toMatch(/\b(911|107|144|100|102|103|0800)\b/);
    expect(screen.getByTestId('mapa')).toHaveTextContent('9');
  });

  it('answers what happens in a zone with example days that are labelled as examples', async () => {
    responder(localidad('Ushuaia', 'Tierra del Fuego, Antártida e Islas del Atlántico Sur'));
    render(<DemoCiudad />); buscar('Ushuaia');
    await waitFor(() => expect(screen.getByTestId('mapa')).toHaveTextContent('9'));
    fireEvent.click(screen.getByRole('button', { name: 'Recolección en mi zona' }));
    const log = within(screen.getByRole('log'));
    expect(log.getByText('Recolección Centro')).toBeInTheDocument();
    expect(log.getByText(/Zona Centro\.\s+Recolección de residuos: lunes, miércoles y viernes, de noche\.\s+Poda: primera semana de agosto\.\s+Días de ejemplo: cada municipio carga los suyos\./)).toBeInTheDocument();
    expect(screen.getByTestId('mapa')).toHaveTextContent('9');
  });

  it('hands the booking link in the chat and lets the visitor book an invented appointment that goes nowhere', async () => {
    const red = responder(localidad('Ushuaia', 'Tierra del Fuego, Antártida e Islas del Atlántico Sur'));
    render(<DemoCiudad />); buscar('Ushuaia');
    await waitFor(() => expect(screen.getByTestId('mapa')).toHaveTextContent('9'));
    fireEvent.click(screen.getByRole('button', { name: 'Sacar un turno' }));
    expect(within(screen.getByRole('log')).getByText(/Turnos\.\s+Podés sacar turno para: Licencia de conducir y Castración de mascotas\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Turnos' }));
    expect(screen.getByRole('heading', { level: 2, name: 'El vecino saca un turno solo' })).toBeInTheDocument();
    const pedidos = red.mock.calls.length, alServidor = vi.mocked(apiFetch).mock.calls.length;
    fireEvent.click(await screen.findByRole('radio', { name: 'Licencia de conducir' }));
    const dias = await screen.findByRole('group', { name: '2. Elegí el día' });
    fireEvent.click(within(dias).getAllByRole('radio')[0]);
    fireEvent.click(within(screen.getByRole('group', { name: '3. Elegí el horario' })).getAllByRole('radio')[0]);
    expect(screen.getByText('En esta demostración no se guarda ni se envía lo que escribas.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Nombre y apellido'), { target: { value: 'Ana Ejemplo' } });
    fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '30111222' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar turno' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Turno confirmado' })).toBeInTheDocument();
    expect(screen.getByText('EJEMPLO')).toBeInTheDocument();
    expect(screen.getByText(/Demostración: no se guardó nada y el código es inventado\./)).toBeInTheDocument();
    // Nothing was asked to any server for the booking, and the demo offers no calendar file.
    expect(red.mock.calls.length).toBe(pedidos);
    expect(vi.mocked(apiFetch).mock.calls.length).toBe(alServidor);
    expect(screen.queryByRole('button', { name: 'Agregar a mi calendario' })).not.toBeInTheDocument();
  });

  it('says so when the town is not found or the public service is down', async () => {
    const red = responder(); render(<DemoCiudad />); buscar('zzzz');
    expect(await screen.findByText(/No la encontramos/)).toBeInTheDocument();
    red.mockRejectedValue(new Error('red')); buscar('zzzz');
    expect(await screen.findByText(/no responde/)).toBeInTheDocument();
    red.mockClear(); buscar('ab'); expect(red).not.toHaveBeenCalled();
  });

  it('asks the census register for a town the first one lacks', async () => {
    const red = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => ({ ok: true, json: async () => String(url).includes('localidades-censales')
      ? { localidades_censales: [localidad('Tolhuin', 'Tierra del Fuego'), localidad('Otra', 'Chaco')] } : { localidades: [] } }) as Response);
    expect((await buscarCiudades('tolhuin')).map((c) => c.nombre)).toEqual(['Tolhuin']);
    await buscarCiudades('CABA'); expect(String(red.mock.calls[2][0])).toContain('nombre=Ciudad+de+Buenos+Aires');
    red.mockResolvedValue({ ok: true, json: async () => ({ localidades: [localidad('Junín de los Andes', 'Neuquén'), localidad('Junín', 'Mendoza')] }) } as Response);
    red.mockClear(); expect((await buscarCiudades('junin'))[0].nombre).toBe('Junín'); expect(red).toHaveBeenCalledTimes(1);
  });

  it('drops repeated or incomplete places and keeps claims moving one way', () => {
    expect(leerCiudades({ localidades: [localidad('San Martín', 'Mendoza'), localidad('San Martín', 'Mendoza', -33), { nombre: 'x' }, null] })).toHaveLength(1);
    expect(leerCiudades(null)).toEqual([]);
    const lista = sumarReclamo(reclamosDeEjemplo(), 'luz');
    expect(lista[9]).toEqual({ id: 10, tipo: 'luz', estado: 'nuevo', propio: true });
    expect(avanzar(avanzar(avanzar(lista, 10), 10), 10)[9].estado).toBe('resuelto');
  });

  it('puts the examples on real streets, apart, and always finds enough places', () => {
    const centro: Punto = [-60.946, -34.594], calles: Punto[] = Array.from({ length: 400 }, (_, i) => [centro[0] + (i % 20 - 10) * 0.0011, centro[1] + (Math.floor(i / 20) - 10) * 0.0009]);
    const puntos = elegirPuntos(centro, calles, 24);
    expect(puntos).toHaveLength(24); expect(puntos.every((p) => calles.includes(p))).toBe(true); expect(new Set(puntos.map(String)).size).toBe(24);
    expect(elegirPuntos(centro, [], 24)).toHaveLength(24);
    // By the sea: nothing in the water, with streets or without them.
    const alNorte = (p: Punto) => p[1] > centro[1];
    expect(elegirPuntos(centro, calles, 24, alNorte).every(alNorte)).toBe(true);
    expect(elegirPuntos(centro, [], 24, alNorte).filter(alNorte)).toHaveLength(24);
    expect(elegirPuntos(centro, [], 24, () => false)).toEqual([centro]);
    expect([{ class: 'minor' }, { kind: 'minor_road' }, { kind: 'path' }, { kind: 'rail' }, null].map(esCalle)).toEqual([true, true, false, false, false]);
  });
});
