import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PersonalComunidad from './PersonalComunidad';

const panel = vi.hoisted(() => vi.fn());
vi.mock('./comunidadesApi', () => ({ panel, mensaje: () => 'No se pudo.' }));

const vista = { empleados: [{ id: 4, nombre: 'Ramón Demo', puesto_texto: 'Encargado/a', ingreso: '2019-03-01', horario: 'Lunes a viernes de 7 a 15',
  ausente_hoy: true, recibo_del_mes: false, novedades: [{ id: 1, tipo_texto: 'Vacaciones', desde: '2026-12-21', hasta: '2026-12-27', nota: 'Lo cubre el suplente', quien: 'Admin Demo' }] }],
  puestos: [{ clave: 'encargado', texto: 'Encargado/a' }, { clave: 'limpieza', texto: 'Limpieza' }],
  tipos: [{ clave: 'vacaciones', texto: 'Vacaciones', con_hasta: true }, { clave: 'recibo_entregado', texto: 'Recibo de sueldo firmado', con_hasta: false }],
  resumen: { activos: 1, ausentes_hoy: 1, recibos_del_mes: 0 } };

const abrir = async () => {
  const view = render(<PersonalComunidad comunidadId={7} />);
  const details = view.container.querySelector('details')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
  await screen.findByText('Ramón Demo');
};

describe('PersonalComunidad', () => {
  beforeEach(() => { panel.mockReset().mockResolvedValue(vista); });

  it('shows who works there, who is away today and the trail of each one', async () => {
    await abrir();
    expect(screen.getByText('Ausente hoy')).toBeInTheDocument();
    expect(screen.getByText('0 de 1')).toBeInTheDocument();
    expect(screen.getByText(/21\/12\/2026 al 27\/12\/2026, cargó Admin Demo/)).toBeInTheDocument();
    expect(screen.getByText(/no calcula sueldos/)).toBeInTheDocument();
  });

  it('records a signed payslip with one date and no end date', async () => {
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Cargar novedad' }));
    fireEvent.change(screen.getByLabelText('Qué pasó'), { target: { value: 'recibo_entregado' } });
    expect(screen.queryByLabelText('Hasta (opcional)')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-12-22' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar novedad' }));
    await waitFor(() => expect(panel).toHaveBeenCalledWith('/api/v1/comunidades/7/personal/novedades',
      { method: 'POST', body: { empleado_id: 4, tipo: 'recibo_entregado', desde: '2026-12-22', hasta: null, nota: null } }));
  });

  it('adds a person', async () => {
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Agregar a una persona' }));
    fireEvent.change(screen.getByLabelText('Nombre y apellido'), { target: { value: 'Limpieza Demo' } });
    fireEvent.change(screen.getByLabelText('Puesto'), { target: { value: 'limpieza' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(panel).toHaveBeenCalledWith('/api/v1/comunidades/7/personal',
      { method: 'POST', body: { nombre: 'Limpieza Demo', puesto: 'limpieza', ingreso: null, horario: null } }));
  });
});
