import { describe, expect, it } from 'vitest';
import { cuandoVence } from './Vencimientos';

describe('vencimientos', () => {
  it('dice cuándo vence en palabras', () => {
    expect(cuandoVence(-5)).toBe('Venció hace 5 días');
    expect(cuandoVence(-1)).toBe('Venció hace 1 día');
    expect(cuandoVence(0)).toBe('Vence hoy');
    expect(cuandoVence(12)).toBe('Vence en 12 días');
  });
});
