import { matchPath } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import routes from '@/routesConfig';
import { accesosDelComprador } from './accesosDelComprador';

vi.unmock('react-router-dom');
vi.unmock('lucide-react');

const existe = (direccion: string) => routes.some(({ path }) => path.startsWith('/t/:tenant/') && matchPath({ path, end: true }, direccion));

describe('shortcuts of the chat', () => {
  it.each([['pyme', 'Mi carrito'], ['municipio', 'Mis gestiones'], ['colegio', 'Mis gestiones']])('every button of a %s opens a screen that exists', (tipo, primero) => {
    const accesos = accesosDelComprador({ tipo });
    expect(accesos.map((a) => a.label)).toContain(primero);
    expect(accesos.filter((a) => !existe(`/t/ejemplo${a.path}`))).toEqual([]);
  });
  it('a town hall is not offered a cart', () => {
    expect(accesosDelComprador({ vertical: 'government' }).some((a) => /carrito|catálogo/i.test(a.label))).toBe(false);
  });
  it('keeps the saved links of before working', () => {
    expect(['/catalogo', '/orders', '/tickets/mis'].filter((viejo) => !existe(`/t/ejemplo${viejo}`))).toEqual([]);
  });
});
