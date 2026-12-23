import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PrimerosPasos from './PrimerosPasos';

const panel = vi.hoisted(() => vi.fn());
vi.mock('./comunidadesApi', () => ({ panel, mensaje: () => 'No se pudo.' }));
// The global set-up replaces the reader with a stand-in; here the real one has to understand the file.
beforeEach(async () => {
  const real = await vi.importActual<typeof import('xlsx')>('xlsx'), doble = await import('xlsx');
  vi.mocked(doble.read).mockImplementation(real.read);
  vi.mocked(doble.utils.sheet_to_json).mockImplementation(real.utils.sheet_to_json as never);
});
const abrir = (props = {}) => {
  const onTerminar = vi.fn();
  render(<PrimerosPasos onCancelar={vi.fn()} onCambio={vi.fn()} onTerminar={onTerminar} {...props} />);
  return onTerminar;
};
const EDIFICIO = { id: 9, nombre: 'Edificio Demo', tipo: 'consorcio' };

describe('PrimerosPasos', () => {
  beforeEach(() => { panel.mockReset().mockResolvedValue({ comunidad: { id: 9 } }); });

  it('goes from nothing to a working community, saving each step', async () => {
    const onTerminar = abrir();
    fireEvent.click(screen.getByRole('radio', { name: /Barrio cerrado/ }));
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Barrio Demo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear y seguir' }));
    const titulo = await screen.findByRole('heading', { name: '¿Cuántos lotes tiene Barrio Demo?' });
    await waitFor(() => expect(titulo).toHaveFocus());
    expect(panel).toHaveBeenLastCalledWith('/api/v1/comunidades', { method: 'POST', body: { nombre: 'Barrio Demo', tipo: 'barrio_cerrado' } });
    fireEvent.change(screen.getByLabelText('Cantidad de lotes'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Lote 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y seguir' }));
    await screen.findByRole('heading', { name: '¿Quiénes son los vecinos?' });
    // Without the person saying so, no coefficient is made up.
    expect(panel).toHaveBeenLastCalledWith('/api/v1/comunidades/9/unidades', { method: 'POST', body: { unidades: [{ codigo: 'Lote 1' }, { codigo: 'Lote 3' }] } });
    fireEvent.change(screen.getByLabelText('Nombre y apellido'), { target: { value: 'Ana Demo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sumar' }));
    expect(screen.getByLabelText('Lote')).toHaveValue('Lote 3'); // ready for the next neighbour
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y terminar' }));
    await screen.findByRole('heading', { name: 'Barrio Demo ya está en marcha' });
    fireEvent.click(screen.getByRole('button', { name: /Publicar un aviso/ }));
    expect(onTerminar).toHaveBeenCalledWith(9, 'atencion');
  });

  it('shares the 100 % only when asked', async () => {
    abrir({ existente: EDIFICIO });
    fireEvent.change(screen.getByLabelText('Pisos'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Departamentos por piso'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Todos pagan lo mismo/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y seguir' }));
    await screen.findByRole('heading', { name: '¿Quiénes son los vecinos?' });
    expect(panel.mock.calls[0][1].body.unidades[3]).toEqual({ codigo: '2º B', piso: '2', coeficiente: '25.000000' });
  });

  it('takes units and neighbours from the same spreadsheet', async () => {
    abrir({ existente: EDIFICIO });
    fireEvent.click(screen.getByRole('button', { name: /Traer mi Excel/ }));
    const texto = 'Unidad;Titular;Teléfono\n101;Ana Demo;5492615550101\n102;Luis Demo;\n';
    const archivo = new File([texto], 'vecinos.csv');
    Object.defineProperty(archivo, 'text', { value: async () => texto });
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [archivo] } });
    await screen.findByText('Encontramos 2 unidades y 2 personas.');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y seguir' }));
    await screen.findByText('2 personas para guardar');
    expect(within(screen.getByText('Luis Demo', { exact: false })).getByText(/sin celular/)).toBeInTheDocument();
  });

  it('keeps the step and says why when saving fails', async () => {
    panel.mockRejectedValue(new Error('x'));
    abrir();
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Edificio Demo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear y seguir' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo.');
    expect(screen.getByLabelText('Nombre')).toHaveValue('Edificio Demo');
  });
});
