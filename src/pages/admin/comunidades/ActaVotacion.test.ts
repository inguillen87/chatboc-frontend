import { describe, expect, it } from 'vitest';
import { conclusion } from './ActaVotacion';

describe('conclusion', () => {
  it('says whether the decision counts', () => {
    expect(conclusion({ ganadora: 'A favor', resultado_valido: true, quorum_alcanzado: true, estado: 'cerrada' })).toBe('Resultado: «A favor», con quórum y la mayoría requerida.');
    expect(conclusion({ ganadora: 'A favor', resultado_valido: false, quorum_alcanzado: false, estado: 'abierta' })).toBe('Por ahora: no se alcanzó el quórum, la decisión no es válida.');
    expect(conclusion({ ganadora: null, resultado_valido: false, quorum_alcanzado: true, estado: 'cerrada' })).toBe('Resultado: ninguna opción alcanzó la mayoría requerida.');
  });
});
