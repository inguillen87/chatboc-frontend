import { describe, expect, it } from 'vitest';
import { filtroDe, SITUACION_COLOR, situacionDe } from './ComunidadExpensas';

describe('filtros de cobranza', () => {
  it('clasifica cada unidad en una sola situación con su color', () => {
    const filas = [{ saldo: '100', vencido: '100' }, { saldo: '100', vencido: '0' }, { saldo: '0', vencido: '0' }, { saldo: '-5', vencido: '0' }];
    expect(filas.map(filtroDe)).toEqual(['vencida', 'debe', 'al_dia', 'al_dia']);
    for (const fila of filas) expect(SITUACION_COLOR[situacionDe(fila)]).toBeTruthy();
  });
});
