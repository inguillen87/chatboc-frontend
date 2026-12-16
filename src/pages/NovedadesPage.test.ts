import { describe, expect, it } from 'vitest';
import { proporcion } from './NovedadesPage';

describe('novedades', () => {
  it('calcula la barra de cada rubro sin que desaparezca', () => {
    expect(proporcion('500', '1000')).toBe(50);
    expect(proporcion('1', '1000')).toBe(3);
    expect(proporcion('10', '0')).toBe(0);
  });
});
