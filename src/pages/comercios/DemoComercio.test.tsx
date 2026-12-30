import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DemoComercio from './DemoComercio';
import { armarComercio, confirmar, quedan, sumar, totalCarrito } from './demoComercio';

describe('demo with the visitor’s own shop', () => {
  beforeEach(() => { window.scrollTo = vi.fn(); window.history.replaceState(null, '', '/comercios/probar'); });

  it('moves stock and sales only when the order is confirmed', () => {
    const base = armarComercio('Prueba', 'comida'), lleno = sumar(sumar(base, 'a'), 'a');
    expect([totalCarrito(lleno), quedan(lleno, 'a'), lleno.productos[0].stock, lleno.vendido]).toEqual([24000, 7, 9, base.vendido]);
    const listo = confirmar(lleno);
    expect([listo.productos[0].stock, listo.vendido - base.vendido, listo.pedidos.at(-1)!.detalle, totalCarrito(listo)]).toEqual([7, 24000, 'Muzzarella x 2', 0]);
    expect(confirmar(base)).toBe(base);
    let agotado = base; for (let i = 0; i < 50; i += 1) agotado = sumar(agotado, 'c');
    expect(agotado.carrito.c).toBe(4);
  });

  it('takes an order from the phone to the counter and back', () => {
    render(<DemoComercio />);
    fireEvent.change(screen.getByLabelText('¿Cómo se llama?'), { target: { value: 'Pizzería Prueba' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verlo funcionando' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Pizzería Prueba' })).toHaveFocus();
    expect(new URLSearchParams(window.location.search).get('nombre')).toBe('Pizzería Prueba');
    // Turned off for assistive technology, still reachable with the keyboard, and a press does nothing.
    const vacio = screen.getByRole('button', { name: 'Confirmar pedido' });
    expect(vacio).toHaveAttribute('aria-disabled', 'true'); expect(vacio).not.toBeDisabled();
    fireEvent.click(vacio); expect(within(screen.getByRole('log')).queryByText(/Eso es todo/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Hamburguesa/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Confirmar pedido,/ }));
    expect(screen.getByText('Queda poco: reponé')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Preparar, pedido 3' })); fireEvent.click(screen.getByRole('button', { name: 'Entregar, pedido 3' }));
    expect(within(screen.getByRole('log')).getByText(/Pedido 3 entregado/)).toBeInTheDocument();
  });

  it('opens already set up from a shared link', () => {
    window.history.replaceState(null, '', '/comercios/probar?nombre=Tienda+Demo&rubro=ropa');
    render(<DemoComercio />);
    expect(screen.getByRole('heading', { level: 1, name: 'Tienda Demo' })).toBeInTheDocument(); expect(screen.getByRole('button', { name: /Campera/ })).toBeInTheDocument();
  });
});
