import { Banknote, Bell, Bus, CalendarDays, ClipboardCheck, FileText, HeartHandshake, Laptop, MessageSquareText, School, UserPlus, UtensilsCrossed, Wrench, type LucideIcon } from 'lucide-react';

import { contiene } from '@/utils/buscar';
import { formatTicketStatusLabel } from '@/utils/ticketStatus';
import type { TicketStatus } from '@/types/tickets';

/** What a family asked for, in the words the office uses. Built from the school case the backend sends. */
export interface Pedido {
  id: number; ticketId: number; tipo: 'municipio' | 'pyme'; numero: string;
  asunto: string; texto: string;
  area: string; areaNombre: string; curso: string | null; familia: string | null; canal: string | null;
  creado: string | null; ultimo: string | null;
  tocaResponder: boolean; delicado: boolean; cerrado: boolean;
  estado: string; siguientes: string[];
  responsableId: number | null; responsable: string | null;
}
export interface Mensaje { id: string; texto: string; fecha: string | null; de: 'familia' | 'escuela' | 'nota'; archivo: { nombre: string; url: string } | null }

const registro = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);
const numero = (v: unknown): number | null => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) ? n : null; };

const CERRADOS = new Set(['cerrado', 'resuelto', 'completado', 'finalizado', 'cancelado', 'archivado']);
const CANALES: Record<string, string> = { whatsapp: 'WhatsApp', widget: 'Chat de la web', web: 'Chat de la web', api: 'Carga del equipo', email: 'Correo', voice: 'Teléfono' };
export const ICONO_AREA: Record<string, LucideIcon> = {
  secretaria: FileText, preceptoria: ClipboardCheck, inasistencia: ClipboardCheck, comunicados: Bell, agenda_academica: CalendarDays, documentacion: FileText, cobranza: Banknote,
  admisiones: UserPlus, convivencia: HeartHandshake, mantenimiento: Wrench, tecnologia: Laptop, transporte: Bus, comedor: UtensilsCrossed,
};
export const iconoDeArea = (area: string): LucideIcon => ICONO_AREA[area] ?? MessageSquareText;
export const ICONO_ESCUELA = School;

export function leerPedido(crudo: unknown): Pedido | null {
  const c = registro(crudo), t = registro(c.ticket), id = numero(c.school_case_id), ticketId = numero(t.id);
  if (id === null || ticketId === null) return null;
  const estado = texto(t.estado) ?? 'nuevo', area = texto(c.case_type) ?? 'secretaria';
  return {
    id, ticketId, tipo: t.type === 'municipio' ? 'municipio' : 'pyme', numero: texto(t.nro_ticket) ?? String(ticketId),
    asunto: texto(t.asunto) ?? texto(c.taxonomy_label) ?? 'Pedido sin asunto', texto: texto(t.pregunta) ?? '',
    area, areaNombre: texto(c.taxonomy_label) ?? area, curso: texto(c.course_label), familia: texto(c.guardian_name),
    canal: texto(c.channel) ? CANALES[texto(c.channel)!.toLowerCase()] ?? texto(c.channel) : null,
    creado: texto(c.created_at), ultimo: texto(c.last_message_at) ?? texto(c.created_at),
    // A backend that does not say whose turn it is yet: never claim the family is waiting.
    tocaResponder: c.waiting_school_reply === true,
    delicado: ['sensitive', 'critical'].includes(texto(c.sensitivity_level) ?? '') || area === 'convivencia',
    cerrado: CERRADOS.has(estado.toLowerCase()), estado, siguientes: Array.isArray(t.next_states) ? t.next_states.map(String) : [],
    responsableId: numero(t.asignado_a_id), responsable: texto(c.assignee_name),
  };
}

/** The system notes a change of state with its internal name; the team reads the name it uses. */
const nota = (t: string) => t.replace(/^Estado actualizado a '([^']+)'$/, (_, estado: string) => `Pasó a «${CERRADOS.has(estado) ? 'Cerrado' : formatTicketStatusLabel(estado)}»`);

/** The conversation, with what the family asked first even when it was saved apart from the messages. */
export function leerMensajes(crudo: unknown, pedido: Pedido): Mensaje[] {
  const lista = registro(crudo).comments, comentarios = Array.isArray(lista) ? lista.map(registro) : [];
  const mensajes = comentarios.map((m, i): Mensaje => {
    const origen = (texto(m.origen) ?? '').toLowerCase(), adjunto = registro(m.archivo_adjunto), url = texto(adjunto.url) ?? texto(adjunto.file_url);
    const esNota = origen === 'internal' || origen === 'sistema', dicho = texto(m.comentario) ?? texto(m.texto) ?? '';
    return {
      id: texto(m.id) ?? `m-${i}`, texto: esNota ? nota(dicho) : dicho, fecha: texto(m.fecha), de: esNota ? 'nota' : m.es_admin === true ? 'escuela' : 'familia',
      archivo: url ? { nombre: texto(adjunto.nombre_original) ?? texto(adjunto.filename) ?? 'Archivo', url } : null,
    };
  }).filter((m) => m.texto || m.archivo);
  const primero = pedido.texto.trim();
  if (!primero || mensajes.some((m) => m.de === 'familia' && m.texto.trim() === primero)) return mensajes;
  return [{ id: 'pedido', texto: primero, fecha: pedido.creado, de: 'familia', archivo: null }, ...mensajes];
}

