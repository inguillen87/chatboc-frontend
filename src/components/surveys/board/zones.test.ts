import { describe, expect, it } from 'vitest';
import { buildZones } from './zones';

const p = (lat: number, lng: number, categoria: string, barrio?: string) => ({ lat, lng, respuestas: 1, categoria, barrio });

describe('buildZones', () => {
  it('finds the winner of each neighbourhood and hides tiny ones', () => {
    const points = [
      ...Array.from({ length: 6 }, () => p(-33.1, -68.4, 'plaza nueva', 'Centro')),
      ...Array.from({ length: 2 }, () => p(-33.1, -68.4, 'Pavimentación', 'Centro')),
      ...Array.from({ length: 7 }, () => p(-33.2, -68.5, 'pavimentación', 'Belgrano')),
      ...Array.from({ length: 2 }, () => p(-33.3, -68.6, 'Ciclovía', 'Chico')),
    ];
    const zones = buildZones(points, ['Plaza nueva', 'Pavimentación', 'Ciclovía']);
    expect(zones.map((z) => [z.label, z.winner, z.total])).toEqual([
      ['Centro', 'Plaza nueva', 8], ['Belgrano', 'Pavimentación', 7]]);
    expect(zones[0].winnerShare).toBe(0.75);
  });

  it('groups by about 1 km when answers have no neighbourhood', () => {
    const points = Array.from({ length: 5 }, (_, i) => p(-32.891 + i * 0.0005, -68.845, 'Sí'));
    expect(buildZones(points, ['Sí', 'No'])[0].label).toBe('Zona sin barrio');
  });
});
