import { describe, expect, it } from 'vitest';

import { fechaCorta, hace, instante } from './tiempoRelativo';

const ahora = Date.parse('2027-01-10T12:00:00Z');

describe('how long ago', () => {
  it('reads a date without a zone as UTC, the way the services save it, so nothing is «in the future»', () => {
    expect(instante('2027-01-10T11:30:00')).toBe(instante('2027-01-10T11:30:00Z'));
    expect(instante('2027-01-10 11:30:00.123456')).toBe(Date.parse('2027-01-10T11:30:00.123Z'));
    expect(instante('2027-01-10T08:30:00-03:00')).toBe(instante('2027-01-10T11:30:00Z'));
    expect(hace('2027-01-10T11:30:00', ahora)).toBe('hace 30 min');
  });

  it('tells it the way people do', () => {
    const a = (min: number) => hace(new Date(ahora - min * 60000).toISOString(), ahora);
    expect([a(0), a(-20), a(5), a(120), a(60 * 26), a(60 * 72)]).toEqual(['recién', 'recién', 'hace 5 min', 'hace 2 h', 'ayer', 'hace 3 días']);
  });

  it('says nothing when there is no date to read', () => {
    expect([hace(null), hace('no es fecha'), fechaCorta(undefined), fechaCorta('')]).toEqual(['', '', '', '']);
  });
});
