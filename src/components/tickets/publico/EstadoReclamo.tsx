import React from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, MapPin, MessageCircle, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';

export interface PasoReclamo { id: string; label: string }

/** What the neighbour can expect from here. It promises no dates: only the office knows them. */
const QUE_SIGUE: Record<number, string> = {
  1: 'Lo que sigue: un área toma tu reclamo y empieza a trabajar. Esta página se actualiza sola.',
  2: 'Lo que sigue: el equipo avisa acá cuando esté resuelto. Si tenés un dato nuevo, agregalo.',
  3: '¿El problema sigue? Escribinos acá mismo y el equipo lo vuelve a mirar.',
};

interface Props {
  numero: string;
  asunto?: string | null;
  estado: string;
  descripcion: string;
  color: string;
  icono: React.ElementType;
  paso: number;
  pasos: PasoReclamo[];
  actualizado: string;
  actualizando: boolean;
  mapa: string | null;
  onEscribir: () => void;
  onCopiar: () => void;
  onActualizar: () => void;
  onMapa?: () => void;
}

/** The answer to «¿en qué está lo mío?» in one glance: where it is, what comes next and how to add something. */
export default function EstadoReclamo({
  numero, asunto, estado, descripcion, color, icono: Icono, paso, pasos, actualizado, actualizando, mapa, onEscribir, onCopiar, onActualizar, onMapa,
}: Props) {
  const quieto = useMovimientoReducido();
  const avance = pasos.length > 1 ? Math.max(0, (paso - 1) / (pasos.length - 1)) : 0;
  return (
    <section aria-label="Estado del reclamo" className="rounded-3xl border border-border bg-card p-4 shadow-lg shadow-black/5 dark:shadow-black/30 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onCopiar} title="Copiar número"
          className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-muted px-4 text-sm font-semibold text-foreground transition-colors hover:border-primary/60 sm:min-h-9">
          <span>{numero}</span>
          <Copy className="h-4 w-4 transition-transform group-hover:scale-110 motion-reduce:transform-none" aria-hidden="true" />
          <span className="sr-only">Copiar número de reclamo</span>
        </button>
        <button type="button" onClick={onActualizar} aria-label="Actualizar estado del reclamo"
          className="group inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-foreground/75 transition-colors hover:bg-muted sm:min-h-9">
          <RefreshCw aria-hidden="true" className={`h-4 w-4 ${actualizando ? 'animate-spin motion-reduce:animate-none' : 'transition-transform duration-300 group-hover:rotate-90 motion-reduce:transform-none'}`} />
          <span>{actualizado}</span>
        </button>
      </div>

      <div className="mt-4 flex items-start gap-4">
        <span className={`inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border ${color}`}>
          <Icono className="h-7 w-7" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight text-foreground sm:text-3xl">{estado}</h1>
          {asunto ? <p className="mt-0.5 line-clamp-2 text-sm font-medium text-foreground/80">{asunto}</p> : null}
        </div>
      </div>
      <p className="mt-3 text-base leading-7 text-foreground">{descripcion}</p>

      {paso > 0 ? (
        <ol aria-label="Avance" className="relative mt-5 flex justify-between">
          <span aria-hidden="true" className="absolute left-[16.66%] right-[16.66%] top-[15px] h-1 rounded-full bg-muted">
            <motion.span
              className="block h-full origin-left rounded-full bg-primary"
              initial={quieto ? false : { scaleX: 0 }}
              animate={{ scaleX: avance }}
              transition={quieto ? { duration: 0 } : { duration: 0.7, ease: 'easeOut' }}
            />
          </span>
          {pasos.map((p, i) => {
            const hecho = i + 1 <= paso;
            const actual = i + 1 === paso;
            return (
              <li key={p.id} aria-current={actual ? 'step' : undefined} className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
                <span className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-bold ${hecho ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground/75'} ${actual ? 'ring-4 ring-primary/20' : ''}`}>
                  {hecho && !actual ? <Check className="h-4 w-4" aria-hidden="true" /> : i + 1}
                </span>
                <span className={`text-xs sm:text-sm ${actual ? 'font-bold text-foreground' : 'text-foreground/80'}`}>{p.label}</span>
              </li>
            );
          })}
        </ol>
      ) : null}

      {QUE_SIGUE[paso] ? <p className="mt-4 rounded-2xl bg-primary/5 px-4 py-3 text-sm leading-6 text-foreground">{QUE_SIGUE[paso]}</p> : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" onClick={onEscribir} className="group min-h-12 flex-1 rounded-xl px-3 text-base sm:flex-none sm:px-6">
          <MessageCircle className="mr-1.5 h-5 w-5 transition-transform group-hover:-translate-y-0.5 motion-reduce:transform-none" aria-hidden="true" />
          Agregar comentario
        </Button>
        {mapa ? (
          <Button asChild variant="outline" className="min-h-12 flex-1 rounded-xl px-3 sm:flex-none sm:px-4">
            <a href={mapa} target="_blank" rel="noreferrer" onClick={onMapa}>
              <MapPin className="mr-1.5 h-5 w-5" aria-hidden="true" />
              Ver lugar
              <span className="sr-only"> en el mapa (se abre en otra ventana)</span>
            </a>
          </Button>
        ) : null}
      </div>
    </section>
  );
}
