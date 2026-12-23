import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LibroMovimientos, { planilla, type Movimiento } from './LibroMovimientos';

const panel = vi.hoisted(() => vi.fn());
vi.mock('./comunidadesApi', () => ({ panel, mensaje: () => 'Revisá los meses.' }));
vi.mock('./ComunidadExpensas', () => ({ dinero: (v: string) => `$ ${v}` }));

const gasto: Movimiento = { clave: 'g1', fecha: '2026-10-08', periodo: '2026-10', tipo: 'egreso', concepto: 'Limpieza de tanques', detalle: 'Aguas Claras',
  rubro: 'mantenimiento', comprobante: 'FC-A 0001-00000042', comprobante_url: 'https://archivos.example/fc42.pdf', estado: 'liquidado', cuenta: true, importe: '80000.00' };
const borrador: Movimiento = { ...gasto, clave: 'g2', concepto: 'Pintura del hall', comprobante: null, comprobante_url: null, estado: 'en borrador', cuenta: false, importe: '500000.00' };
const pago: Movimiento = { clave: 'p1', fecha: '2026-11-05', periodo: '2026-11', tipo: 'ingreso', concepto: 'Pago de expensas · 3B', detalle: 'transferencia',
  rubro: null, comprobante: 'TRF 7781', comprobante_url: null, estado: 'registrado', cuenta: true, importe: '100000.00' };
const vista = { moneda: 'ARS', movimientos: [pago, gasto, borrador],
  totales: { ingresos: '100000.00', egresos: '80000.00', resultado: '20000.00', egresos_con_comprobante: 1, egresos_cantidad: 1 },
  fondo_de_reserva: [{ periodo: '2026-10', aporte: '20000.00', acumulado: '20000.00' }, { periodo: '2026-11', aporte: '25000.00', acumulado: '45000.00' }] };

const abrir = async () => {
  const view = render(<LibroMovimientos comunidadId={7} comunidad="Edificio Mirador" />);
  const details = view.container.querySelector('details')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
  await screen.findByText('Limpieza de tanques');
};

describe('LibroMovimientos', () => {
  beforeEach(() => { panel.mockReset().mockResolvedValue(vista); });

  it('shows each movement with its document and marks what has none', async () => {
    await abrir();
    expect(panel).toHaveBeenCalledWith('/api/v1/comunidades/7/libro');
    expect(screen.getByRole('link', { name: /FC-A 0001-00000042/ })).toHaveAttribute('href', 'https://archivos.example/fc42.pdf');
    expect(screen.getByText('Sin comprobante')).toBeInTheDocument();
    expect(screen.getByText('1 de 1')).toBeInTheDocument();
    expect(screen.getByText('Lo aportado en cada período, sumado')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ingresos' }));
    expect(screen.queryByText('Limpieza de tanques')).not.toBeInTheDocument();
    expect(screen.getByText('Pago de expensas · 3B')).toBeInTheDocument();
  });

  it('asks again with the months chosen', async () => {
    await abrir();
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ver' }));
    await waitFor(() => expect(panel).toHaveBeenLastCalledWith('/api/v1/comunidades/7/libro?desde=2026-11'));
  });

  it('writes a spreadsheet Excel in Spanish opens as-is', () => {
    const lineas = planilla([gasto, borrador]).split('\r\n');
    expect(lineas[0]).toContain('Fecha;Período;Tipo;Concepto');
    expect(lineas[1]).toBe('08/10/2026;2026-10;Egreso;Limpieza de tanques;Aguas Claras;mantenimiento;FC-A 0001-00000042;https://archivos.example/fc42.pdf;liquidado;80000,00');
    expect(lineas[2]).toContain('en borrador;500000,00');
  });
});
