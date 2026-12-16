import { describe, expect, it } from 'vitest';
import { traducir } from './idioma';
import { estadoCuenta, comparacionTexto } from '../VecinoPortalPage';

describe('portal en tres idiomas', () => {
  it('completa las variables en cada idioma', () => {
    expect(traducir('es', 'hola', { n: 'Lucía' })).toBe('Hola, Lucía 👋');
    expect(traducir('pt', 'hola', { n: 'Joana' })).toBe('Olá, Joana 👋');
    expect(traducir('en', 'faltan', { n: 7, s: 'Active neighbour' })).toBe('7 points to become «Active neighbour».');
  });
  it('dice el estado de la cuenta y la comparación en el idioma elegido', () => {
    expect(estadoCuenta('100', 'pt').titulo).toBe('A pagar');
    expect(estadoCuenta('0', 'en').titulo).toBe("You're up to date");
    expect(comparacionTexto({ texto: '', caso: 'arriba', pct_arriba: 25, promedio: 0, unidades: 9 }, 'en'))
      .toBe("You're in the top 25 % most active in your community.");
  });
});
