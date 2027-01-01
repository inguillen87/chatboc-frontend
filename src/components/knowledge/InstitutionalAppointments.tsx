import { useEffect, useRef } from 'react';
import { ArrowRight, CalendarCheck, X } from 'lucide-react';
import { turnosPath, type PublicAgenda, type TurnosUi } from './municipalTurnos';

import {H3} from './niveles';
/**
 * The answer to «turno» in the reader: what can be booked and the way to the page where the day and the hour are
 * chosen. The title takes the focus so a screen reader hears the answer.
 */
export default function InstitutionalAppointments({ tenantSlug, agendas, ui, onClose }: { tenantSlug: string; agendas: PublicAgenda[]; ui: TurnosUi; onClose: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, [agendas]);
  return <section aria-labelledby="sacar-un-turno" className="institutional-assistant__notice institutional-assistant__local" data-testid="appointments-answer">
    <H3 id="sacar-un-turno" ref={title} tabIndex={-1} style={{ display: 'flex', alignItems: 'center', gap: '.5em', margin: 0 }}><CalendarCheck size={18} aria-hidden="true" />{ui.title}</H3>
    <ul style={{ padding: '0 0 0 1.2em', margin: '.75em 0', display: 'grid', gap: '.3em' }}>{agendas.map((agenda) => <li key={agenda.id}>{agenda.name}{agenda.place ? ` (${agenda.place})` : ''}</li>)}</ul>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.5em', alignItems: 'center' }}>
      <a href={turnosPath(tenantSlug)} style={{ display: 'inline-flex', minHeight: 44, alignItems: 'center', gap: '.4em', fontWeight: 600 }}>{ui.choose_day}<ArrowRight size={16} aria-hidden="true" /></a>
      <button type="button" onClick={onClose}><X size={16} aria-hidden="true" />Cerrar y seguir consultando</button>
    </div>
  </section>;
}
