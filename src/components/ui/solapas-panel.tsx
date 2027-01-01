import React, { useEffect, useId, useRef } from 'react';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';

import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { cn } from '@/lib/utils';

export interface Solapa { id: string; label: string; icon?: LucideIcon; /** A short count or state shown beside the name. */ aviso?: string | null }

interface Props {
  nombre: string;
  solapas: Solapa[];
  activa: string;
  onCambiar: (id: string) => void;
  /** Id of the single panel these tabs change. */
  panelId: string;
  variante?: 'principal' | 'secundaria';
  className?: string;
}

/** Id of a tab, so its panel can be named after it. */
export const idSolapa = (panelId: string, id: string, variante: Props['variante'] = 'principal') => `${panelId}-${variante}-${id}`;

/**
 * Tabs for a long work screen: one thing in view at a time instead of everything stacked down the page.
 * The mark slides to the chosen tab (still for whoever asked for less motion). Arrows, Home and End move
 * between tabs; on a phone the row scrolls sideways and the chosen tab is always brought into view.
 */
export function SolapasPanel({ nombre, solapas, activa, onCambiar, panelId, variante = 'principal', className }: Props) {
  const quieto = useMovimientoReducido();
  const grupo = useId();
  const fila = useRef<HTMLDivElement>(null);
  const principal = variante === 'principal';

  useEffect(() => {
    const contenedor = fila.current;
    const boton = contenedor?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!contenedor || !boton) return;
    // Sideways only: scrollIntoView would also move the page.
    const izquierda = boton.offsetLeft - (contenedor.clientWidth - boton.offsetWidth) / 2;
    contenedor.scrollTo?.({ left: izquierda, behavior: quieto ? 'auto' : 'smooth' });
  }, [activa, quieto]);

  const tecla = (event: React.KeyboardEvent) => {
    const i = solapas.findIndex((s) => s.id === activa);
    const destino = { ArrowRight: (i + 1) % solapas.length, ArrowLeft: (i - 1 + solapas.length) % solapas.length, Home: 0, End: solapas.length - 1 }[event.key];
    if (destino === undefined) return;
    event.preventDefault();
    onCambiar(solapas[destino].id);
    fila.current?.querySelectorAll<HTMLElement>('[role="tab"]')[destino]?.focus();
  };

  return (
    <div ref={fila} role="tablist" aria-label={nombre} onKeyDown={tecla}
      className={cn('relative flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        principal ? 'rounded-2xl border border-border/70 bg-card/95 p-1.5 shadow-sm backdrop-blur' : 'p-0.5', className)}>
      {solapas.map((s) => {
        const elegida = s.id === activa;
        const Icono = s.icon;
        return (
          <button key={s.id} type="button" role="tab" id={idSolapa(panelId, s.id, variante)} aria-selected={elegida} aria-controls={panelId}
            tabIndex={elegida ? 0 : -1} onClick={() => onCambiar(s.id)}
            className={cn('group relative flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold transition-colors focus-visible:[outline-offset:-3px]',
              principal && 'md:flex-1 md:justify-center',
              elegida ? (principal ? 'text-primary-foreground' : 'text-foreground') : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground')}>
            {elegida ? (
              <motion.span layoutId={`${grupo}-marca`} aria-hidden="true" transition={quieto ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 38 }}
                className={cn('absolute inset-0 rounded-xl', principal ? 'bg-primary shadow-sm' : 'border border-primary/40 bg-primary/10')} />
            ) : null}
            {Icono ? <Icono aria-hidden="true" className="relative h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110 motion-reduce:transform-none" /> : null}
            <span className="relative">{s.label}</span>
            {s.aviso ? <span className={cn('relative rounded-full px-1.5 py-0.5 text-xs tabular-nums', elegida && principal ? 'bg-background text-foreground' : 'bg-muted text-foreground')}>{s.aviso}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
