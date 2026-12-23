import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import FondoReserva, { type FondoVista } from './FondoReserva';

const panel = vi.hoisted(() => vi.fn());
vi.mock('./comunidadesApi', () => ({ panel, mensaje: () => 'El fondo no tiene ese dinero.' }));
vi.mock('./ComunidadExpensas', () => ({ dinero: (v: string) => `$ ${v}` }));

const fondo: FondoVista = { saldo: '70000.00', inicial: '50000.00', aportes: '20000.00', usos: '0.00', tiene_inicial: true,
  movimientos: [{ id: 3, tipo: 'saldo_inicial', fecha: '2026-09-30', concepto: 'Saldo al empezar', comprobante: null, importe: '50000.00', estado: 'registrado' }] };

beforeEach(() => { panel.mockReset(); });

it('says what is left, that it is not the bank balance, and records a use', async () => {
  const onCambio = vi.fn();
  panel.mockResolvedValue({ fondo: { ...fondo, saldo: '10000.00' } });
  render(<FondoReserva comunidadId={7} fondo={fondo} moneda="ARS" onCambio={onCambio} />);
  expect(screen.getByText('$ 70000.00')).toBeInTheDocument();
  expect(screen.getByText(/No es el saldo del banco/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /había al empezar/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cargar un uso del fondo' }));
  fireEvent.change(screen.getByLabelText('¿En qué se usó?'), { target: { value: 'Bomba de agua' } });
  fireEvent.change(screen.getByLabelText('Importe'), { target: { value: '60000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
  await waitFor(() => expect(onCambio).toHaveBeenCalledWith(expect.objectContaining({ saldo: '10000.00' })));
  expect(panel).toHaveBeenCalledWith('/api/v1/comunidades/7/fondo', { method: 'POST', body: { tipo: 'uso', fecha: null, importe: '60000', concepto: 'Bomba de agua' } });
});

it('keeps the form and explains when the fund does not hold that much', async () => {
  panel.mockRejectedValue(new Error('x'));
  render(<FondoReserva comunidadId={7} fondo={{ ...fondo, tiene_inicial: false, movimientos: [] }} moneda="ARS" onCambio={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Cargar lo que había al empezar' }));
  fireEvent.change(screen.getByLabelText('Importe'), { target: { value: '5' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
  expect(await screen.findByRole('status')).toHaveTextContent('El fondo no tiene ese dinero.');
  expect(screen.getByLabelText('Importe')).toHaveValue('5');
});
