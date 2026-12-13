import { describe, expect, it } from 'vitest';
import { parsePersonas } from './personasTexto';

describe('people pasted for a community', () => {
  it('reads unit, name, role, phone and email, with propietario as the default role', () => {
    const { personas, errores } = parsePersonas('Unidad;Nombre;Rol\n1A; Ana Demo;; +54 9 11 5555-0101; ana@example.test\n1A\tLuis Demo\tInquilina\n;Raúl Demo;Portero');
    expect(errores).toEqual([]);
    expect(personas).toEqual([
      { nombre: 'Ana Demo', rol: 'propietario', unidad: '1A', telefono: '5491155550101', email: 'ana@example.test' },
      { nombre: 'Luis Demo', rol: 'inquilino', unidad: '1A' },
      { nombre: 'Raúl Demo', rol: 'encargado' },
    ]);
  });
  it('explains each line it cannot use and keeps the rest', () => {
    const { personas, errores } = parsePersonas('1A;;propietario\n;Ana;propietario\n1A;Ana;jefa\n1A;Ana;;011-4444\n1A;Ana;;;ana@\n1B;Eva');
    expect(personas).toEqual([{ nombre: 'Eva', rol: 'propietario', unidad: '1B' }]);
    expect(errores).toHaveLength(5);
    expect(errores[1]).toBe('Línea 2: propietario necesita una unidad.');
  });
});
