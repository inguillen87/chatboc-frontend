import { describe, expect, it } from 'vitest';
import { colorParticipacion } from './ParticipacionComunidades';

describe('comunidades vivas', () => {
  it('colorea según cuánto participa la comunidad', () => {
    expect(colorParticipacion(60)).toBe('bg-emerald-500');
    expect(colorParticipacion(25)).toBe('bg-amber-500');
    expect(colorParticipacion(5)).toBe('bg-rose-500');
  });
});
