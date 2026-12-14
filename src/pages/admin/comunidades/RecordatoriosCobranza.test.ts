import { describe, expect, it } from 'vitest';
import { enlaceWhatsapp } from './RecordatoriosCobranza';

describe('enlaceWhatsapp', () => {
  it('keeps only digits of the number and encodes the message', () => {
    expect(enlaceWhatsapp('+54 9 11 5555-0111', 'Hola Lía: $ 500,00')).toBe(
      'https://wa.me/5491155550111?text=Hola%20L%C3%ADa%3A%20%24%20500%2C00',
    );
  });
});
