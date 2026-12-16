import { describe, expect, it } from 'vitest';
import { mensajePase } from './MisVisitas';

describe('mensajePase', () => {
  const hoy = new Date(2026, 11, 16, 10);
  it('arma el mensaje con nombre, día y el código separado', () => {
    expect(mensajePase('es', { nombre: 'Carla Pérez', fecha: '2026-12-16', codigo: '123456' }, 'Barrio Los Álamos', hoy))
      .toBe('Hola Carla, ya te autoricé para entrar hoy a Barrio Los Álamos. En la entrada decí el código 123 456.');
    expect(mensajePase('en', { nombre: 'Ann', fecha: '2026-12-17', codigo: '000999' }, 'Tower', hoy)).toContain('tomorrow');
  });
});
