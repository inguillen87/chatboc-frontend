import TurnosBooking, { type TurnosBackend } from '@/components/knowledge/TurnosBooking';
import { turnosWords } from '@/components/knowledge/municipalTurnos';
import { AGENDAS_DE_EJEMPLO, diasDeEjemplo } from './demoCiudad';

/** The demo's own backend: free hours are made up on the spot and a booking goes nowhere. */
const EJEMPLO: TurnosBackend = {
  slots: async () => diasDeEjemplo(new Date()),
  book: async ({ agenda, date, time }) => {
    const tramite = AGENDAS_DE_EJEMPLO.find((item) => item.id === agenda) ?? AGENDAS_DE_EJEMPLO[0];
    const dia = diasDeEjemplo(new Date()).find((item) => item.date === date);
    return { code: 'EJEMPLO', agenda: tramite.name, date, label: dia?.label ?? date, time, place: tramite.place, note: tramite.note };
  },
};
const PALABRAS = { ...turnosWords(null), privacy: 'En esta demostración no se guarda ni se envía lo que escribas.' };

/** The real booking form with invented procedures, so a municipality can try it before asking for it. */
export default function TurnosDeEjemplo({ ciudad }: { ciudad: string }) {
  return <TurnosBooking tenantSlug="demo" organization={ciudad} agendas={AGENDAS_DE_EJEMPLO} ui={PALABRAS} headingLevel={3} backend={EJEMPLO}
    demoNote="Demostración: no se guardó nada y el código es inventado. En tu municipio el turno queda anotado y ese horario deja de ofrecerse." />;
}
