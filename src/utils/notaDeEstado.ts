import { formatTicketStatusLabel } from '@/utils/ticketStatus';

/** Older cases kept the change of state with its internal name («en_proceso»). People read the name the panel uses. */
export const notaDeEstado = (texto: string): string =>
  texto.replace(/^Estado actualizado a '([^']+)'\.?$/, (_, estado: string) => `El caso pasó a «${formatTicketStatusLabel(estado)}»`);
