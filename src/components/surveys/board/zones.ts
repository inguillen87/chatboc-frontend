import type { SurveyHeatmapPoint } from '@/types/encuestas';

export interface Zone {
  key: string;
  label: string;
  lat: number;
  lng: number;
  total: number;
  winner: string | null;
  winnerShare: number;
  counts: Record<string, number>;
}

const norm = (value: unknown) => String(value ?? '').trim().toLowerCase();

/**
 * Areas of the city with who wins in each: by neighbourhood when answers carry one,
 * otherwise by ~1 km cells. Areas with fewer than `minimum` answers are left out (too few to read).
 */
export function buildZones(points: SurveyHeatmapPoint[], options: string[], minimum = 5): Zone[] {
  const known = new Map(options.map((label) => [norm(label), label]));
  const groups = new Map<string, { label: string; lat: number; lng: number; n: number; counts: Record<string, number> }>();
  for (const point of points) {
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) continue;
    const barrio = String((point as { barrio?: unknown }).barrio ?? '').trim();
    const key = barrio ? `b:${norm(barrio)}` : `c:${point.lat.toFixed(2)}:${point.lng.toFixed(2)}`;
    const group = groups.get(key) ?? { label: barrio || 'Zona sin barrio', lat: 0, lng: 0, n: 0, counts: {} };
    const weight = Number(point.respuestas ?? 1) || 1;
    group.lat += point.lat * weight;
    group.lng += point.lng * weight;
    group.n += weight;
    const option = known.get(norm(point.categoria));
    if (option) group.counts[option] = (group.counts[option] ?? 0) + weight;
    groups.set(key, group);
  }
  return [...groups.entries()]
    .filter(([, group]) => group.n >= minimum)
    .map(([key, group]) => {
      const ranked = Object.entries(group.counts).sort((a, b) => b[1] - a[1]);
      const counted = ranked.reduce((sum, [, n]) => sum + n, 0);
      return {
        key,
        label: group.label,
        lat: group.lat / group.n,
        lng: group.lng / group.n,
        total: group.n,
        winner: ranked[0]?.[0] ?? null,
        winnerShare: counted ? (ranked[0]?.[1] ?? 0) / counted : 0,
        counts: group.counts,
      };
    })
    .sort((a, b) => b.total - a.total);
}
