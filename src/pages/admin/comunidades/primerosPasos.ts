import { parsePersonas, type PersonaEntrada } from './personasTexto';
import type { UnidadEntrada } from './unidadesTexto';

export interface UnidadNueva extends UnidadEntrada { tipo?: string }
export interface Edificio { pisos: number; porPiso: number; nombres: 'letras' | 'numeros'; plantaBaja: boolean; cocheras: number }

export const MAX_GENERADAS = 1000;
const entero = (value: number, max: number) => Number.isFinite(value) ? Math.min(max, Math.max(0, Math.floor(value))) : 0;
const letra = (index: number) => String.fromCharCode(65 + index % 26) + (index >= 26 ? String(Math.floor(index / 26) + 1) : '');

/** «6 floors, 4 flats each» → PB A, 1º A … 6º D. With numbers: 101, 102 … 604. */
export function unidadesDeEdificio({ pisos, porPiso, nombres, plantaBaja, cocheras }: Edificio): UnidadNueva[] {
  const lista: UnidadNueva[] = [];
  const cada = entero(porPiso, 60);
  for (let piso = plantaBaja ? 0 : 1; piso <= entero(pisos, 60); piso += 1) for (let i = 0; i < cada; i += 1) {
    const nivel = piso === 0 ? 'PB' : String(piso);
    lista.push({ piso: nivel, codigo: nombres === 'letras' ? `${piso === 0 ? 'PB' : `${piso}º`} ${letra(i)}`
      : piso === 0 ? `PB ${i + 1}` : `${piso}${String(i + 1).padStart(2, '0')}` });
  }
  for (let i = 1; i <= entero(cocheras, 300); i += 1) lista.push({ codigo: `Cochera ${i}`, tipo: 'cochera' });
  return lista.slice(0, MAX_GENERADAS);
}

export const unidadesNumeradas = (prefijo: string, cantidad: number): UnidadNueva[] =>
  Array.from({ length: entero(cantidad, MAX_GENERADAS) }, (_, i) => ({ codigo: `${prefijo} ${i + 1}` }));

/** Equal shares that add up to exactly 100: the leftover millionths go to the first units. */
export function partesIguales<T extends UnidadNueva>(unidades: T[]): T[] {
  if (!unidades.length) return unidades;
  const base = Math.floor(100_000_000 / unidades.length), resto = 100_000_000 - base * unidades.length;
  return unidades.map((unidad, i) => {
    const valor = base + (i < resto ? 1 : 0);
    return { ...unidad, coeficiente: `${Math.floor(valor / 1_000_000)}.${String(valor % 1_000_000).padStart(6, '0')}` };
  });
}

type Columna = 'unidad' | 'piso' | 'coeficiente' | 'nombre' | 'inquilino' | 'rol' | 'telefono' | 'email';
const plano = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim();
const COLUMNAS: [Columna, RegExp][] = [
  ['email', /^(e ?mail|mail|correo)/], ['telefono', /^(tel|cel|movil|whatsapp|contacto)/],
  ['coeficiente', /(coef|porcent|prorrat|participacion|^%)/], ['inquilino', /^(inquilin|locatari)/],
  ['nombre', /^(nombre|propietari|titular|dueno|apellido|vecino|socio nombre|razon social|consorcista)/], ['rol', /^(rol|caracter|condicion)$/],
  ['piso', /^(piso|planta|nivel)$/], ['unidad', /^(unidad|uf|u f|dpto|depto|departamento|lote|casa|duplex|socio|codigo|n socio|nro|numero)/],
];

export interface Lectura { unidades: UnidadNueva[]; personas: PersonaEntrada[]; avisos: string[]; sinCodigoDePais: number }

/**
 * Reads the administration's own spreadsheet: finds the row with the titles, whatever its order or wording,
 * and takes units and people from the same sheet. What it cannot read is said, never guessed.
 */
