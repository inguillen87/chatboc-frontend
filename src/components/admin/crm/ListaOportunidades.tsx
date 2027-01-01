import React, { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useAncho } from '@/hooks/useAncho';
import { cn } from '@/lib/utils';
import { hace } from '@/utils/tiempoRelativo';
import { nombreEtapa, tonoEtapa } from './etapas';

export interface FilaOportunidad { clave: string; nombre: string; organizacion: string; numero: string; etapa: string; creado?: string; telefono: string; pedido: string }
interface Props { filas: FilaOportunidad[]; elegida: string | null; marcadas: string[]; onElegir: (clave: string) => void; onMarcar: (clave: string) => void; onWhatsApp: (telefono: string) => void; /** Changes when the filters change: the list goes back to its start. */ vista: string }
/** On a computer the list scrolls inside its own frame; on a phone it is part of the page, so it comes in shorter pieces. */
const DE_A = { ancho: 40, angosto: 10 };

/** One line per deal. Everything else about it opens beside the list. */
export default function ListaOportunidades({ filas, elegida, marcadas, onElegir, onMarcar, onWhatsApp, vista }: Props) {
  const deA = useAncho() ? DE_A.ancho : DE_A.angosto;
  const [cuantas, setCuantas] = useState(deA);
  useEffect(() => { setCuantas(deA); }, [vista, deA]);
  const mover = (event: React.KeyboardEvent<HTMLUListElement>) => {
    const paso = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!paso) return;
    const botones = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-fila]')], destino = botones[botones.indexOf(document.activeElement as HTMLButtonElement) + paso];
    if (destino) { event.preventDefault(); destino.focus(); }
  };
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ul onKeyDown={mover} className="divide-y divide-border">
        {filas.slice(0, cuantas).map((f) => (
          <li key={f.clave} className={cn('group flex items-center gap-1 pr-2 transition-colors', f.clave === elegida ? 'bg-primary/10' : 'hover:bg-muted/60')}>
            <label className="flex h-12 w-11 shrink-0 cursor-pointer items-center justify-center"><span className="sr-only">Elegir a {f.nombre}, caso {f.numero}</span>
              <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={marcadas.includes(f.clave)} onChange={() => onMarcar(f.clave)} /></label>
            <button type="button" data-fila id={`op-${f.clave}`} aria-current={f.clave === elegida ? 'true' : undefined} onClick={() => onElegir(f.clave)}
              className="grid min-h-12 min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg py-1.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:grid-cols-[minmax(0,1fr)_9.5rem_5.5rem]">
              <span className="min-w-0"><strong className="block truncate text-sm font-semibold text-foreground">{f.nombre}</strong><span className="block truncate text-xs text-muted-foreground">{[f.organizacion, f.numero && `n.º ${f.numero}`, f.pedido && `pedido ${f.pedido}`].filter(Boolean).join(', ')}</span></span>
              <span className={cn('justify-self-start whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold', tonoEtapa(f.etapa))}>{nombreEtapa(f.etapa)}</span>
              <span className="hidden whitespace-nowrap text-right text-xs text-muted-foreground sm:block">{hace(f.creado)}</span>
            </button>
            {f.telefono ? <button type="button" onClick={() => onWhatsApp(f.telefono)} aria-label={`Escribirle a ${f.nombre} por WhatsApp`} title="Escribirle por WhatsApp"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-emerald-700 transition-[background-color,transform] hover:scale-110 hover:bg-emerald-500/15 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary motion-reduce:transform-none dark:text-emerald-300"><MessageCircle aria-hidden="true" className="h-5 w-5" /></button> : <span aria-hidden="true" className="w-11 shrink-0" />}
          </li>))}
      </ul>
      {filas.length > cuantas ? <div className="p-3 text-center"><Button type="button" variant="outline" className="min-h-11" onClick={() => setCuantas((n) => n + deA)}>Ver {Math.min(deA, filas.length - cuantas)} más</Button></div> : null}
    </div>
  );
}
