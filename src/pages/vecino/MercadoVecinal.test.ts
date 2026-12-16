import { describe, expect, it } from 'vitest';
import { enlaceWhatsapp } from './MercadoVecinal';

describe('mercado vecinal', () => {
  it('abre WhatsApp con la primera línea escrita', () => {
    const url = enlaceWhatsapp('https://wa.me/5491155550501', 'Bicicleta rodado 26');
    expect(url.startsWith('https://wa.me/5491155550501?text=')).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1])).toContain('«Bicicleta rodado 26»');
  });
});
