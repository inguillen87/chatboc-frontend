import { describe, expect, it } from 'vitest';
import { estadoCuenta } from './VecinoPortalPage';

describe('portal del vecino', () => {
  it('dice si está al día, con saldo a favor o para pagar', () => {
    expect(estadoCuenta('0.00')).toEqual({ al_dia: true, titulo: 'Estás al día' });
    expect(estadoCuenta('-120.00')).toEqual({ al_dia: true, titulo: 'Tenés saldo a favor' });
    expect(estadoCuenta('305595.04')).toEqual({ al_dia: false, titulo: 'Para pagar' });
  });
});

describe('mis puntos', () => {
  it('dice cuánto falta para el próximo nivel', async () => {
    const { proximoPaso } = await import('./VecinoPortalPage');
    const base = { total: 43, medallas: [], movimientos: [], comparacion: null, reglas: [] };
    expect(proximoPaso({ ...base, nivel: { nombre: 'Vecino nuevo', emoji: '🌱', siguiente: 'Vecino presente', faltan: 7, avance_pct: 86 } }))
      .toBe('Te faltan 7 puntos para ser «Vecino presente».');
    expect(proximoPaso({ ...base, nivel: { nombre: 'Vecino ejemplar', emoji: '🏆', siguiente: null, faltan: 0, avance_pct: 100 } }))
      .toBe('¡Llegaste al nivel más alto!');
  });
});

describe('agenda en el calendario del teléfono', () => {
  it('arma un evento iCalendar en UTC y escapa comas', async () => {
    const { icsEvento } = await import('./VecinoPortalPage');
    const ics = icsEvento({ id: 7, titulo: 'Asamblea, ordinaria', inicio: '2026-12-16T19:00:00-03:00', fin: null, lugar: 'SUM' });
    expect(ics).toContain('DTSTART:20261216T220000Z');
    expect(ics).toContain('DTEND:20261216T230000Z');
    expect(ics).toContain('SUMMARY:Asamblea\\, ordinaria');
    expect(ics).toContain('LOCATION:SUM');
  });
});
