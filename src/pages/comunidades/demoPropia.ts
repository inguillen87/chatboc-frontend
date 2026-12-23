import { unidadesDeEdificio, unidadesNumeradas } from '@/pages/admin/comunidades/primerosPasos';
import { vocabularioDe } from '@/pages/admin/comunidades/vocabulario';

export type TipoDemo = 'consorcio' | 'barrio_cerrado' | 'complejo' | 'club';
export interface Pedido { tipo: TipoDemo; nombre: string; pisos: number; porPiso: number; total: number }
export interface UnidadDemo { codigo: string; piso: string; debe: number; reclamo: string | null }
export interface EstadoDemo { nombre: string; tipo: TipoDemo; cuota: number; unidades: UnidadDemo[]; novedades: string[]; reservado: string | null }
export type Accion = { hace: 'pagar' | 'reclamar' | 'reservar'; unidad: string };

export const CUOTA = 85000;
export const TOPE = { pisos: 15, porPiso: 8, total: 80 };
const PREFIJO: Record<TipoDemo, string> = { consorcio: 'Unidad', barrio_cerrado: 'Lote', complejo: 'Dúplex', club: 'Socio' };
const entre = (valor: number, max: number) => Math.min(max, Math.max(1, Math.floor(valor) || 1));
export const pesos = (valor: number) => valor.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });

/** A believable month for the visitor's own building. Repeatable: the same answers draw the same example. */
export function armarDemo(pedido: Pedido): EstadoDemo {
  const lista = pedido.tipo === 'consorcio'
    ? unidadesDeEdificio({ pisos: entre(pedido.pisos, TOPE.pisos), porPiso: entre(pedido.porPiso, TOPE.porPiso), nombres: 'letras', plantaBaja: false, cocheras: 0 })
    : unidadesNumeradas(PREFIJO[pedido.tipo], entre(pedido.total, TOPE.total));
  return { nombre: pedido.nombre.trim().slice(0, 60) || { consorcio: 'Tu edificio', barrio_cerrado: 'Tu barrio', complejo: 'Tu complejo', club: 'Tu club' }[pedido.tipo], tipo: pedido.tipo, cuota: CUOTA, novedades: [], reservado: null,
    unidades: lista.map((unidad, i) => ({ codigo: unidad.codigo, piso: unidad.piso ?? '', debe: (i * 7 + 3) % 5 < 2 ? CUOTA : 0, reclamo: i === Math.floor(lista.length / 2) ? 'Humedad en una pared' : null })) };
}

export function aplicar(estado: EstadoDemo, { hace, unidad }: Accion): EstadoDemo {
  const actual = estado.unidades.find((u) => u.codigo === unidad);
  if (!actual || (hace === 'pagar' && !actual.debe) || (hace === 'reclamar' && actual.reclamo) || (hace === 'reservar' && estado.reservado)) return estado;
  const cambiar = (cambio: Partial<UnidadDemo>) => estado.unidades.map((u) => u.codigo === unidad ? { ...u, ...cambio } : u);
  if (hace === 'pagar') return { ...estado, unidades: cambiar({ debe: 0 }), novedades: [`${unidad} avisó un pago de ${pesos(actual.debe)}`, ...estado.novedades] };
  if (hace === 'reclamar') return { ...estado, unidades: cambiar({ reclamo: 'No anda la luz del pasillo' }), novedades: [`Reclamo nuevo de ${unidad}: no anda la luz del pasillo`, ...estado.novedades] };
  return { ...estado, reservado: unidad, novedades: [`${unidad} reservó el SUM para el sábado`, ...estado.novedades] };
}

export function cuentas(estado: EstadoDemo) {
  const total = estado.unidades.length * estado.cuota, falta = estado.unidades.reduce((suma, u) => suma + u.debe, 0);
  return { cobrado: total - falta, falta, porcentaje: total ? Math.round((total - falta) / total * 100) : 0, reclamos: estado.unidades.filter((u) => u.reclamo).length };
}

/** The visitor sends this message; nothing leaves the page by itself. */
export function mensajeInteres(estado: EstadoDemo): string {
  const voz = vocabularioDe(estado.tipo), propio = !/^Tu /.test(estado.nombre);
  return `¡Hola! Vi la demo de Chatboc Comunidades y la quiero para ${propio ? estado.nombre : 'mi comunidad'} (${estado.unidades.length} ${voz.unidades}).`;
}
