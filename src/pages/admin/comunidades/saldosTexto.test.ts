import { describe, expect, it } from 'vitest';
import { claveUnidad, importeNormalizado, parseSaldos } from './saldosTexto';

describe('saldos de inicio', () => {
  it('reconoce la unidad aunque se escriba distinto', () => {
    expect(['3º B', '3B', 'piso 3 depto b', '3-b'].map(claveUnidad)).toEqual(['3b', '3b', '3b', '3b']);
  });
  it('entiende importes argentinos', () => {
    expect(importeNormalizado('150.000,50')).toBe('150000.50');
    expect(importeNormalizado('$ 150000.5')).toBe('150000.50');
    expect(importeNormalizado('-5.000')).toBe('-5000.00');
    expect(importeNormalizado('(1.200,00)')).toBe('-1200.00');
    expect(importeNormalizado('mucho')).toBeNull();
  });
  it('lee lo pegado desde una planilla y avisa lo que no reconoce', () => {
    const { saldos, errores } = parseSaldos('Unidad;Saldo\n3B;150.000,50\npiso 1 depto a\t-2.000\n1º A $ 10\nPH 9;100\n3º B;1', ['1º A', '3º B']);
    expect(saldos).toEqual([{ unidad: '3º B', saldo: '150000.50' }, { unidad: '1º A', saldo: '-2000.00' }]);
    expect(errores).toEqual(['Línea 4: la unidad 1º A está repetida.', 'Línea 5: la unidad «PH 9» no existe en esta comunidad.',
      'Línea 6: la unidad 3º B está repetida.']);
  });
});
