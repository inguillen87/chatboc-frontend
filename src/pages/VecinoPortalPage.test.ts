import { describe, expect, it } from 'vitest';
import { estadoCuenta } from './VecinoPortalPage';

describe('portal del vecino', () => {
  it('dice si está al día, con saldo a favor o para pagar', () => {
    expect(estadoCuenta('0.00')).toEqual({ al_dia: true, titulo: 'Estás al día' });
    expect(estadoCuenta('-120.00')).toEqual({ al_dia: true, titulo: 'Tenés saldo a favor' });
    expect(estadoCuenta('305595.04')).toEqual({ al_dia: false, titulo: 'Para pagar' });
  });
});
