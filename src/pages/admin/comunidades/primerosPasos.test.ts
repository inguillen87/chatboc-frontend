import { beforeEach, describe, expect, it, vi } from 'vitest';

import { filasDeArchivo, leerPlanilla, partesIguales, unidadesDeEdificio, unidadesNumeradas } from './primerosPasos';

// The global set-up replaces the reader with a stand-in; here the real one has to understand the file.
beforeEach(async () => {
  const real = await vi.importActual<typeof import('xlsx')>('xlsx'), doble = await import('xlsx');
  vi.mocked(doble.read).mockImplementation(real.read);
  vi.mocked(doble.utils.sheet_to_json).mockImplementation(real.utils.sheet_to_json as never);
});

const edificio = { pisos: 2, porPiso: 2, nombres: 'letras' as const, plantaBaja: true, cocheras: 1 };

describe('units made from two numbers', () => {
  it('names every flat the way people do', () => {
    expect(unidadesDeEdificio(edificio).map((u) => u.codigo)).toEqual(['PB A', 'PB B', '1º A', '1º B', '2º A', '2º B', 'Cochera 1']);
    expect(unidadesDeEdificio({ ...edificio, nombres: 'numeros', plantaBaja: false, cocheras: 0 }).map((u) => u.codigo)).toEqual(['101', '102', '201', '202']);
    expect(unidadesNumeradas('Lote', 3).map((u) => u.codigo)).toEqual(['Lote 1', 'Lote 2', 'Lote 3']);
    expect(unidadesNumeradas('Lote', Number.NaN)).toEqual([]);
  });
  it.each([1, 3, 7, 48, 333])('shares 100 %% exactly among %i units', (n) => {
    const total = partesIguales(unidadesNumeradas('Lote', n)).reduce((sum, u) => sum + Math.round(Number(u.coeficiente) * 1e6), 0);
    expect(total).toBe(100_000_000);
  });
});

describe('the spreadsheet the administration already has', () => {
  const hoja = [['Consorcio Demo'], [], ['Piso', 'Depto', 'Propietario', 'Inquilino', 'Celular', 'Mail', '% Copropiedad'],
    [1, 'A', 'Ana Demo', '', '261 555-0101', 'ana@example.com', 0.5], [1, 'B', 'Luis Demo', 'Eva Demo', '5492615550102', '', 0.3],
    [2, 'A', 'Sol Demo', '', '1234', '', 0.2], ['', 'TOTAL', '', '', '', '', 1]];
  it('finds the titles in any order and takes units and people together', () => {
    // The total row would double the sum, so fractions are recognised without it in the next case.
    const lectura = leerPlanilla(hoja.slice(0, -1))!;
    expect(lectura.unidades).toEqual([{ codigo: '1º A', piso: '1', coeficiente: '50' }, { codigo: '1º B', piso: '1', coeficiente: '30' }, { codigo: '2º A', piso: '2', coeficiente: '20' }]);
    expect(lectura.personas.map((p) => [p.unidad, p.nombre, p.rol, p.telefono])).toEqual([['1º A', 'Ana Demo', 'propietario', undefined],
      ['1º B', 'Luis Demo', 'propietario', undefined], ['1º B', 'Eva Demo', 'inquilino', undefined], ['2º A', 'Sol Demo', 'propietario', undefined]]);
    expect(lectura.sinCodigoDePais).toBe(1);
    expect(lectura.avisos).toHaveLength(2); // the shared phone and the short one
  });
  it('ignores the total row, also for the fractions', () => {
    expect(leerPlanilla(hoja)!.unidades.map((u) => u.coeficiente)).toEqual(['50', '30', '20']);
  });
  it('adds the Argentine mobile prefix only when told to', () => {
    expect(leerPlanilla(hoja, true)!.personas[0].telefono).toBe('5492615550101');
  });
  it('says it cannot read a sheet without titles, and keeps one unit per owner row', () => {
    expect(leerPlanilla([['1º A', 'Ana'], ['1º B', 'Luis']])).toBeNull();
    const dos = leerPlanilla([['Unidad', 'Nombre'], ['1º A', 'Ana'], ['1º A', 'Luis'], ['1º A', 'Ana']])!;
    expect([dos.unidades.length, dos.personas.length]).toEqual([1, 2]);
  });
  it('reads a real CSV file', async () => {
    const archivo = new File(['Unidad;Titular;Teléfono\n101;Ana Demo;5492615550101\n'], 'vecinos.csv');
    if (!archivo.text) Object.defineProperty(archivo, 'text', { value: async () => 'Unidad;Titular;Teléfono\n101;Ana Demo;5492615550101\n' });
    const lectura = leerPlanilla(await filasDeArchivo(archivo))!;
    expect([lectura.unidades[0].codigo, lectura.personas[0].telefono]).toEqual(['101', '5492615550101']);
  });
});
