import { describe, expect, it } from 'vitest';
import { csv, nombreArchivo, numeroPlanilla } from './planilla';

describe('planillas para Excel', () => {
  it('usa punto y coma, coma decimal y BOM', () => {
    const salida = csv(['Unidad', 'Saldo'], [['3º B', numeroPlanilla('305595.04')], ['Local; PB', numeroPlanilla('-10')]]);
    expect(salida.startsWith('﻿Unidad;Saldo\r\n3º B;305595,04\r\n"Local; PB";-10,00')).toBe(true);
  });
  it('no deja pasar fórmulas', () => {
    expect(csv(['x'], [['=HYPERLINK("a")'], ['-12,5'], ['@algo']])).toBe('﻿x\r\n"\'=HYPERLINK(""a"")"\r\n-12,5\r\n\'@algo\r\n');
  });
  it('arma nombres de archivo prolijos', () => {
    expect(nombreArchivo('Cuenta corriente', 'Edificio Mirador (demo)', '2026-12-15')).toBe('Cuenta corriente Edificio Mirador demo 2026-12-15.csv');
  });
});