export type Vista = 'responder' | 'libres' | 'delicados' | 'abiertos' | 'cerrados';
export const VISTAS: Array<{ id: Vista; nombre: string; ayuda: string }> = [
  { id: 'abiertos', nombre: 'Abiertos', ayuda: 'Todo lo que falta terminar' },
  { id: 'responder', nombre: 'Te toca responder', ayuda: 'La familia escribió última' },
  { id: 'libres', nombre: 'Sin responsable', ayuda: 'Nadie los tomó todavía' },
  { id: 'delicados', nombre: 'Para cuidar', ayuda: 'Convivencia y temas sensibles' },
  { id: 'cerrados', nombre: 'Cerrados', ayuda: 'Los que ya se resolvieron' },
];
export const esVista = (v: string | null): v is Vista => VISTAS.some((x) => x.id === v);
const entra: Record<Vista, (p: Pedido) => boolean> = {
  abiertos: (p) => !p.cerrado, responder: (p) => !p.cerrado && p.tocaResponder, libres: (p) => !p.cerrado && p.responsableId === null,
  delicados: (p) => !p.cerrado && p.delicado, cerrados: (p) => p.cerrado,
};
export const contar = (pedidos: Pedido[]): Record<Vista, number> => Object.fromEntries(VISTAS.map(({ id }) => [id, pedidos.filter(entra[id]).length])) as Record<Vista, number>;

const hora = (f: string | null) => { const t = f ? Date.parse(f) : NaN; return Number.isFinite(t) ? t : 0; };
/** The most urgent first: delicate and waiting, then waiting the longest, then the rest by the latest activity. */
export function ordenar(pedidos: Pedido[]): Pedido[] {
  const peso = (p: Pedido) => (p.cerrado ? 3 : p.tocaResponder ? (p.delicado ? 0 : 1) : 2);
  return [...pedidos].sort((a, b) => peso(a) - peso(b) || (peso(a) < 2 ? hora(a.ultimo) - hora(b.ultimo) : hora(b.ultimo) - hora(a.ultimo)));
}
export function filtrar(pedidos: Pedido[], { vista, area, buscado }: { vista: Vista; area: string | null; buscado: string }): Pedido[] {
  return ordenar(pedidos.filter((p) => entra[vista](p) && (!area || p.area === area)
    && (!buscado.trim() || contiene([p.asunto, p.texto, p.numero, p.areaNombre, p.curso, p.familia, p.responsable].filter(Boolean).join(' '), buscado))));
}
export interface AreaConPedidos { id: string; nombre: string; cuantos: number }
export function areas(pedidos: Pedido[], vista: Vista): AreaConPedidos[] {
  const mapa = new Map<string, AreaConPedidos>();
  for (const p of pedidos) if (entra[vista](p)) { const a = mapa.get(p.area) ?? { id: p.area, nombre: p.areaNombre, cuantos: 0 }; a.cuantos += 1; mapa.set(p.area, a); }
  return [...mapa.values()].sort((a, b) => b.cuantos - a.cuantos || a.nombre.localeCompare(b.nombre, 'es'));
}

/** «hace 2 h», short enough for a list. */
export function hace(fecha: string | null, ahora = Date.now()): string {
  const t = fecha ? Date.parse(fecha) : NaN;
  if (!Number.isFinite(t)) return '';
  const min = Math.max(0, Math.round((ahora - t) / 60000));
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : d < 31 ? `hace ${d} días` : new Date(t).toLocaleDateString('es-AR');
}
export const fechaLarga = (f: string | null) => { const t = f ? Date.parse(f) : NaN; return Number.isFinite(t) ? new Date(t).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''; };

/** Starting points for an answer. They fill the box; nothing is sent until the person presses «Enviar». */
const RAPIDAS: Record<string, string[]> = {
  inasistencia: ['Tomamos nota de la falta. ¡Que se mejore!', 'Gracias por avisar. Cuando vuelva, traigan el certificado, por favor.'],
  preceptoria: ['Tomamos nota y lo vemos con preceptoría.', '¿Nos dicen el curso, así lo revisamos?'],
  documentacion: ['Recibimos el pedido. Les avisamos por acá cuando esté listo.', 'Ya está listo para retirar en secretaría.'],
  secretaria: ['Recibimos el pedido. Les avisamos por acá cuando esté listo.', '¿Nos pasan un horario para llamarlos?'],
  cobranza: ['Recibimos el comprobante, gracias. Lo verificamos y les confirmamos.', '¿Nos reenvían el comprobante? No se alcanza a leer.'],
  convivencia: ['Gracias por contarnos. Los vamos a llamar hoy para conversarlo.', '¿Qué día y a qué hora pueden acercarse a hablar?'],
  admisiones: ['Gracias por el interés. ¿Para qué nivel y qué año es?', 'Les contamos los pasos para la inscripción y coordinamos una visita.'],
  agenda_academica: ['Les confirmamos la fecha en un ratito.', 'Ya está publicada en la agenda.'],
  transporte: ['Anotado. Quien retire tiene que traer su documento.', '¿Nos pasan nombre completo y documento de quien retira?'],
};
export const respuestasRapidas = (area: string): string[] => RAPIDAS[area] ?? ['Recibimos el mensaje. Lo vemos y les respondemos por acá.', '¿Nos cuentan un poco más, así los ayudamos mejor?'];

/** Only what the system can prove about the notice to the family. */
export function comoSalio(resultado: { whatsapp?: boolean; email?: boolean; sms?: boolean } | null | undefined): string {
  if (resultado?.whatsapp) return 'Respuesta enviada por WhatsApp.';
  if (resultado?.email) return 'Respuesta enviada por correo.';
  if (resultado?.sms) return 'Respuesta enviada por mensaje de texto.';
  return 'Respuesta guardada. La familia la ve cuando consulta su pedido.';
}
export const ESTADO_CERRADO: TicketStatus = 'cerrado';
