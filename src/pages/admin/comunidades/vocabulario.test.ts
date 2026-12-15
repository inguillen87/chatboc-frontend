import { describe, expect, it } from 'vitest';
import { vocabularioDe } from './vocabulario';

describe('vocabulario por tipo de comunidad', () => {
  it('cada comunidad usa sus palabras', () => {
    expect(vocabularioDe('consorcio').Unidades).toBe('Unidades');
    expect(vocabularioDe('barrio_cerrado').Unidad).toBe('Lote');
    expect(vocabularioDe('club').Expensas).toBe('Cuotas');
    expect(vocabularioDe('club').lugar).toBe('el club');
    expect(vocabularioDe(undefined).unidad).toBe('unidad');
  });
});
