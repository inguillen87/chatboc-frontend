import { describe, expect, it } from 'vitest';
import { saldoTexto } from './ReciboPago';

describe('recibo de pago', () => {
  it('explica el saldo después del pago', () => {
    expect(saldoTexto('0.00', 'ARS')).toBe('La unidad queda al día.');
    expect(saldoTexto('1500.00', 'ARS')).toMatch(/^Saldo pendiente de la unidad: \$\s?1\.500,00\.$/);
    expect(saldoTexto('-250.50', 'ARS')).toMatch(/^Saldo a favor de la unidad: \$\s?250,50\.$/);
  });
});
