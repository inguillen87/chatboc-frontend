import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import Campo from './Campo';

afterEach(cleanup);

describe('the name of a field stays in sight', () => {
  it('shows the name, ties it to the field and lets a repeated field say which one it is', () => {
    render(<><Campo etiqueta="Lugar"><input /></Campo><Campo etiqueta="Número" detalle="del teléfono 2" className="w-40"><input /></Campo></>);
    const lugar = screen.getByLabelText('Lugar');
    expect(lugar.tagName).toBe('INPUT');
    expect(screen.getByText('Lugar').closest('label')).toBe(lugar.closest('label'));
    const numero = screen.getByLabelText('Número del teléfono 2');
    expect(numero.closest('label')?.className).toContain('w-40');
    // Sighted people read «Número» beside its row; the rest of the name is only spoken.
    expect(screen.getByText('del teléfono 2').className).toContain('sr-only');
  });

  it('keeps hidden names for search boxes and chat composers only', () => {
    // A field named only by aria-label and a placeholder loses its name with the first letter typed. The few that
    // may stay that way are the ones whose shape already says what they are: a search box with its magnifier, the
    // box where a chat message is typed, and a cell under its own column heading.
    const permitido = /^(\{?`?Buscar\b|"Buscar\b|"Mensaje del vecino"|\{`Unidad que pagó )/;
    const carpeta = __dirname, vistos: string[] = [];
    for (const archivo of fs.readdirSync(carpeta).filter((nombre) => nombre.endsWith('.tsx') && !nombre.includes('.test.'))) {
      const texto = fs.readFileSync(path.join(carpeta, archivo), 'utf8');
      for (const campo of texto.match(/<(?:Input|Textarea|select|textarea|input)\b(?:[^<>]|=>)*?>/g) ?? []) {
        if (/type="(file|checkbox|radio|range|hidden)"/.test(campo)) continue;
        const nombre = campo.match(/\saria-label=("[^"]*"|\{`[^`]*`\})/)?.[1];
        if (nombre && !permitido.test(nombre)) vistos.push(`${archivo}: ${nombre}`);
      }
    }
    expect(vistos).toEqual([]);
  });
});
