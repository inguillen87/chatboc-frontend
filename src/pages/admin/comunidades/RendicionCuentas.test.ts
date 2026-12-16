import { describe, expect, it } from 'vitest';
import { hoyLocal, htmlParaImprimir, type Rendicion } from './RendicionCuentas';

const base: Rendicion = {
  comunidad: 'Torre <Clara>', moneda: 'ARS', desde: '2026-01-01', hasta: '2026-12-01',
  resumen: { ingresos: '1400.00', egresos: '2000.00', resultado: '-600.00', a_cobrar_al_cierre: '600.00' },
  ingresos: [{ medio: 'efectivo', pagos: 1, importe: '400.00' }], egresos_por_rubro: [{ rubro: 'ascensores', importe: '1500.00' }],
  proveedores: [], liquidaciones: [{ periodo: '2026-10', total: '2000.00', vencimiento: null }],
  saldos: [{ unidad: 'U2', titular: null, saldo: '600.00' }, { unidad: 'U1', titular: 'Ana', saldo: '0.00' }],
  pendientes: { reclamos_abiertos: 1, reclamos_resueltos: 2, gastos_sin_comprobante: 0, planes_vigentes: 0 }, votaciones: [],
};

describe('rendición para imprimir', () => {
  it('escapa los nombres y muestra solo las unidades con deuda', () => {
    const html = htmlParaImprimir(base, 'GESINT');
    expect(html).toContain('Torre &lt;Clara&gt;');
    expect(html).not.toContain('<Clara>');
    expect(html).toContain('U2');
    expect(html).not.toContain('U1 · Ana');
    expect(html).toContain('Efectivo (1)');
  });
});

describe('fecha local', () => {
  it('usa el día del reloj de la persona, no el de UTC', () => {
    expect(hoyLocal(new Date(2026, 11, 15, 23, 30))).toBe('2026-12-15');
  });
});
