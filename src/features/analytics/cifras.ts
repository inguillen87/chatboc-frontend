import type { BoardUnit } from '@/services/analyticsService';

const entero = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });

/** A number as people say it. Without data it is a dash, never a zero. */
export function cifra(valor: number | null | undefined, unidad: BoardUnit): string {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return '—';
  if (unidad === 'money') return `$\u00A0${entero.format(valor)}`;
  if (unidad === 'count') return entero.format(valor);
  if (valor < 1) return 'menos de 1 min';
  if (valor < 60) return `${entero.format(valor)} min`;
  if (valor < 1440) { const h = Math.floor(valor / 60), m = Math.round(valor % 60); return m ? `${h} h ${m} min` : `${h} h`; }
  return `${decimal.format(valor / 1440)} días`;
}

/** Short, for the axis of a chart. */
export function cifraCorta(valor: number, unidad: BoardUnit): string {
  const numero = unidad === 'minutes' ? (valor >= 1440 ? `${decimal.format(valor / 1440)} d` : valor >= 60 ? `${decimal.format(valor / 60)} h` : `${entero.format(valor)} min`)
    : valor >= 1_000_000 ? `${decimal.format(valor / 1_000_000)} M` : valor >= 10_000 ? `${decimal.format(valor / 1000)} mil` : decimal.format(valor);
  return (unidad === 'money' ? `$ ${numero}` : numero).replace(/ /g, '\u00A0'); // one line on the axis
}

/** «Viernes 1 de enero» or «14 a 15 h». The moment comes in local time: it is read as written. */
export function momento(iso: string, porHora: boolean, largo = false): string {
  if (porHora) { const h = Number(iso.slice(11, 13)); return largo ? `${h} a ${(h + 1) % 24} h` : `${h} h`; }
  const dia = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  const texto = dia.toLocaleDateString('es-AR', largo ? { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return texto.charAt(0).toUpperCase() + texto.slice(1).replace('.', '');
}
