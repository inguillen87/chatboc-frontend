/**
 * White or near-black ink over the administration's colour: whichever reads better.
 *
 * The neighbour's portal is painted with the colour each administration chose. White letters on a
 * navy are fine; on a yellow, a light green or an orange they cannot be read. Taking the ink with
 * the higher contrast keeps every colour above 4.5:1 (WCAG 1.4.3), so no administration has to
 * know which of its colours "works".
 */
const canal = (value: number) => { const v = value / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const OSCURA = 0.0015; // relative luminance of the dark ink (#020617)

export function luminancia(hex: string): number | null {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const n = parseInt(match[1], 16);
  return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
}

export function tintaSobre(color: string | null | undefined): 'blanca' | 'oscura' {
  const fondo = typeof color === 'string' ? luminancia(color) : null;
  if (fondo === null) return 'blanca';
  return 1.05 / (fondo + 0.05) >= (fondo + 0.05) / (OSCURA + 0.05) ? 'blanca' : 'oscura';
}

/** The header's background: the colour, deepening towards the side that gives the ink more contrast. */
export function fondoDeMarca(color: string): string {
  return `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 84%, ${tintaSobre(color) === 'blanca' ? '#000' : '#fff'}))`;
}
