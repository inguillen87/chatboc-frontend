import type { EducationFamilyContext } from '@/types/education';

/** How far the school got in confirming who the family is, in words a family uses. */
export function estadoFamilia(estado: EducationFamilyContext['verification_state'] | undefined): { titulo: string; detalle: string } {
  switch (estado) {
    case 'verified': return { titulo: 'Tu familia está confirmada', detalle: 'Podés ver la información de los alumnos a tu cargo.' };
    case 'staff': return { titulo: 'Entraste como equipo de la escuela', detalle: 'Ves lo mismo que ve una familia confirmada.' };
    case 'known': return { titulo: 'La escuela ya te reconoce', detalle: 'Falta que la secretaría confirme a qué alumnos acompañás.' };
    default: return { titulo: 'Falta confirmar tu familia', detalle: 'Para cuidar los datos de los alumnos, la secretaría confirma primero a quién acompañás. Lo hace en persona o con los datos que ya tiene.' };
  }
}
