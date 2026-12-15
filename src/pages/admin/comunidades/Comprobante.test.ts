import { describe, expect, it } from 'vitest';
import { tipoComprobante } from './Comprobante';
import { rastro } from '@/pages/CuentasPage';

describe('comprobantes', () => {
  it('distingue un enlace, un archivo guardado y nada', () => {
    expect(tipoComprobante('https://drive.example/f.pdf')).toBe('enlace');
    expect(tipoComprobante('r2-private://b/k.pdf')).toBe('archivo');
    expect(tipoComprobante('javascript:alert(1)')).toBe('ninguno');
    expect(tipoComprobante(null)).toBe('ninguno');
    expect(tipoComprobante(null, true)).toBe('archivo');
  });
  it('cuenta el recorrido de un gasto: factura y aprobación', () => {
    const base = { id: 1, concepto: 'Ascensor', rubro: 'ascensores', tipo: 'ordinario', proveedor: 'Sur', comprobante: null, con_comprobante: true, importe: '1' };
    expect(rastro({ ...base, factura: { numero: 'A-1', fecha: '2026-11-20', aprobada_en: '2026-11-22' } }))
      .toEqual(['Factura A-1 del 20 de noviembre', 'Aprobada el 22 de noviembre']);
    expect(rastro({ ...base, comprobante: 'Ticket 9', factura: null })).toEqual(['Ticket 9']);
  });
});
