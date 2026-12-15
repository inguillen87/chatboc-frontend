import { describe, expect, it } from 'vitest';
import { filtrar, masUsados, type Destino } from './Atajos';
import { comparacionMorosidad } from './AnaliticaAdministracion';

const d = (clave: string, titulo: string, detalle?: string): Destino => ({ clave, titulo, detalle, ir: () => undefined });
const destinos = [d('inicio', 'Inicio'), d('c:1:cobranza', 'Cobranza', 'Edificio Mirador'), d('c:2:cobranza', 'Cobranza', 'Barrio Los Ceibos'),
  d('c:1:atencion', 'Reclamos y avisos', 'Edificio Mirador')];

describe('menú inteligente', () => {
  it('busca sin acentos y con varias palabras', () => {
    expect(filtrar(destinos, 'cobranza mirador').map((x) => x.clave)).toEqual(['c:1:cobranza']);
    expect(filtrar(destinos, 'RECLAMOS').map((x) => x.clave)).toEqual(['c:1:atencion']);
    expect(filtrar(destinos, '  ')).toHaveLength(4);
  });
  it('ordena por lo que más se usa', () => {
    expect(masUsados(destinos, { 'c:2:cobranza': 5, inicio: 2, otra: 9 }).map((x) => x.clave)).toEqual(['c:2:cobranza', 'inicio']);
  });
  it('compara la morosidad con el promedio del país', () => {
    expect(comparacionMorosidad('12.5', '17')).toEqual({ mejor: true, texto: '4,5 puntos por debajo del promedio del país' });
    expect(comparacionMorosidad('20', '17')?.mejor).toBe(false);
    expect(comparacionMorosidad(null, '17')).toBeNull();
  });
});
