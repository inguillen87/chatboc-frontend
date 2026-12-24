import { describe, expect, it } from 'vitest';
import { atajosDeMomento, paraCampo } from './ComunidadOperacion';

describe('scheduling a notice', () => {
  it('offers tomorrow at nine and next Monday at nine, in the local clock of the field', () => {
    expect(atajosDeMomento(new Date(2026, 11, 24, 16, 30))).toEqual([['Mañana a las 9', '2026-12-25T09:00'], ['El lunes a las 9', '2026-12-28T09:00']]);
  });
  it('does not offer the same morning twice on a Sunday', () => {
    expect(atajosDeMomento(new Date(2026, 11, 27, 10, 0))).toEqual([['Mañana a las 9', '2026-12-28T09:00']]);
  });
  it('on a Monday, «el lunes» is the next one', () => {
    expect(atajosDeMomento(new Date(2026, 11, 28, 8, 0))[1]).toEqual(['El lunes a las 9', '2027-01-04T09:00']);
  });
  it('writes the wall clock a datetime-local field expects', () => {
    expect(paraCampo(new Date(2027, 0, 5, 7, 4))).toBe('2027-01-05T07:04');
  });
});
