import { describe, expect, it } from 'vitest';
import { estrellasTexto } from './OficiosConfianza';

describe('oficios de confianza', () => {
  it('dice cuántos vecinos lo recomiendan', () => {
    expect(estrellasTexto(null, 0)).toBe('Sin recomendaciones todavía');
    expect(estrellasTexto(4.5, 2)).toBe('4,5 ★ · 2 vecinos lo recomiendan');
    expect(estrellasTexto(5, 1)).toBe('5 ★ · 1 vecino lo recomienda');
  });
});
