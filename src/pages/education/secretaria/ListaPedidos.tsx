import React from 'react';
import { motion } from 'framer-motion';
import { HeartHandshake, MessageCircleReply, UserRound } from 'lucide-react';

import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { cn } from '@/lib/utils';
import { hace, iconoDeArea, type Pedido } from './modeloSecretaria';

interface Props { pedidos: Pedido[]; elegido: number | null; onElegir: (id: number) => void; /** Area under the pointer: its requests stand out. */ marcada: string | null }

/** The requests, the most urgent on top. Arrow keys move between them. */
export default function ListaPedidos({ pedidos, elegido, onElegir, marcada }: Props) {
  const quieto = useMovimientoReducido();
  const mover = (event: React.KeyboardEvent<HTMLUListElement>) => {
    const paso = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!paso) return;
    const botones = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
    const destino = botones[botones.indexOf(document.activeElement as HTMLButtonElement) + paso];
    if (destino) { event.preventDefault(); destino.focus(); }
  };
  return (
    <ul onKeyDown={mover} className="grid gap-1.5 p-2">
      {pedidos.map((p, i) => {
        const Icono = iconoDeArea(p.area), activo = p.id === elegido, apagado = marcada !== null && marcada !== p.area;
        return (
          <motion.li key={p.id} layout={quieto ? false : 'position'} initial={quieto ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, delay: quieto ? 0 : Math.min(i, 8) * 0.02 }}>
            <button id={`pedido-${p.id}`} type="button" aria-current={activo ? 'true' : undefined} onClick={() => onElegir(p.id)}
              className={cn('group grid w-full grid-cols-[2.5rem_minmax(0,1fr)] gap-3 rounded-xl border p-3 text-left transition-[background-color,border-color,box-shadow] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
                activo ? 'border-primary bg-primary/10 shadow-sm' : 'border-transparent hover:border-border hover:bg-muted/60',
                marcada === p.area && !activo && 'border-primary/50 bg-primary/5', apagado && !activo && 'bg-transparent')}>
              <span aria-hidden="true" className={cn('flex h-10 w-10 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 motion-reduce:transform-none',
                p.delicado ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary')}><Icono className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="flex items-baseline justify-between gap-2"><strong className="truncate text-sm font-semibold text-foreground">{p.asunto}</strong>
                  <span className="shrink-0 text-xs text-muted-foreground">{hace(p.ultimo)}</span></span>
                <span className="mt-0.5 block truncate text-sm text-muted-foreground">{[p.areaNombre, p.curso, p.familia].filter(Boolean).join(', ')}</span>
                <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-foreground">
                  {p.cerrado ? <span>Cerrado</span> : p.tocaResponder
                    ? <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-primary-foreground"><MessageCircleReply aria-hidden="true" className="h-3.5 w-3.5" />Responder</span>
                    : <span className="text-muted-foreground">Respondido</span>}
                  {p.delicado && p.area !== 'convivencia' ? <span className="inline-flex items-center gap-1"><HeartHandshake aria-hidden="true" className="h-3.5 w-3.5 text-destructive" />Para cuidar</span> : null}
                  {p.cerrado ? null : <span className="inline-flex items-center gap-1"><UserRound aria-hidden="true" className="h-3.5 w-3.5" />{p.responsable ?? (p.responsableId === null ? 'Sin responsable' : 'Con responsable')}</span>}
                </span>
              </span>
            </button>
          </motion.li>
        );
      })}
    </ul>
  );
}
