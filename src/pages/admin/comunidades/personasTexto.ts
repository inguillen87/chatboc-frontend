export interface PersonaEntrada { nombre: string; rol: string; unidad?: string; telefono?: string; email?: string }

export const ROLES: Record<string, string> = {
  propietario: 'Propietario', inquilino: 'Inquilino', conviviente: 'Conviviente', consejo: 'Consejo',
  encargado: 'Encargado', administracion: 'Administración', proveedor: 'Proveedor',
};
const SIN_UNIDAD = new Set(['consejo', 'encargado', 'administracion', 'proveedor']);
const ALIAS: Record<string, string> = {
  dueno: 'propietario', duena: 'propietario', propietaria: 'propietario', titular: 'propietario',
  inquilina: 'inquilino', locatario: 'inquilino', locataria: 'inquilino',
  familiar: 'conviviente', ocupante: 'conviviente',
  consejero: 'consejo', consejera: 'consejo', portero: 'encargado', portera: 'encargado', encargada: 'encargado',
  administrador: 'administracion', administradora: 'administracion', proveedora: 'proveedor',
};
const plano = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * One person per line, as «unidad; nombre; rol; teléfono; email», pasted from a
 * spreadsheet or typed. The unit is left empty for people of the whole community
 * (consejo, encargado, administración, proveedor). The role defaults to propietario.
 */
export function parsePersonas(text: string): { personas: PersonaEntrada[]; errores: string[] } {
  const personas: PersonaEntrada[] = [];
  const errores: string[] = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    if (!raw.trim()) return;
    const [unidad = '', nombre = '', rolTexto = '', telefono = '', email = ''] = raw.split(/\t|;|\|/).map((cell) => cell.trim());
    if (!personas.length && !errores.length && /^(unidad|uf|c[oó]digo)$/i.test(unidad) && /^nombre/i.test(nombre)) return; // header row
    const n = index + 1;
    if (!nombre) { errores.push(`Línea ${n}: falta el nombre.`); return; }
    const clave = plano(rolTexto);
    const rol = !clave ? 'propietario' : ROLES[clave] ? clave : ALIAS[clave];
    if (!rol) { errores.push(`Línea ${n}: no reconocemos el rol «${rolTexto}».`); return; }
    if (!unidad && !SIN_UNIDAD.has(rol)) { errores.push(`Línea ${n}: ${ROLES[rol].toLowerCase()} necesita una unidad.`); return; }
    const digitos = telefono.replace(/[\s().\-+]/g, '');
    if (telefono && !/^[1-9]\d{7,14}$/.test(digitos)) {
      errores.push(`Línea ${n}: escribí el teléfono completo con código de país, por ejemplo 54 9 11 5555 0101.`); return;
    }
    if (email && !/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(email)) { errores.push(`Línea ${n}: el email «${email}» no es válido.`); return; }
    personas.push({ nombre, rol, ...(unidad ? { unidad } : {}), ...(telefono ? { telefono: digitos } : {}), ...(email ? { email } : {}) });
  });
  return { personas, errores };
}
