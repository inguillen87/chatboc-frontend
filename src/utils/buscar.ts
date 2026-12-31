/**
 * Searching the way people type. Someone looking for «Pérez» writes «perez», and «cafe» should find «Café»:
 * for a search, upper case and accents do not tell two words apart.
 */

/** The text in lower case and without accents, to compare what was typed with what is stored. */
export const plano = (texto: unknown): string =>
  String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Whether `texto` holds what the person typed, whatever the case and the accents. An empty search finds everything. */
export const contiene = (texto: unknown, buscado: unknown): boolean => plano(texto).includes(plano(buscado).trim());
