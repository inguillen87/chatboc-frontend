import { describe, expect, it } from 'vitest';
import { ventanas } from './ComunidadesLanding';

describe('edificio de la portada', () => {
  it('tiene una ventana por piso y columna, y se encienden de abajo hacia arriba', () => {
    const lista = ventanas(3, 2);
    expect(lista).toHaveLength(6);
    expect(lista.filter((v) => v.piso === 2).every((v) => v.demora < 1)).toBe(true);
    expect(ventanas(3, 2)).toEqual(lista);
  });
});
