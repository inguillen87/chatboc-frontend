/** Spreadsheets the administration downloads: CSV that Excel in Spanish opens as-is (semicolons, decimal comma, UTF-8 BOM). */
export type Celda = string | number | null | undefined;

const celda = (valor: Celda): string => {
  if (valor === null || valor === undefined) return '';
  const texto = String(valor);
  // Formula injection: a cell starting with = + - @ is shown as text.
  const seguro = /^[=+\-@\t\r]/.test(texto) && !/^-?\d+(,\d+)?$/.test(texto) ? `'${texto}` : texto;
  return /[;"\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
};

/** «305595.04» → «305595,04»: the amount as a number Excel (es-AR) adds up. */
export const numeroPlanilla = (importe: string | number | null | undefined): string =>
  importe === null || importe === undefined || importe === '' ? '' : Number(importe).toFixed(2).replace('.', ',');

export function csv(encabezados: string[], filas: Celda[][]): string {
  return '﻿' + [encabezados, ...filas].map((fila) => fila.map(celda).join(';')).join('\r\n') + '\r\n';
}

/** File names with letters, digits, spaces, dots, dashes and underscores only. */
export const nombreArchivo = (...partes: string[]) =>
  partes.join(' ').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ._-]/g, '').replace(/\s+/g, ' ').trim() + '.csv';

export function descargar(nombre: string, contenido: string) {
  const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = url; enlace.download = nombre;
  document.body.appendChild(enlace); enlace.click(); enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Today in the person's own time zone, as YYYY-MM-DD (toISOString gives tomorrow after 21 h in Argentina). */
export const hoyLocal = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
