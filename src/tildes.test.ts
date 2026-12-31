import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Spanish without its accents reads as careless and a screen reader mispronounces it («codigo», «telefono»,
 * «configuracion»). This looks at the words written between tags, which are always words a person reads, and
 * fails when one of the words that always carry an accent shows up without it.
 */
const SIEMPRE_CON_TILDE = /(?<!\p{L})(?:configuraci[o]n|informaci[o]n|publicaci[o]n|verificaci[o]n|confirmaci[o]n|validaci[o]n|operaci[o]n|categor[i]a|tel[e]fono|c[o]digo|n[u]mero|todav[i]a|tambi[e]n|pr[o]ximo|[u]ltimo|[u]ltima|sesi[o]n|conexi[o]n|p[a]gina|cat[a]logo|tr[a]mite|l[i]nea|l[i]neas|direcci[o]n|descripci[o]n|ubicaci[o]n|atenci[o]n|revisi[o]n|activaci[o]n|integraci[o]n|autorizaci[o]n|actualizaci[o]n|organizaci[o]n|conversaci[o]n|notificaci[o]n|selecci[o]n|soluci[o]n|gesti[o]n|acci[o]n|opci[o]n|despu[e]s|adem[a]s|seg[u]n|m[e]todo|t[i]tulo|autom[a]tico|b[a]sico|t[e]cnico)(?!\p{L})/iu;

const archivos = (carpeta: string): string[] => fs.readdirSync(carpeta, { withFileTypes: true }).flatMap((entrada) => {
  const ruta = path.join(carpeta, entrada.name);
  if (entrada.isDirectory()) return archivos(ruta);
  return entrada.name.endsWith('.tsx') && !entrada.name.includes('.test.') ? [ruta] : [];
});

describe('the words on screen keep their accents', () => {
  it('finds no always-accented word written without its accent between tags', () => {
    const vistos: string[] = [];
    for (const archivo of archivos(__dirname)) {
      const texto = fs.readFileSync(archivo, 'utf8');
      for (const hallado of texto.matchAll(/>([^<>{}=\n]*[A-Za-z][^<>{}=\n]*)</g)) {
        const frase = hallado[1].trim();
        // An address of the API shown in the developer guide is not prose, and neither is a piece of code that
        // happens to sit between a «>» and a «<».
        if (frase.includes('/') || frase.split(/\s+/).length < 2 || /&&|\|\||_|=>/.test(frase)) continue;
        if (SIEMPRE_CON_TILDE.test(frase)) vistos.push(`${path.relative(__dirname, archivo)}: ${frase.slice(0, 60)}`);
      }
    }
    expect(vistos).toEqual([]);
  });
});
