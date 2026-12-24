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
});
