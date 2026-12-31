export interface Ciudad { nombre: string; provincia: string; departamento: string; lat: number; lng: number }
export type EstadoReclamo = 'nuevo' | 'en_camino' | 'resuelto';
export type TipoReclamo = 'bache' | 'luz' | 'basura' | 'arbol';
export interface Reclamo { id: number; tipo: TipoReclamo; estado: EstadoReclamo; propio: boolean }
export type Punto = [lng: number, lat: number];

export const TIPOS: Record<TipoReclamo, { titulo: string; area: string; dice: string }> = {
  luz: { titulo: 'Luz quemada', area: 'Alumbrado', dice: 'No anda la luz de mi cuadra' }, bache: { titulo: 'Bache', area: 'Obras', dice: 'Hay un bache enorme en mi calle' },
  basura: { titulo: 'Basura', area: 'Higiene urbana', dice: 'Hace días que no pasa el camión' }, arbol: { titulo: 'Árbol caído', area: 'Espacios verdes', dice: 'Se cayó un árbol en la vereda' },
};
/** «Recolección Centro» in the demo: the wording of the real answer, with an invented zone and days. */
export const ZONA_DE_EJEMPLO = ['Zona Centro.', 'Recolección de residuos: lunes, miércoles y viernes, de noche.', 'Poda: primera semana de agosto.',
  'Días de ejemplo: cada municipio carga los suyos.'].join('\n');

/** «Turno» in the demo: the wording of the real answer, with invented procedures and no real address. */
export const TURNO_DE_EJEMPLO = ['Turnos.', 'Podés sacar turno para: Licencia de conducir y Castración de mascotas.', 'Elegí día y horario acá: (el enlace a la página de turnos de tu municipio)',
  'Trámites de ejemplo: cada municipio carga los suyos. Probalo más abajo.'].join('\n');

/** The procedures of the booking demo. Invented places. */
export const AGENDAS_DE_EJEMPLO = [{ id: 'licencia', name: 'Licencia de conducir', place: 'Oficina de ejemplo, planta baja', note: 'Traé tu documento y una foto carnet.' },
  { id: 'castracion', name: 'Castración de mascotas', place: 'Centro de zoonosis de ejemplo', note: 'La mascota tiene que venir con 8 horas de ayuno.' }];

/** The next five working days from a date, with a few free hours each. Nothing is asked to any server. */
export function diasDeEjemplo(desde: Date): { date: string; label: string; slots: { time: string; free: number }[] }[] {
  const dias = [], formato = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  for (let salto = 1; dias.length < 5 && salto < 15; salto += 1) {
    const dia = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate() + salto);
    if (dia.getDay() === 0 || dia.getDay() === 6) continue;
    const horas = ['08:00', '08:30', '09:30', '10:00', '11:00', '11:30'].filter((_, i) => (i + dias.length) % 3 !== 0);
    dias.push({ date: `${dia.getFullYear()}-${String(dia.getMonth() + 1).padStart(2, '0')}-${String(dia.getDate()).padStart(2, '0')}`,
      label: formato.format(dia).replace(',', ''), slots: horas.map((time) => ({ time, free: 1 })) });
  }
  return dias;
}

/** «Ayuda» in the demo: the wording of the real answer, with numbers nobody can dial (all zeros), so no real line is shown by mistake. */
export const AYUDA_DE_EJEMPLO = ['Teléfonos de ayuda.', '000 0001: Emergencias médicas (gratis, las 24 horas).', '000 0002: Guardia urbana.',
  '000 0003: Atención a mujeres y diversidades.', 'Si alguien está en peligro ahora, llamá ya.', 'Teléfonos de ejemplo: cada municipio carga los suyos.'].join('\n');

/** «¿Cuándo pasa el colectivo?» in the demo: invented stop and lines, the wording the real answer uses. */
const COLECTIVOS = [{ linea: '110', destino: 'Centro', minutos: 3 }, { linea: '45', destino: 'Terminal', minutos: 9 }, { linea: '62', destino: 'Hospital', minutos: 16 }];
export const PARADA_DEMO = '1234';
/** Each time they ask, every bus is two minutes closer; one that arrived comes round again. */
export function arribosDeEjemplo(consulta: number): string {
  const lineas = COLECTIVOS.map((c) => ({ ...c, minutos: (((c.minutos - 2 * consulta) % 20) + 20) % 20 })).sort((a, b) => a.minutos - b.minutos)
    .map((c) => `Línea ${c.linea} a ${c.destino}: ${c.minutos < 1 ? 'está llegando' : c.minutos === 1 ? 'llega en 1 minuto' : `llega en ${c.minutos} minutos`}.`);
  return [`Parada ${PARADA_DEMO}, Plaza principal.`, ...lineas, 'Horarios de ejemplo.'].join('\n');
}
export const ESTADOS: Record<EstadoReclamo, string> = { nuevo: 'Nuevo', en_camino: 'En camino', resuelto: 'Resuelto' };

const plano = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const CAPITAL = /^(caba|capital federal|ciudad autonoma de buenos aires|buenos aires)$/;

/**
 * Localities of the whole country, from the national government's public service. Only the typed name travels.
 * No single register has them all (Tolhuin is only in the census one), so the second is asked when the first lacks the name.
 */
