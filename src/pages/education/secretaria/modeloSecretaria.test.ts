import { describe, expect, it } from 'vitest';

import { areas, comoSalio, contar, filtrar, hace, leerMensajes, leerPedido, type Pedido } from './modeloSecretaria';

const crudo = (id: number, extra: Record<string, unknown> = {}, ticket: Record<string, unknown> = {}) => ({
  school_case_id: id, case_type: 'inasistencia', taxonomy_label: 'Inasistencia', sensitivity_level: 'normal', channel: 'whatsapp', course_label: '4º B · Mañana',
  created_at: '2027-01-01T10:00:00Z', last_message_at: '2027-01-01T10:00:00Z', waiting_school_reply: true, assignee_name: null, ...extra,
  ticket: { type: 'pyme', id: id + 100, nro_ticket: 3000 + id, estado: 'nuevo', next_states: ['en_proceso', 'cerrado'], asunto: `Pedido ${id}`, pregunta: 'Hoy no va a clase.', asignado_a_id: null, ...ticket },
});
const leer = (...xs: unknown[]) => xs.map(leerPedido).filter((p): p is Pedido => p !== null);

describe('the requests of the families as the office reads them', () => {
  it('reads a case and leaves out what cannot be opened', () => {
    const [p] = leer(crudo(1, { guardian_name: 'Ana Ejemplo' }), { school_case_id: 2 }, null);
    expect(p).toMatchObject({ id: 1, ticketId: 101, tipo: 'pyme', numero: '3001', areaNombre: 'Inasistencia', canal: 'WhatsApp', familia: 'Ana Ejemplo', tocaResponder: true, delicado: false, cerrado: false });
    expect(leer({ school_case_id: 2 }, null)).toEqual([]);
  });

  it('never claims a family is waiting when the system does not say so', () => {
    const { waiting_school_reply: _, ...viejo } = crudo(1);
    expect(leer(viejo)[0].tocaResponder).toBe(false);
  });

  it('counts each request in every view it belongs to, and closed ones only once', () => {
    const lista = leer(crudo(1), crudo(2, { waiting_school_reply: false, assignee_name: 'Sofía' }, { asignado_a_id: 9 }), crudo(3, { case_type: 'convivencia' }), crudo(4, { case_type: 'convivencia' }, { estado: 'cerrado' }));
    expect(contar(lista)).toEqual({ abiertos: 3, responder: 2, libres: 2, delicados: 1, cerrados: 1 });
    expect(areas(lista, 'abiertos').map((a) => [a.id, a.cuantos])).toEqual([['inasistencia', 2], ['convivencia', 1]]);
  });

  it('puts the delicate and the longest wait on top, answered ones after', () => {
    const lista = leer(
      crudo(1, { waiting_school_reply: false, last_message_at: '2027-01-01T12:00:00Z' }), crudo(2, { last_message_at: '2027-01-01T11:00:00Z' }),
      crudo(3, { last_message_at: '2027-01-01T09:00:00Z' }), crudo(4, { case_type: 'convivencia', last_message_at: '2027-01-01T11:30:00Z' }));
    expect(filtrar(lista, { vista: 'abiertos', area: null, buscado: '' }).map((p) => p.id)).toEqual([4, 3, 2, 1]);
  });

  it('finds without accents, by course, number or person', () => {
    const lista = leer(crudo(1, { guardian_name: 'José Núñez' }), crudo(2, { course_label: '6º A' }));
    const buscar = (buscado: string) => filtrar(lista, { vista: 'abiertos', area: null, buscado }).map((p) => p.id);
    expect(buscar('nunez')).toEqual([1]); expect(buscar('6º a')).toEqual([2]); expect(buscar('3002')).toEqual([2]); expect(buscar('nada')).toEqual([]);
  });

  it('shows the first request once, tells notes from answers and names states as the team does', () => {
    const [p] = leer(crudo(1));
    const mensajes = leerMensajes({ comments: [
      { id: 1, comentario: 'Lo estamos viendo.', es_admin: true, origen: 'panel' }, { id: 2, comentario: 'Caso asignado a Sofía', es_admin: true, origen: 'internal' },
      { id: 3, comentario: "Estado actualizado a 'cerrado'", es_admin: true, origen: 'sistema' }, { id: 4, comentario: '', es_admin: false },
    ] }, p);
    expect(mensajes.map((m) => [m.de, m.texto])).toEqual([['familia', 'Hoy no va a clase.'], ['escuela', 'Lo estamos viendo.'], ['nota', 'Caso asignado a Sofía'], ['nota', 'Pasó a «Cerrado»']]);
    expect(leerMensajes({ comments: [{ id: 1, comentario: 'Hoy no va a clase.', es_admin: false }] }, p)).toHaveLength(1);
  });

  it('says how the answer went out only when the system can prove it', () => {
    expect(comoSalio({ whatsapp: true })).toMatch(/WhatsApp/); expect(comoSalio({ email: true })).toMatch(/correo/);
    expect(comoSalio({ whatsapp: false })).toMatch(/guardada/); expect(comoSalio(null)).toMatch(/guardada/);
  });

  it('tells time the way people do', () => {
    const ahora = Date.parse('2027-01-10T12:00:00Z'), a = (min: number) => hace(new Date(ahora - min * 60000).toISOString(), ahora);
    expect([a(0), a(5), a(120), a(60 * 26), a(60 * 72), hace(null, ahora)]).toEqual(['recién', 'hace 5 min', 'hace 2 h', 'ayer', 'hace 3 días', '']);
  });
});
