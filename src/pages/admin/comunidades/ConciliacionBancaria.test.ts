import { describe, expect, it } from 'vitest';
import { pagosAConfirmar } from './ConciliacionBancaria';

const m = (huella: string, unidad: string | null, ya = false) => ({ huella, fecha: '2026-12-05', descripcion: huella, importe: '100.00', unidad, motivo: null, confianza: null, ya_registrado: ya });

describe('pagosAConfirmar', () => {
  it('takes recognised and manually assigned lines, never imported or unticked ones', () => {
    const pagos = pagosAConfirmar([m('a', '1A'), m('b', null), m('c', '2B', true), m('d', '3C'), m('e', null)], { b: '4D' }, new Set(['d']));
    expect(pagos.map((p) => [p.huella, p.unidad])).toEqual([['a', '1A'], ['b', '4D']]);
  });
});
