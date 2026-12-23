import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CierreDelMes, { textoCierre, type Cierre, type FilaCierre } from './CierreDelMes';

const panel = vi.hoisted(() => vi.fn());
vi.mock('./comunidadesApi', () => ({ panel, mensaje: () => 'No se pudo.' }));
const fila: FilaCierre = { id: 7, nombre: 'Edificio Demo', tipo: 'consorcio', moneda: 'ARS', cobrado: '70000.00', pagos: 1, cobrado_antes: '35000.00', gastado: '60000.00', gastado_antes: '1.00',
  rubros: [{ rubro: 'mantenimiento', importe: '50000.00' }], a_cobrar: '50000.00', unidades_con_deuda: 2, reclamos: 3, reclamos_sin_resolver: 1, fondo: '18000.00', con_datos: true };
const cierre = (extra: Partial<Cierre> = {}): { cierre: Cierre } => ({ cierre: { mes: '2025-11', anterior: '2025-10', cerrado: true, comunidades: [fila], reclamos: 3, sin_emitir: 0,
  totales: [{ moneda: 'ARS', cobrado: '70000.00', cobrado_antes: '35000.00', gastado: '60000.00', a_cobrar: '50000.00' }], ...extra } });

describe('CierreDelMes', () => {
  beforeEach(() => { panel.mockReset().mockResolvedValue(cierre()); });

  it('shows how the month closed and moves to another one', async () => {
    const onAbrir = vi.fn();
    render(<CierreDelMes onAbrir={onAbrir} />);
    expect(await screen.findByRole('heading', { name: /Así cerró noviembre/ })).toBeInTheDocument();
    expect(screen.getByText(/100 % más que en octubre/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edificio Demo' }));
    expect(onAbrir).toHaveBeenCalledWith(7, 'resumen');
    panel.mockResolvedValue(cierre({ mes: '2025-10', comunidades: [{ ...fila, con_datos: false }] }));
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }));
    await waitFor(() => expect(panel).toHaveBeenLastCalledWith('/api/v1/comunidades/tablero/cierre?mes=2025-10'));
    expect(await screen.findByText('No hay movimientos cargados en octubre de 2025.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mes siguiente' })).toBeEnabled();
  });

  it('writes a message that says only what is loaded', () => {
    expect(textoCierre(fila, '2025-11')).toContain('Reclamos del mes: 3, 1 sigue abierto');
    const sinEmitir = textoCierre({ ...fila, gastado: null, fondo: null, reclamos: 0, unidades_con_deuda: 0, a_cobrar: '0.00' }, '2025-11');
    expect(sinEmitir).not.toMatch(/Gastos|Mantenimiento|Fondo/);
    expect(sinEmitir).toContain('Reclamos del mes: ninguno');
  });

  it('stays out of the way without data, for a foreign community or on an older server', async () => {
    panel.mockResolvedValue(cierre({ comunidades: [{ ...fila, con_datos: false }] }));
    const vista = render(<CierreDelMes />);
    await waitFor(() => expect(panel).toHaveBeenCalled());
    expect(vista.container).toBeEmptyDOMElement();
    panel.mockRejectedValue(new Error('404'));
    vista.rerender(<CierreDelMes comunidadId={99} />);
    expect(vista.container).toBeEmptyDOMElement();
  });
});
