import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COLOR_TRAMO, LETRA_TRAMO, tramoDe } from './AnaliticaAdministracion';
import TableroComunidades, { type Tablero } from './TableroComunidades';

afterEach(cleanup);

const luminancia = (hex: string) => {
  const canal = (i: number) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5);
};
const contraste = (a: string, b: string) => { const [x, y] = [luminancia(a), luminancia(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// Tailwind's own values for the backgrounds that used to carry white words.
const FONDOS: Record<string, string> = { 'emerald-500': '#10b981', 'emerald-600': '#059669', 'sky-600': '#0284c7', 'rose-500': '#f43f5e', 'amber-500': '#f59e0b', 'teal-600': '#0d9488', 'orange-500': '#f97316' };

describe('the communities panel can be read', () => {
  it('writes the days of a debt in a colour that reads on each band', () => {
    for (const tramo of Object.keys(COLOR_TRAMO)) expect(contraste(LETRA_TRAMO[tramo], COLOR_TRAMO[tramo])).toBeGreaterThanOrEqual(4.5);
    expect([0, 30, 31, 60, 61, 90, 91, 400].map(tramoDe)).toEqual(['0-30', '0-30', '31-60', '31-60', '61-90', '61-90', '90+', '90+']);
  });

  it('never puts white words on a background too light to carry them', () => {
    // The premise of the guard: white on each of these really is below 4.5 to 1.
    for (const fondo of Object.values(FONDOS)) expect(contraste('#ffffff', fondo)).toBeLessThan(4.5);
    const carpeta = __dirname, vistos: string[] = [];
    for (const archivo of fs.readdirSync(carpeta).filter((nombre) => nombre.endsWith('.tsx') && !nombre.includes('.test.'))) {
      const texto = fs.readFileSync(path.join(carpeta, archivo), 'utf8');
      for (const clase of texto.match(/"[^"\n]*"|'[^'\n]*'|`[^`\n]*`/g) ?? []) {
        if (!/(?<![\w-])text-white(?![\w/-])/.test(clase)) continue;
        const fondo = clase.match(/(?<![:\w-])bg-(emerald-500|emerald-600|sky-600|rose-500|amber-500|teal-600|orange-500)(?![\d/])/);
        if (fondo) vistos.push(`${archivo}: ${fondo[0]} con text-white`);
      }
    }
    expect(vistos).toEqual([]);
  });

  it('keeps the hidden words of a wide table inside the box that scrolls', () => {
    // Words meant only for a screen reader are taken out of the flow. Inside a box that scrolls sideways and is not
    // their reference, the ones far to the right are not clipped by it: they widen the whole page, and on a phone the
    // screen then slides sideways. `relative` on the box keeps them inside.
    const carpeta = __dirname, vistos: string[] = [];
    for (const archivo of fs.readdirSync(carpeta).filter((nombre) => nombre.endsWith('.tsx') && !nombre.includes('.test.'))) {
      const texto = fs.readFileSync(path.join(carpeta, archivo), 'utf8');
      for (const caja of texto.match(/<div className="[^"\n]*\boverflow-x-auto\b[^"\n]*">\s*<table\b/g) ?? []) {
        if (!/(?<![\w:-])relative(?![\w-])/.test(caja)) vistos.push(`${archivo}: ${caja.slice(0, 80)}`);
      }
      for (const caja of texto.match(/<ol className="[^"\n]*\boverflow-x-auto\b[^"\n]*">/g) ?? []) {
        if (!/(?<![\w:-])relative(?![\w-])/.test(caja)) vistos.push(`${archivo}: ${caja.slice(0, 80)}`);
      }
    }
    expect(vistos).toEqual([]);
  });

  it('opens the community from the whole row of a claim or a pending task, and the row says which community', () => {
    const tablero: Tablero = {
      totales: { comunidades: 1, unidades: 13, personas: 20, reclamos_abiertos: 1, reclamos_total: 1, avisos_vigentes: 0 },
      comunidades: [{ id: 7, nombre: 'Edificio Ejemplo', unidades: 13, personas: 20, reclamos_abiertos: 1, avisos_vigentes: 0 }],
      pendientes: [{ comunidad_id: 7, comunidad: 'Edificio Ejemplo', tarea: 'cargar_personas', cantidad: 1 }],
      reclamos_recientes: [{ ticket_id: 1, asunto: 'Filtración en el techo', categoria: null, estado: 'abierto', unidad: '3º B', comunidad: 'Edificio Ejemplo', fecha: null }],
    };
    const abrir = vi.fn();
    render(<TableroComunidades tablero={tablero} onAbrir={abrir} />);
    const reclamo = screen.getByRole('button', { name: /Filtración en el techo.*Edificio Ejemplo, unidad 3º B/ });
    const tarea = screen.getByRole('button', { name: /Cargar las personas de 1 unidad.*Edificio Ejemplo/ });
    for (const fila of [reclamo, tarea]) expect(fila.className).toContain('min-h-11');
    fireEvent.click(reclamo); fireEvent.click(tarea);
    expect(abrir.mock.calls).toEqual([[7], [7]]);
  });
});