export function leerPlanilla(filas: unknown[][], celularesArgentinos = false): Lectura | null {
  let columnas: Partial<Record<Columna, number>> = {}, inicio = -1;
  for (let i = 0; i < Math.min(filas.length, 20) && inicio < 0; i += 1) {
    const vistas: Partial<Record<Columna, number>> = {};
    (filas[i] ?? []).forEach((celda, columna) => {
      const tipo = COLUMNAS.find(([, patron]) => patron.test(plano(celda)))?.[0];
      if (tipo && vistas[tipo] === undefined) vistas[tipo] = columna;
    });
    if (vistas.unidad !== undefined && Object.keys(vistas).length > 1) { columnas = vistas; inicio = i + 1; }
  }
  if (inicio < 0) return null;
  const avisos: string[] = [], unidades = new Map<string, UnidadNueva>(), personas: PersonaEntrada[] = [], vistas = new Set<string>();
  const leer = (fila: unknown[], columna: Columna) => columnas[columna] === undefined ? '' : String(fila[columnas[columna]!] ?? '').replace(/[;|\t\r\n]+/g, ' ').trim();
  const cuerpo = filas.slice(inicio).map((fila, i) => ({ fila, n: inicio + i + 1 }))
    .filter(({ fila }) => { const codigo = plano(leer(fila ?? [], 'unidad')); return codigo && !/^(total|totales|suma)\b/.test(codigo); });
  const numero = (valor: string) => Number(valor.replace('%', '').trim().replace(',', '.'));
  const crudos = cuerpo.map(({ fila }) => numero(leer(fila, 'coeficiente') || 'x')).filter(Number.isFinite);
  // Excel keeps «12,5 %» as 0,125: when the whole column adds up to 1, they are fractions.
  const suma = crudos.reduce((total, valor) => total + valor, 0), factor = crudos.length > 1 && Math.abs(suma - 1) < 0.01 ? 100 : 1;
  let sinCodigoDePais = 0;
  cuerpo.forEach(({ fila, n }) => {
    const base = leer(fila, 'unidad'), piso = leer(fila, 'piso');
    // «A» repeats on every floor: with a floor column the code needs both.
    const codigo = (piso && /^[A-Za-z]$/.test(base) ? `${/^\d+$/.test(piso) ? `${piso}º` : piso} ${base}` : base).replace(/\s+/g, ' ');
    if (!/^[0-9A-Za-zÁÉÍÓÚÜÑáéíóúüñº°ª .\-/]{1,40}$/.test(codigo)) { avisos.push(`Fila ${n}: el código «${codigo.slice(0, 40)}» tiene signos que no se aceptan.`); return; }
    const clave = codigo.toLocaleLowerCase('es');
    if (!unidades.has(clave)) {
      const texto = leer(fila, 'coeficiente'), valor = numero(texto || 'x') * factor;
      if (texto && !(valor >= 0 && valor <= 100)) avisos.push(`Fila ${n}: no entendimos el coeficiente «${texto}».`);
      unidades.set(clave, { codigo, ...(piso ? { piso: piso.slice(0, 20) } : {}), ...(texto && valor >= 0 && valor <= 100 ? { coeficiente: String(Number(valor.toFixed(6))) } : {}),
        ...(/^cochera/i.test(codigo) ? { tipo: 'cochera' } : /^baulera/i.test(codigo) ? { tipo: 'baulera' } : /^local/i.test(codigo) ? { tipo: 'local' } : {}) });
    }
    const agregar = (nombre: string, rol: string, conContacto: boolean) => {
      if (!nombre) return;
      let telefono = conContacto ? leer(fila, 'telefono').replace(/\D/g, '') : '';
      if (telefono && !/^54\d{10,11}$/.test(telefono) && !/^[1-9]\d{10,14}$/.test(telefono)) {
        const local = telefono.replace(/^0/, '');
        if (local.length === 10 && celularesArgentinos) telefono = `549${local}`;
        else { if (local.length === 10) sinCodigoDePais += 1; else avisos.push(`Fila ${n}: el teléfono de ${nombre} está incompleto.`); telefono = ''; }
      }
      const correo = conContacto ? leer(fila, 'email') : '';
      const { personas: leida, errores } = parsePersonas([codigo, nombre, rol, telefono, correo].join('\t'));
      if (errores.length) { avisos.push(...errores.map((error) => error.replace('Línea 1', `Fila ${n}`))); return; }
      const marca = `${clave}|${leida[0].nombre.toLocaleLowerCase('es')}|${leida[0].rol}`;
      if (!vistas.has(marca)) { vistas.add(marca); personas.push(leida[0]); }
    };
    const inquilino = leer(fila, 'inquilino');
    // One phone column and two people in the row: whose phone it is cannot be known, so nobody gets it.
    const nombre = leer(fila, 'nombre');
    if (nombre && inquilino && leer(fila, 'telefono')) avisos.push(`Fila ${n}: hay propietario e inquilino con un solo teléfono. Cargalo a quien corresponda.`);
    agregar(nombre, leer(fila, 'rol'), !inquilino);
    agregar(inquilino, 'inquilino', !nombre);
  });
  return { unidades: [...unidades.values()], personas, avisos, sinCodigoDePais };
}

/** Excel, LibreOffice or CSV, read in the browser: the file itself never leaves the computer. */
export async function filasDeArchivo(archivo: File): Promise<unknown[][]> {
  const XLSX = await import('xlsx');
  const libro = /\.csv$/i.test(archivo.name) ? XLSX.read(await archivo.text(), { type: 'string', raw: true }) : XLSX.read(await archivo.arrayBuffer(), { type: 'array' });
  return XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]], { header: 1, raw: true, blankrows: true, defval: '' }) as unknown[][];
}
