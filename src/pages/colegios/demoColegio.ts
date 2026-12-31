export type Nivel = 'jardin' | 'primaria' | 'secundaria' | 'instituto';
export type TipoAviso = 'falta' | 'certificado' | 'retiro';
export interface Aviso { id: number; tipo: TipoAviso; curso: string; listo: boolean; propio: boolean }
export interface Colegio { nombre: string; nivel: Nivel; curso: string; avisos: Aviso[]; familias: number; van: number; confirmo: boolean; comunicado: boolean }

export const NIVELES: Record<Nivel, { titulo: string; ejemplo: string; cursos: [string, string, string]; quien: string }> = {
  jardin: { titulo: 'Jardín', ejemplo: 'Jardín Los Teros', cursos: ['Sala de 5', 'Sala de 3', 'Sala de 4'], quien: 'Familia' },
  primaria: { titulo: 'Primaria', ejemplo: 'Escuela del Sol', cursos: ['4º B', '1º A', '6º A'], quien: 'Familia' },
  secundaria: { titulo: 'Secundaria', ejemplo: 'Colegio San Telmo', cursos: ['3º B', '1º C', '5º A'], quien: 'Familia' },
  instituto: { titulo: 'Instituto', ejemplo: 'Instituto Horizonte', cursos: ['2º año', '1º año', '3º año'], quien: 'Estudiante' },
};
/** What each notice says on the phone, what the school answers, and the one tap that solves it. */
export const AVISOS: Record<TipoAviso, { boton: string; dice: string; titulo: string; recibe: string; accion: string; responde: string; listo: string }> = {
  falta: { boton: 'Avisar una falta', dice: 'Hoy no va a clase, está con fiebre', titulo: 'Falta avisada', recibe: 'Gracias por avisar. Ya le llega a preceptoría.', accion: 'Tomar nota', responde: 'Preceptoría tomó nota de la falta. ¡Que se mejore!', listo: 'Anotada' },
  certificado: { boton: 'Pedir un certificado', dice: 'Necesito el certificado de alumno regular', titulo: 'Certificado de alumno regular', recibe: 'Pedido recibido. Te lo mandamos por acá, sin ir a Secretaría.', accion: 'Enviar certificado', responde: 'Acá está tu certificado de alumno regular. 📄', listo: 'Enviado' },
  retiro: { boton: 'Pedir un retiro', dice: 'Hoy se retira a las 11, va el abuelo', titulo: 'Retiro a las 11', recibe: 'Lo pasamos a dirección para autorizarlo.', accion: 'Autorizar', responde: 'Retiro autorizado para hoy a las 11. Llevar DNI. ✅', listo: 'Autorizado' },
};

/** What a family (or a student) can book in the demo. Invented desks. */
export const ENTREVISTAS_DE_EJEMPLO = [{ id: 'direccion', name: 'Entrevista con dirección', place: 'Dirección', note: '' },
  { id: 'preceptoria', name: 'Reunión con preceptoría', place: 'Preceptoría', note: '' },
  { id: 'inscripciones', name: 'Inscripciones', place: 'Secretaría', note: 'Traé el documento del estudiante.' }];

export function armarColegio(nombre: string, nivel: Nivel): Colegio {
  const [curso, otro, tercero] = NIVELES[nivel].cursos;
  return { nombre: nombre || 'Tu colegio', nivel, curso, familias: 240, van: 131, confirmo: false, comunicado: false,
    avisos: [{ id: 1, tipo: 'falta', curso: otro, listo: true, propio: false }, { id: 2, tipo: 'certificado', curso: tercero, listo: false, propio: false }, { id: 3, tipo: 'falta', curso: tercero, listo: false, propio: false }] };
}
export const avisar = (c: Colegio, tipo: TipoAviso): Colegio => c.avisos.some((a) => a.propio && a.tipo === tipo) ? c
  : { ...c, avisos: [...c.avisos, { id: Math.max(0, ...c.avisos.map((a) => a.id)) + 1, tipo, curso: c.curso, listo: false, propio: true }] };
export const resolver = (c: Colegio, id: number): Colegio => ({ ...c, avisos: c.avisos.map((a) => a.id === id ? { ...a, listo: true } : a) });
export const confirmarReunion = (c: Colegio): Colegio => c.confirmo ? c : { ...c, confirmo: true, van: c.van + 1 };
export const cuentas = (c: Colegio) => ({ faltas: c.avisos.filter((a) => a.tipo === 'falta').length, pendientes: c.avisos.filter((a) => !a.listo).length, porcentaje: Math.round(c.van / c.familias * 100) });
