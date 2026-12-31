import { useMemo } from 'react';
import TurnosBooking, { type TurnosBackend } from '@/components/knowledge/TurnosBooking';
import { turnosWords, type PublicAgenda } from '@/components/knowledge/municipalTurnos';
import { AGENDAS_DE_EJEMPLO, diasDeEjemplo } from './demoCiudad';

const PALABRAS = { ...turnosWords(null), privacy: 'En esta demostración no se guarda ni se envía lo que escribas.' };

/**
 * The real booking form with invented procedures, so an organization can try it before asking for it. Its backend
 * is the demo's own: free hours are made up on the spot and a booking goes nowhere.
 */
export default function TurnosDeEjemplo({ ciudad, agendas = AGENDAS_DE_EJEMPLO, donde = 'En tu municipio' }: { ciudad: string; agendas?: PublicAgenda[]; donde?: string }) {
  const ejemplo = useMemo<TurnosBackend>(() => ({
    slots: async () => diasDeEjemplo(new Date()),
    book: async ({ agenda, date, time }) => {
      const tramite = agendas.find((item) => item.id === agenda) ?? agendas[0];
      const dia = diasDeEjemplo(new Date()).find((item) => item.date === date);
      return { code: 'EJEMPLO', agenda: tramite.name, date, label: dia?.label ?? date, time, place: tramite.place, note: tramite.note };
    },
  }), [agendas]);
  return <TurnosBooking tenantSlug="demo" organization={ciudad} agendas={agendas} ui={PALABRAS} headingLevel={3} backend={ejemplo}
    demoNote={`Demostración: no se guardó nada y el código es inventado. ${donde} el turno queda anotado y ese horario deja de ofrecerse.`} />;
}
