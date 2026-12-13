export interface UnidadEntrada { codigo: string; piso?: string; coeficiente?: string }

/**
 * Rows pasted from a spreadsheet or typed by hand: one unit per line, as
 * «código; piso; coeficiente» with tab, semicolon or pipe between columns.
 * A comma is kept for decimals («12,5»), so it never separates columns.
 */
export function parseUnidades(text: string): { unidades: UnidadEntrada[]; errores: string[] } {
  const unidades: UnidadEntrada[] = [];
  const errores: string[] = [];
  const vistos = new Set<string>();
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    const cells = line.split(/\t|;|\|/).map((cell) => cell.trim());
    const codigo = cells[0];
    if (!codigo) { errores.push(`Línea ${index + 1}: falta el código de la unidad.`); return; }
    if (/^(c[oó]digo|unidad|uf)$/i.test(codigo) && unidades.length === 0) return; // header row
    const key = codigo.toLocaleLowerCase('es');
    if (vistos.has(key)) { errores.push(`Línea ${index + 1}: la unidad «${codigo}» está repetida.`); return; }
    vistos.add(key);
    const coeficiente = (cells[2] ?? '').replace('%', '').trim();
    if (coeficiente && !/^\d{1,3}([.,]\d{1,6})?$/.test(coeficiente)) {
      errores.push(`Línea ${index + 1}: el coeficiente «${cells[2]}» no es un porcentaje válido.`); return;
    }
    unidades.push({ codigo, ...(cells[1] ? { piso: cells[1] } : {}), ...(coeficiente ? { coeficiente } : {}) });
  });
  return { unidades, errores };
}
