import { describe, expect, it } from 'vitest';
import { parseUnidades } from './unidadesTexto';

describe('parseUnidades', () => {
  it('reads rows pasted from a spreadsheet and keeps comma decimals', () => {
    const { unidades, errores } = parseUnidades('Código\tPiso\tCoeficiente\n1º A\t1\t12,5\n1º B;1;12.5%\nCochera 1\n\n');
    expect(errores).toEqual([]);
    expect(unidades).toEqual([
      { codigo: '1º A', piso: '1', coeficiente: '12,5' },
      { codigo: '1º B', piso: '1', coeficiente: '12.5' },
      { codigo: 'Cochera 1' },
    ]);
  });

  it('reports repeated units and invalid coefficients by line', () => {
    const { unidades, errores } = parseUnidades('2A;2;10\n2a;2;10\n3A;3;mucho\n;4;1');
    expect(unidades).toEqual([{ codigo: '2A', piso: '2', coeficiente: '10' }]);
    expect(errores).toEqual([
      'Línea 2: la unidad «2a» está repetida.',
      'Línea 3: el coeficiente «mucho» no es un porcentaje válido.',
      'Línea 4: falta el código de la unidad.',
    ]);
  });
});
