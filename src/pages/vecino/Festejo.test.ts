import { describe, expect, it } from 'vitest';
import { piezas } from './Festejo';

describe('festejo', () => {
  it('es igual para la misma semilla y sale hacia arriba', () => {
    expect(piezas(3)).toEqual(piezas(3));
    expect(piezas(3).every((p) => p.y < 0)).toBe(true);
    expect(piezas(3, 10)).toHaveLength(10);
  });
});
