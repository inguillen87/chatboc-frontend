import { describe, expect, it } from 'vitest';
import { aplicarLectura } from './ComunidadFacturas';

const vacia = { proveedor_id: '', nombre: '', cuit: '', numero: '', fecha: '2026-12-13', vencimiento: '', concepto: '', rubro: 'mantenimiento', importe: '', enlace: '' };

describe('aplicarLectura', () => {
  it('picks a known supplier by CUIT and fills the empty fields', () => {
    const form = aplicarLectura(vacia, { cuit: '30712345671', numero: '0003-00001234', importe: '380000.00', fecha: '2026-12-05', proveedor: 'Asc. Sur' },
      [{ id: 4, nombre: 'Ascensores Sur SRL', cuit: '30712345671', rubro: 'ascensores' }]);
    expect(form).toMatchObject({ proveedor_id: '4', nombre: '', cuit: '', numero: '0003-00001234', importe: '380000,00', fecha: '2026-12-05', rubro: 'ascensores' });
  });
  it('never overwrites what the person typed', () => {
    expect(aplicarLectura({ ...vacia, numero: 'X-1' }, { numero: '0001-1', proveedor: 'Nuevo SA' }, []).numero).toBe('X-1');
  });
});
