import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** Tailwind's own values for the backgrounds on which white words fall below 4.5 to 1. */
const FONDOS: Record<string, string> = {
  'emerald-500': '#10b981', 'emerald-600': '#059669', 'green-500': '#22c55e', 'green-600': '#16a34a', 'teal-500': '#14b8a6', 'teal-600': '#0d9488',
  'sky-500': '#0ea5e9', 'sky-600': '#0284c7', 'cyan-500': '#06b6d4', 'cyan-600': '#0891b2', 'blue-500': '#3b82f6', 'orange-500': '#f97316', 'orange-600': '#ea580c',
  'amber-500': '#f59e0b', 'amber-600': '#d97706', 'yellow-500': '#eab308', 'lime-500': '#84cc16', 'rose-500': '#f43f5e', 'red-500': '#ef4444', 'pink-500': '#ec4899',
};
const luminancia = (hex: string) => {
  const canal = (i: number) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5);
};
const archivos = (carpeta: string): string[] => fs.readdirSync(carpeta, { withFileTypes: true }).flatMap((entrada) => {
  const ruta = path.join(carpeta, entrada.name);
  return entrada.isDirectory() ? archivos(ruta) : /\.tsx$/.test(entrada.name) && !/\.test\./.test(entrada.name) ? [ruta] : [];
});

describe('white words are always on a background that carries them', () => {
  it('holds for every screen of the app', () => {
    // The premise: white on each of these really is too faint for text.
    for (const fondo of Object.values(FONDOS)) expect(1.05 / (luminancia(fondo) + 0.05)).toBeLessThan(4.5);
    const fondo = new RegExp(`(?<![:\\w-])bg-(${Object.keys(FONDOS).join('|')})(?![\\d/])`);
    const vistos: string[] = [];
    for (const ruta of archivos(__dirname)) {
      const texto = fs.readFileSync(ruta, 'utf8');
      for (const clase of texto.match(/"[^"\n]*"|'[^'\n]*'|`[^`\n]*`/g) ?? []) {
        if (!/(?<![\w-])text-white(?![\w/-])/.test(clase)) continue;
        const hallado = clase.match(fondo);
        if (hallado) vistos.push(`${path.relative(__dirname, ruta)}: ${hallado[0]} con text-white`);
      }
    }
    // Two steps darker (emerald-700, sky-700, amber-700…) carries white; so does dark text on the light colour.
    expect(vistos).toEqual([]);
  });
});
