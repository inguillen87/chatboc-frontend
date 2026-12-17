import { describe, expect, it } from 'vitest';
import { EJEMPLOS, trazo } from './TableroEjemplo';

describe('tablero de ejemplo de /comunidades', () => {
  it('traza la línea dentro del cuadro, de izquierda a derecha', () => {
    const d = trazo([10, 20, 15], 300, 90, 8);
    expect(d.startsWith('M8.0 82.0')).toBe(true);
    expect(d).toContain('L150.0 8.0');
    expect(d.endsWith('L292.0 45.0')).toBe(true);
  });

  it('no divide por cero con valores iguales', () => {
    expect(trazo([5, 5, 5])).not.toContain('NaN');
  });

  it('usa solo las comunidades de demostración con porcentajes válidos', () => {
    expect(EJEMPLOS.map((e) => e.nombre)).toEqual(['Edificio Mirador', 'Barrio Los Ceibos', 'Club Atlético Ribera']);
    for (const e of EJEMPLOS) {
      expect(e.activos.every((v) => v <= e.unidades)).toBe(true);
      expect([...e.termino, e.voto, ...e.avisos.map((a) => a[1])].every((v) => v >= 0 && v <= 100)).toBe(true);
    }
  });
});
