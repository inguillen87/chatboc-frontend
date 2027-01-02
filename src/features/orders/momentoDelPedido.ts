/**
 * An order is born with a different word depending on where it came from (the shop, WhatsApp, a payment link,
 * a form from years ago). Whoever attends thinks in moments: to confirm, to send, on its way, delivered.
 */
export type Momento = 'nuevos' | 'despachar' | 'camino' | 'entregados' | 'cancelados' | 'armando' | 'otro';

const NOMBRES: Record<string, [Momento, string]> = {
  nuevo: ['nuevos', 'Nuevo'], created: ['nuevos', 'Nuevo'], submitted: ['nuevos', 'Nuevo'], recibido: ['nuevos', 'Nuevo'],
  pending: ['nuevos', 'Por confirmar'], pendiente: ['nuevos', 'Por confirmar'], pendiente_confirmacion: ['nuevos', 'Por confirmar'],
  pending_payment: ['nuevos', 'Espera el pago'], pendiente_pago: ['nuevos', 'Espera el pago'], pending_payment_missing_provider: ['nuevos', 'Espera el pago'],
  confirmed: ['despachar', 'Confirmado'], confirmado: ['despachar', 'Confirmado'], confirmed_demo: ['despachar', 'Confirmado'],
  paid: ['despachar', 'Pagado'], pagado: ['despachar', 'Pagado'],
  processing: ['despachar', 'En preparación'], preparing: ['despachar', 'En preparación'], preparando: ['despachar', 'En preparación'], en_preparacion: ['despachar', 'En preparación'], en_proceso: ['despachar', 'En preparación'],
  shipped: ['camino', 'Enviado'], enviado: ['camino', 'Enviado'], despachado: ['camino', 'Enviado'], en_camino: ['camino', 'En camino'],
  delivered: ['entregados', 'Entregado'], entregado: ['entregados', 'Entregado'], completed: ['entregados', 'Entregado'], completado: ['entregados', 'Entregado'],
  cancelled: ['cancelados', 'Cancelado'], canceled: ['cancelados', 'Cancelado'], cancelado: ['cancelados', 'Cancelado'], rechazado: ['cancelados', 'Rechazado'], rejected: ['cancelados', 'Rechazado'],
  draft: ['armando', 'Armándose'], borrador: ['armando', 'Armándose'], open: ['armando', 'Armándose'],
  returned: ['otro', 'Devuelto'], devuelto: ['otro', 'Devuelto'],
};

const COLORES: Record<Momento, string> = {
  nuevos: 'bg-blue-100 text-blue-800 dark:bg-blue-500/10 dark:text-blue-200',
  despachar: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/10 dark:text-indigo-200',
  camino: 'bg-purple-100 text-purple-800 dark:bg-purple-500/10 dark:text-purple-200',
  entregados: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200',
  cancelados: 'bg-red-100 text-red-800 dark:bg-red-500/10 dark:text-red-200',
  armando: 'bg-muted text-foreground', otro: 'bg-muted text-foreground',
};

const clave = (estado: unknown) => String(estado ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
/** Own keys only: a state called "constructor" is an unknown state, not a function. */
const ficha = (estado: unknown) => (Object.prototype.hasOwnProperty.call(NOMBRES, clave(estado)) ? NOMBRES[clave(estado)] : undefined);

export const momentoDe = (estado: unknown): Momento => ficha(estado)?.[0] ?? 'otro';
export function nombreDelEstado(estado: unknown): string {
  const suelto = clave(estado).replace(/_/g, ' ');
  return ficha(estado)?.[1] ?? (suelto ? suelto[0].toUpperCase() + suelto.slice(1) : 'Sin estado');
}
export const colorDelEstado = (estado: unknown): string =>
  ['paid', 'pagado'].includes(clave(estado)) ? 'bg-green-100 text-green-800 dark:bg-green-500/10 dark:text-green-200'
    : nombreDelEstado(estado) === 'Espera el pago' ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200' : COLORES[momentoDe(estado)];
