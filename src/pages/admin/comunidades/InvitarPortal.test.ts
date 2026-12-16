import { describe, expect, it } from 'vitest';
import { csvInvitaciones } from './InvitarPortal';

describe('invitaciones al portal', () => {
  it('arma la planilla con comillas seguras', () => {
    expect(csvInvitaciones([{ nombre: 'Ana "La" Gómez', unidad: '1º A', url: 'https://x/vecino/a' }]))
      .toBe('Nombre;Unidad;Enlace\n"Ana ""La"" Gómez";"1º A";"https://x/vecino/a"');
  });
});
