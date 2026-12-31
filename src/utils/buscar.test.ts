import { describe, expect, it } from 'vitest';
import { contiene, plano } from './buscar';

describe('searching the way people type', () => {
  it('finds a name whatever the accents and the case', () => {
    expect(contiene('González, María José', 'gonzalez')).toBe(true);
    expect(contiene('gonzalez maria', 'GONZÁLEZ')).toBe(true);
    expect(contiene('Café molido 500 g', 'cafe')).toBe(true);
    expect(contiene('Habilitación comercial', 'habilitacion')).toBe(true);
    expect(contiene('Edificio Córdoba', 'mendoza')).toBe(false);
  });

  it('treats an empty search as «show everything» and tolerates missing values', () => {
    expect(contiene('cualquier cosa', '   ')).toBe(true);
    expect(contiene(undefined, 'x')).toBe(false);
    expect(contiene(null, '')).toBe(true);
    expect(plano(42)).toBe('42');
  });

  it('keeps digits, spaces and signs as they are', () => {
    expect(plano('1º A — Piso 3')).toBe('1º a — piso 3');
    expect(contiene('11 5555-0000', '5555')).toBe(true);
  });
});
