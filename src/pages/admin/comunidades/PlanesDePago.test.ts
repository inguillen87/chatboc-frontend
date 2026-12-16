import { describe, expect, it } from 'vitest';
import { cuotaEstimada } from './PlanesDePago';

describe('planes de pago', () => {
  it('estima la cuota al centavo, hacia abajo', () => {
    expect(cuotaEstimada(1000.01, 3)).toBe(333.33);
    expect(cuotaEstimada(305595.04, 6)).toBe(50932.5);
  });
});
