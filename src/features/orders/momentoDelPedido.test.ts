import { describe, expect, it } from 'vitest';
import { colorDelEstado, momentoDe, nombreDelEstado } from './momentoDelPedido';

describe('the moment of an order', () => {
  it.each([
    ['pending', 'nuevos', 'Por confirmar'], ['pendiente', 'nuevos', 'Por confirmar'], ['created', 'nuevos', 'Nuevo'], ['pending_payment', 'nuevos', 'Espera el pago'], ['pendiente_pago', 'nuevos', 'Espera el pago'],
    ['confirmado', 'despachar', 'Confirmado'], ['paid', 'despachar', 'Pagado'], ['En preparacion', 'despachar', 'En preparación'], ['enviado', 'camino', 'Enviado'], ['completado', 'entregados', 'Entregado'], ['canceled', 'cancelados', 'Cancelado'], ['draft', 'armando', 'Armándose'],
  ])('%s is understood wherever it came from', (estado, momento, nombre) => {
    expect(momentoDe(estado)).toBe(momento);
    expect(nombreDelEstado(estado)).toBe(nombre);
    expect(colorDelEstado(estado)).toMatch(/bg-/);
  });
  it('says what it does not know instead of guessing', () => {
    expect([momentoDe('algo_raro'), nombreDelEstado('algo_raro'), nombreDelEstado(''), momentoDe('constructor')]).toEqual(['otro', 'Algo raro', 'Sin estado', 'otro']);
  });
});
