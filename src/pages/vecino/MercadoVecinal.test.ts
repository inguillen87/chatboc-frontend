import { describe, expect, it } from 'vitest';
import { enlaceWhatsapp, esPerdido, filtrar } from './MercadoVecinal';

describe('mercado vecinal', () => {
  it('abre WhatsApp con la primera línea escrita', () => {
    const url = enlaceWhatsapp('https://wa.me/5491155550501', 'Bicicleta rodado 26');
    expect(url.startsWith('https://wa.me/5491155550501?text=')).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1])).toContain('«Bicicleta rodado 26»');
  });

  it('en perdidos y encontrados, el mensaje dice que lo tiene o que es suyo', () => {
    const tengo = decodeURIComponent(enlaceWhatsapp('https://wa.me/5491155550501', 'Llavero rojo', 'es', 'perdido').split('text=')[1]);
    expect(tengo).toContain('Creo que lo tengo yo');
    const mio = decodeURIComponent(enlaceWhatsapp('https://wa.me/5491155550501', 'Anteojos', 'en', 'encontrado').split('text=')[1]);
    expect(mio).toContain("I think it's mine");
  });

  it('el filtro «perdidos» junta lo perdido y lo encontrado', () => {
    const lista = [{ tipo: 'vendo' }, { tipo: 'perdido' }, { tipo: 'encontrado' }, { tipo: 'regalo' }];
    expect(filtrar(lista, 'perdidos').map((p) => p.tipo)).toEqual(['perdido', 'encontrado']);
    expect(filtrar(lista, 'todo')).toHaveLength(4);
    expect(filtrar(lista, 'vendo')).toHaveLength(1);
    expect(esPerdido('presto')).toBe(false);
  });
});
