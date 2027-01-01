import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, FileUp, MessageSquareText, Mic, MapPin, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react';

import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { cn } from '@/lib/utils';
import type { EducationQuickMenuItem } from '@/types/education';
import { iconoDeArea } from './modeloSecretaria';

export interface AreaEscuela { key: string; label: string; description?: string }
interface Props { saludo: string | null; opciones: EducationQuickMenuItem[]; areas: AreaEscuela[]; abiertos: Record<string, number>; onVerArea: (area: string) => void }

const MEDIOS: Record<string, { nombre: string; icono: LucideIcon }> = { text: { nombre: 'Texto', icono: MessageSquareText }, image: { nombre: 'Foto', icono: Camera }, file: { nombre: 'Archivo', icono: FileUp }, audio: { nombre: 'Audio', icono: Mic }, location: { nombre: 'Ubicación', icono: MapPin } };

/** What the families are offered and where each thing lands. The path follows the pointer, the finger or the keyboard. */
export default function RecorridoFamilias({ saludo, opciones, areas, abiertos, onVerArea }: Props) {
  const quieto = useMovimientoReducido();
  const [activa, setActiva] = useState(opciones[0]?.id ?? '');
  const opcion = opciones.find((o) => o.id === activa) ?? opciones[0];
  if (!opcion) return <p className="p-6 text-sm text-muted-foreground">El asistente todavía no tiene opciones para las familias.</p>;
  const clave = String(opcion.category ?? 'secretaria'), area = areas.find((a) => a.key === clave), Icono = iconoDeArea(clave), cuantos = abiertos[clave] ?? 0;
  const medios = (Array.isArray(opcion.accepted_media) && opcion.accepted_media.length ? opcion.accepted_media : ['text']).filter((m) => MEDIOS[m]);

  return (
    <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-center">
      <div className="mx-auto w-full max-w-md overflow-hidden rounded-[2rem] border-8 border-[#0B1B3A] bg-[#ECE5DD] text-[#0B1B3A] shadow-xl dark:border-slate-600">
        <p className="bg-[#0B4F46] px-4 py-2.5 font-bold text-white">Así lo ven las familias</p>
        <div className="grid gap-2 p-3">
          {saludo ? <p className="max-w-[90%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-sm shadow-sm">{saludo}</p> : null}
          <div role="group" aria-label="Opciones del asistente" className="grid grid-cols-2 gap-1.5">
            {opciones.map((o) => <button key={o.id} type="button" aria-pressed={o.id === opcion.id} onMouseEnter={() => setActiva(o.id)} onFocus={() => setActiva(o.id)} onClick={() => setActiva(o.id)}
              className={cn('min-h-11 rounded-xl border-2 px-2 py-1 text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700',
                o.id === opcion.id ? 'border-[#0B4F46] bg-[#0B4F46] text-white' : 'border-[#0B4F46] bg-white text-[#0B4F46]')}>{o.label}</button>)}
          </div>
        </div>
      </div>

      <div aria-live="polite" className="min-w-0">
        <AnimatePresence mode="wait" initial={false}>
          <motion.ol key={opcion.id} initial={quieto ? false : { opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={quieto ? undefined : { opacity: 0, x: -8 }} transition={{ duration: 0.16 }} className="relative grid gap-4 border-l-2 border-primary/40 pl-6">
            {([
              { icono: MessageSquareText, titulo: `La familia elige «${opcion.label}»`, cuerpo: <ul className="mt-1.5 flex flex-wrap gap-1.5">{medios.map((m) => { const M = MEDIOS[m]; return <li key={m} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-sm"><M.icono aria-hidden="true" className="h-3.5 w-3.5" />{M.nombre}</li>; })}</ul> },
              ...(opcion.requires_verification ? [{ icono: ShieldCheck, titulo: 'Se confirma que es la familia', cuerpo: <p className="mt-1 text-sm text-muted-foreground">Antes de dar datos de un alumno.</p> }] : []),
              { icono: Icono, titulo: `Llega a ${area?.label ?? clave}`, cuerpo: area?.description ? <p className="mt-1 text-sm text-muted-foreground">{area.description}</p> : null },
              { icono: UserRound, titulo: opcion.requires_handoff ? 'Lo sigue una persona desde el principio' : 'Una persona de la escuela responde', cuerpo: cuantos
                ? <button type="button" onClick={() => onVerArea(clave)} className="mt-1.5 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-[filter] hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">{cuantos === 1 ? 'Ver el pedido abierto' : `Ver los ${cuantos} pedidos abiertos`}</button>
                : <p className="mt-1 text-sm text-muted-foreground">No hay pedidos abiertos de esta área.</p> },
            ] as Array<{ icono: LucideIcon; titulo: string; cuerpo: React.ReactNode }>).map(({ icono: I, titulo, cuerpo }) => <li key={titulo} className="relative">
              <span aria-hidden="true" className="absolute -left-[2.35rem] top-0 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground ring-4 ring-card"><I className="h-4 w-4" /></span>
              <h3 className="font-semibold text-foreground">{titulo}</h3>{cuerpo}</li>)}
          </motion.ol>
        </AnimatePresence>
      </div>
    </div>
  );
}
