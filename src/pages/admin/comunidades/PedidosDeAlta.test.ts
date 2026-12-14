import { describe, expect, it } from 'vitest';
import { ROL_ALTA, telefonoVisible } from './PedidosDeAlta';

describe('pedidos de alta', () => {
  it('muestra el teléfono con el signo internacional y el rol en palabras', () => {
    expect(telefonoVisible('5491155559911')).toBe('+5491155559911');
    expect(telefonoVisible('')).toBe('');
    expect(ROL_ALTA.inquilino).toBe('Inquilino/a');
  });
});
