import { describe, expect, it } from 'vitest';
import { resumenParaCopiar, tonoPct, type UsoPortalDatos } from './UsoPortal';

const base: UsoPortalDatos = {
  meses: ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'],
  comunidades: [{ id: 1, nombre: 'Edificio Mirador', tipo: 'edificio' }],
  comunidad_id: null,
  unidades: 40,
  activos: [], pago_a_termino: [], avisos: [], reclamos: [], vida: [],
  participacion: { pregunta: '¿Pintamos el hall?', comunidad: 'Edificio Mirador', estado: 'cerrada', fecha: '2026-12-01', votaron: 22, unidades: 40, pct: 55 },
  resumen: { activos: 26, activos_pct: 65, activos_delta: 8, pago_a_termino_pct: 82, pago_a_termino_delta: 3, participacion_pct: 55,
    avisos_pct: 71, reclamos_resueltos: 14, reclamos_abiertos: 2, dias_promedio: 2.5, vida: 37 },
};

describe('Uso del portal', () => {
  it('arma un resumen para pegar en el grupo, sin nombrar a nadie', () => {
    const texto = resumenParaCopiar(base, 'Edificio Mirador');
    expect(texto).toContain('26 de 40 unidades participaron este mes (65 %)');
    expect(texto).toContain('Pagaron a término: 82 %');
    expect(texto).toContain('«¿Pintamos el hall?»');
    expect(texto).toContain('2,5 días promedio');
    expect(texto.split('\n')).toHaveLength(7);
  });

  it('omite lo que todavía no se puede medir', () => {
    const texto = resumenParaCopiar({ ...base, participacion: null,
      resumen: { ...base.resumen, pago_a_termino_pct: null, reclamos_resueltos: 0, vida: 0 } }, 'Barrio Los Ceibos');
    expect(texto).not.toContain('término');
    expect(texto).not.toContain('Votó');
    expect(texto.split('\n')).toHaveLength(3);
  });

  it('usa el mismo semáforo en todos los gráficos', () => {
    expect(tonoPct(85)).toBe('#10b981');
    expect(tonoPct(50)).toBe('#f59e0b');
    expect(tonoPct(10)).toBe('#f43f5e');
    expect(tonoPct(null)).toBe('#94a3b8');
  });
});
