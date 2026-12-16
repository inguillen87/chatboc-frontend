import { describe, expect, it } from 'vitest';
import { textoInvitacion } from './EnlacePortal';

describe('enlace del portal', () => {
  it('saluda por el nombre y pide no compartirlo', () => {
    const t = textoInvitacion('Lucía Gómez', 'https://www.chatboc.ar/vecino/abc');
    expect(t.startsWith('¡Hola Lucía!')).toBe(true);
    expect(t).toContain('no lo compartas: https://www.chatboc.ar/vecino/abc');
  });
});
