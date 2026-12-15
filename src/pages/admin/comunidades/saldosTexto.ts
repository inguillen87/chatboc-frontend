export interface SaldoEntrada { unidad: string; saldo: string }

/** «3º B», «3B» and «piso 3 depto b» are the same unit (same rule as the server). */
export const claveUnidad = (texto: string) => texto.replace(/[º°ª]/g, ' ').normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/\b(piso|depto|dpto|departamento|unidad|uf|lote|casa|nro|numero|n)\b/g, ' ').replace(/[^a-z0-9]/g, '');

/** «150.000,50», «$ 150000.5», «-5.000» → «150000.50», «150000.50», «-5000.00». */
export function importeNormalizado(raw: string): string | null {
  let texto = raw.replace(/\$|\s/g, '');
  const negativo = /^-|\(.*\)$/.test(texto);
  texto = texto.replace(/^-|[()]/g, '');
  if (texto.includes(',')) texto = texto.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(texto)) texto = texto.replace(/\./g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(texto)) return null;
  return `${negativo ? '-' : ''}${Number(texto).toFixed(2)}`;
}

/**
 * One unit per line, pasted from the previous system or a spreadsheet: «unidad; saldo»
 * (tab, semicolon or pipe), or the amount at the end of the line. Negative = in favour.
 */
export function parseSaldos(text: string, unidades: string[]): { saldos: SaldoEntrada[]; errores: string[] } {
  const conocidas = new Map(unidades.map((u) => [claveUnidad(u), u]));
  const saldos: SaldoEntrada[] = [];
  const errores: string[] = [];
  const vistas = new Set<string>();
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    const celdas = line.split(/\t|;|\|/).map((c) => c.trim()).filter(Boolean);
    let unidad: string, monto: string;
    if (celdas.length >= 2) { unidad = celdas[0]; monto = celdas[celdas.length - 1]; }
    else {
      const m = line.match(/^(.*\S)\s+(-?\(?\$?\s?[\d.,]+\)?)$/);
      if (!m) { errores.push(`Línea ${index + 1}: no encuentro el saldo.`); return; }
      [, unidad, monto] = m;
    }
    if (/^(unidad|uf|c[oó]digo)$/i.test(unidad) && saldos.length === 0) return; // header row
    const canonica = conocidas.get(claveUnidad(unidad));
    if (!canonica) { errores.push(`Línea ${index + 1}: la unidad «${unidad}» no existe en esta comunidad.`); return; }
    if (vistas.has(canonica)) { errores.push(`Línea ${index + 1}: la unidad ${canonica} está repetida.`); return; }
    const saldo = importeNormalizado(monto);
    if (saldo === null) { errores.push(`Línea ${index + 1}: «${monto}» no es un importe.`); return; }
    vistas.add(canonica);
    saldos.push({ unidad: canonica, saldo });
  });
  return { saldos, errores };
}
