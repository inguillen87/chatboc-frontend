import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DemoColegio from './DemoColegio';
import { armarColegio, avisar, confirmarReunion, cuentas, resolver } from './demoColegio';

describe('demo with the visitor’s own school', () => {
  beforeEach(() => { window.scrollTo = vi.fn(); window.history.replaceState(null, '', '/colegios/probar?nombre=Escuela+Prueba&nivel=primaria'); });

  it('counts each notice and each family once', () => {
    const base = armarColegio('Prueba', 'primaria'), uno = avisar(base, 'falta');
    expect([cuentas(uno).faltas, cuentas(uno).pendientes]).toEqual([cuentas(base).faltas + 1, cuentas(base).pendientes + 1]);
    expect(avisar(uno, 'falta')).toBe(uno); expect(cuentas(resolver(uno, 4)).pendientes).toBe(cuentas(base).pendientes);
    const va = confirmarReunion(base); expect(va.van).toBe(base.van + 1); expect(confirmarReunion(va)).toBe(va);
  });

  it('opens from a shared link and takes a request there and back', () => {
    render(<DemoColegio />);
    expect(screen.getByRole('heading', { level: 1, name: 'Escuela Prueba' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Pedir un certificado' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar certificado, 4º B, aviso 4' }));
    const log = within(screen.getByRole('log'));
    expect(log.getByText(/Acá está tu certificado/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Voy a la reunión' })); expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '132');
    fireEvent.click(screen.getByRole('button', { name: /Mandar un comunicado/ })); expect(log.getByText(/📣 Escuela Prueba/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Comunicado enviado' })).toBeDisabled();
  });

  it('lets a family book an invented interview that goes nowhere', async () => {
    const red = vi.spyOn(globalThis, 'fetch');
    render(<DemoColegio />);
    fireEvent.click(screen.getByRole('tab', { name: 'Entrevistas' }));
    expect(screen.getByRole('heading', { level: 2, name: 'La familia pide una entrevista sola' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('radio', { name: 'Entrevista con dirección' }));
    fireEvent.click(within(await screen.findByRole('group', { name: '2. Elegí el día' })).getAllByRole('radio')[0]);
    fireEvent.click(within(screen.getByRole('group', { name: '3. Elegí el horario' })).getAllByRole('radio')[0]);
    fireEvent.change(screen.getByLabelText('Nombre y apellido'), { target: { value: 'Ana Ejemplo' } });
    fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '30111222' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar turno' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Turno confirmado' })).toBeInTheDocument();
    expect(screen.getByText('EJEMPLO')).toBeInTheDocument();
    expect(screen.getByText(/En tu colegio el turno queda anotado/)).toBeInTheDocument();
    expect(red).not.toHaveBeenCalled();
    red.mockRestore();
  });
});