export async function buscarCiudades(texto: string, signal?: AbortSignal): Promise<Ciudad[]> {
  if (texto.trim().length < 3) return [];
  const nombre = CAPITAL.test(plano(texto)) ? 'Ciudad de Buenos Aires' : texto.trim(), buscado = plano(nombre);
  const pedir = async (registro: string) => {
    const query = new URLSearchParams({ nombre, max: '12', campos: 'nombre,provincia.nombre,departamento.nombre,centroide.lat,centroide.lon' });
    const respuesta = await fetch(`https://apis.datos.gob.ar/georef/api/${registro}?${query}`, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!respuesta.ok) throw new Error('ciudades_no_disponibles');
    const datos = await respuesta.json() as Record<string, unknown> | null;
    return leerCiudades({ localidades: datos?.localidades ?? datos?.localidades_censales });
  };
  const primeras = await pedir('localidades');
  const calza = (c: Ciudad) => plano(c.nombre).startsWith(buscado);
  const otras = primeras.some(calza) ? [] : (await pedir('localidades-censales').catch(() => [])).filter(calza);
  return [...otras, ...primeras].sort((a, b) => Number(plano(b.nombre) === buscado) - Number(plano(a.nombre) === buscado)).slice(0, 6);
}

export function leerCiudades(datos: unknown): Ciudad[] {
  const lista = (datos as { localidades?: unknown[] } | null)?.localidades;
  if (!Array.isArray(lista)) return [];
  const vistas = new Set<string>(), ciudades: Ciudad[] = [];
  for (const cruda of lista) {
    const l = cruda as { nombre?: unknown; provincia?: { nombre?: unknown }; departamento?: { nombre?: unknown }; centroide?: { lat?: unknown; lon?: unknown } };
    const lat = l?.centroide?.lat, lng = l?.centroide?.lon;
    if (typeof l?.nombre !== 'string' || typeof l.provincia?.nombre !== 'string' || typeof lat !== 'number' || typeof lng !== 'number') continue;
    const provincia = l.provincia.nombre.replace(/, Antártida.*$/, ''), departamento = typeof l.departamento?.nombre === 'string' ? l.departamento.nombre : '';
    // The register lists some places twice, as a town and as part of a larger one.
    const clave = `${l.nombre}|${provincia}|${departamento}`.toLocaleLowerCase('es');
    if (vistas.has(clave)) continue;
    vistas.add(clave); ciudades.push({ nombre: l.nombre, provincia, departamento, lat, lng });
  }
  return ciudades;
}

const EJEMPLO: [TipoReclamo, EstadoReclamo][] = [['luz', 'nuevo'], ['bache', 'en_camino'], ['basura', 'resuelto'], ['bache', 'nuevo'], ['arbol', 'en_camino'], ['luz', 'resuelto'], ['basura', 'nuevo'], ['luz', 'resuelto'], ['bache', 'resuelto']];
export const reclamosDeEjemplo = (): Reclamo[] => EJEMPLO.map(([tipo, estado], i) => ({ id: i + 1, tipo, estado, propio: false }));

export const sumarReclamo = (lista: Reclamo[], tipo: TipoReclamo): Reclamo[] =>
  [...lista, { id: Math.max(0, ...lista.map((r) => r.id)) + 1, tipo, estado: 'nuevo', propio: true }];
export const avanzar = (lista: Reclamo[], id: number): Reclamo[] =>
  lista.map((r) => r.id !== id || r.estado === 'resuelto' ? r : { ...r, estado: r.estado === 'nuevo' ? 'en_camino' : 'resuelto' });
export const contar = (lista: Reclamo[]) => ({ nuevo: lista.filter((r) => r.estado === 'nuevo').length, en_camino: lista.filter((r) => r.estado === 'en_camino').length, resuelto: lista.filter((r) => r.estado === 'resuelto').length });

const metros = (a: Punto, b: Punto) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos(a[1] * Math.PI / 180), (a[1] - b[1]) * 110540);

/** Places for the examples: corners of real streets near the centre, apart from each other. Around the centre when there are none. */
export function elegirPuntos(centro: Punto, esquinas: Punto[], cantidad: number, enTierra: (p: Punto) => boolean = () => true): Punto[] {
  const elegidos: Punto[] = [], cerca = esquinas.filter((p) => metros(centro, p) < 1300 && enTierra(p));
  for (let separacion = 260; separacion >= 60 && elegidos.length < cantidad; separacion /= 2) for (let i = 0; i < cerca.length && elegidos.length < cantidad; i += 1) {
    const candidato = cerca[(i * 37) % cerca.length];
    if (elegidos.every((p) => metros(p, candidato) > separacion)) elegidos.push(candidato);
  }
  for (let i = 0; i < 400 && elegidos.length < cantidad; i += 1) {
    const angulo = i * 2.39996, radio = 120 + 900 * Math.sqrt((i % 120 + 1) / 120);
    const candidato: Punto = [centro[0] + radio * Math.cos(angulo) / (111320 * Math.cos(centro[1] * Math.PI / 180)), centro[1] + radio * Math.sin(angulo) / 110540];
    if (enTierra(candidato)) elegidos.push(candidato);
  }
  return elegidos.length ? elegidos : [centro];
}

/** Streets a car uses, in the two ways map providers name them (OpenMapTiles and Protomaps). */
export const esCalle = (propiedades: Record<string, unknown> | null | undefined) =>
  /^(primary|secondary|tertiary|minor|residential|street|major_road|medium_road|minor_road)$/.test(String(propiedades?.class ?? propiedades?.kind ?? ''));
