import { describe, expect, it } from 'vitest';
import { notaDeEstado } from './notaDeEstado';
describe('notaDeEstado', () => {
  it('reads the state by the name people use and leaves everything else as it was', () => {
    expect(notaDeEstado("Estado actualizado a 'en_proceso'")).toBe('El caso pasó a «En proceso»');
    expect(notaDeEstado("Me dijeron: Estado actualizado a 'x' y nada más")).toBe("Me dijeron: Estado actualizado a 'x' y nada más");
  });
});
