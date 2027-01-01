import { describe, expect, it } from 'vitest';

import { tipoDeLaSesion } from './tipoChat';

describe('tipoDeLaSesion', () => {
  const gobierno = { tipo_chat: 'municipio', organization_workspace: { organization_type: 'municipio' } };

  it('keeps a verified government as such whatever its category says', () => {
    for (const rubro of ['general', 'discapacidad', 'municipio', '']) expect(tipoDeLaSesion(gobierno, rubro)).toBe('municipio');
  });

  it('still settles by category what the organization does not confirm', () => {
    expect(tipoDeLaSesion({ tipo_chat: 'municipio' }, 'ferreteria')).toBe('pyme');
    expect(tipoDeLaSesion({ tipo_chat: 'pyme' }, 'municipio')).toBe('municipio');
    expect(tipoDeLaSesion({}, 'municipio')).toBeUndefined();
  });
});
