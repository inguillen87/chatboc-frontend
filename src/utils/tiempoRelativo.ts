/**
 * When something happened, in milliseconds. The services save in UTC and some send the date without saying so;
 * read as local time, a case from this morning showed up «-177 minutes ago».
 */
export function instante(fecha: string | null | undefined): number {
  if (!fecha) return NaN;
  const limpia = fecha.trim(), conHora = /\d{2}:\d{2}/.test(limpia), conZona = /(?:z|[+-]\d{2}:?\d{2})$/i.test(limpia);
  return Date.parse(conHora && !conZona ? `${limpia.replace(' ', 'T')}Z` : limpia);
}

/** «hace 2 h», short enough for a list. Empty when the date cannot be read. */
export function hace(fecha: string | null | undefined, ahora = Date.now()): string {
  const t = instante(fecha);
  if (!Number.isFinite(t)) return '';
  const min = Math.max(0, Math.round((ahora - t) / 60000));
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : d < 31 ? `hace ${d} días` : new Date(t).toLocaleDateString('es-AR');
}

/** «4 ene, 10:30», in the reader's own time. */
export function fechaCorta(fecha: string | null | undefined): string {
  const t = instante(fecha);
  return Number.isFinite(t) ? new Date(t).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
}
