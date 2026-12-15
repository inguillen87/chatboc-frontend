import { describe, expect, it } from 'vitest';
import { accesosParaEnviar } from './EquipoComunidades';

describe('permisos del equipo', () => {
  it('manda solo los consorcios con acceso', () => {
    expect(accesosParaEnviar({ 1: 'operar', 2: 'nada', 3: 'ver' })).toEqual([{ comunidad_id: 1, nivel: 'operar' }, { comunidad_id: 3, nivel: 'ver' }]);
  });
});
