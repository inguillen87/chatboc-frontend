/** The stages of a deal, in order, with the words a person uses. The ids are the ones the service stores. */
export const ETAPAS = [
  { id: 'nuevo', nombre: 'Nuevo' }, { id: 'contactado', nombre: 'Contactado' }, { id: 'calificado', nombre: 'Interesado' }, { id: 'demo_agendada', nombre: 'Demo agendada' },
  { id: 'propuesta_enviada', nombre: 'Propuesta enviada' }, { id: 'ganado', nombre: 'Ganado' }, { id: 'perdido', nombre: 'Perdido' },
] as const;
export const nombreEtapa = (id: string | null | undefined): string => {
  const clave = (id || 'nuevo').toLowerCase();
  const nombre = ETAPAS.find((e) => e.id === clave)?.nombre ?? clave.replaceAll('_', ' ');
  return nombre.charAt(0).toUpperCase() + nombre.slice(1);
};
/** Background and text that keep 4.5:1 in light and dark. */
export const tonoEtapa = (id: string | null | undefined): string => id === 'ganado' ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
  : id === 'perdido' ? 'bg-muted text-muted-foreground' : id === 'demo_agendada' || id === 'propuesta_enviada' ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' : 'bg-primary/10 text-foreground';
/**
 * A stage also changes the case inside the organization that received it (`_map_lead_stage_to_ticket_status` in the service).
 * Whoever moves a deal has to know it before, not after.
 */
const ESTADO_DEL_CASO: Record<string, string> = { nuevo: 'nuevo', contactado: 'en proceso', calificado: 'en proceso', demo_agendada: 'pendiente', propuesta_enviada: 'pendiente', ganado: 'cerrado', perdido: 'cancelado' };
export const efectoEtapa = (id: string, cuantos = 1): string => {
  const estado = ESTADO_DEL_CASO[id] ?? 'en proceso';
  return cuantos === 1 ? `En la organización, el caso queda «${estado}».` : `En cada organización, los casos quedan «${estado}».`;
};
