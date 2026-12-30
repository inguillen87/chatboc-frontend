import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DemoPropia from './DemoPropia';
import { CUOTA, aplicar, armarDemo, cuentas, mensajeInteres } from './demoPropia';

const pedido = { tipo: 'consorcio' as const, nombre: 'Edificio Prueba', pisos: 3, porPiso: 2, total: 0 };

describe('demo with the visitor’s own building', () => {
  beforeEach(() => { window.scrollTo = vi.fn(); window.history.replaceState(null, '', '/'); Element.prototype.scrollIntoView = vi.fn(); });

  it('opens already set up from a shared link', () => {
    window.history.replaceState(null, '', '/comunidades/probar?nombre=Barrio+Prueba&tipo=barrio_cerrado&total=5');
    render(<DemoPropia />);
    expect(screen.getByRole('heading', { level: 1, name: 'Barrio Prueba' })).toBeInTheDocument(); expect(screen.getAllByRole('button', { name: /^Lote \d+:/ })).toHaveLength(5);
  });

  it('draws the building they described, always the same and within limits', () => {
    expect(armarDemo(pedido).unidades.map((u) => u.codigo)).toEqual(['1º A', '1º B', '2º A', '2º B', '3º A', '3º B']);
    expect(armarDemo(pedido)).toEqual(armarDemo(pedido));
    expect(armarDemo({ ...pedido, pisos: 900, porPiso: 900 }).unidades).toHaveLength(120);
    expect(armarDemo({ ...pedido, tipo: 'barrio_cerrado', nombre: ' ', total: Number.NaN })).toMatchObject({ nombre: 'Tu barrio', unidades: [{ codigo: 'Lote 1' }] });
  });

  it('counts a payment once', () => {
    const antes = armarDemo(pedido), deudora = antes.unidades.find((u) => u.debe)!.codigo;
    const despues = aplicar(antes, { hace: 'pagar', unidad: deudora });
    expect(cuentas(antes).falta - cuentas(despues).falta).toBe(CUOTA);
    expect(aplicar(despues, { hace: 'pagar', unidad: deudora })).toBe(despues);
    expect(mensajeInteres(antes)).toContain('Edificio Prueba (6 unidades)');
  });

  it('shows in the panel what the neighbour does on the phone, without calling any server', () => {
    const red = vi.spyOn(globalThis, 'fetch');
    render(<DemoPropia />);
    fireEvent.change(screen.getByLabelText('¿Cómo se llama?'), { target: { value: 'Edificio Prueba' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verlo funcionando' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Edificio Prueba' })).toHaveFocus();
    fireEvent.click(screen.getAllByRole('button', { name: /: debe el mes$/ })[0]);
    const codigo = screen.getByRole('button', { pressed: true }).getAttribute('aria-label')!.split(':')[0];
    screen.getByRole('button', { name: 'Ya pagué' }).focus();
    fireEvent.click(screen.getByRole('button', { name: 'Ya pagué' }));
    expect(screen.getByRole('button', { name: `${codigo}: al día` })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`^${codigo} avisó un pago`))).toBeInTheDocument();
    // Used once: it stays where the keyboard is instead of dropping the focus to the top of the page.
    expect(screen.getByRole('button', { name: 'Ya pagué' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Ya pagué' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: '¿Cuánto debo?' }));
    expect(within(screen.getByRole('log')).getByText(`${codigo} está al día. ¡Gracias!`)).toBeInTheDocument();
    expect(red).not.toHaveBeenCalled();
  });
});
